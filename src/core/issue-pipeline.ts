import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { basename, join } from 'path';
import { loadEnv, getRunsDir } from '../utils/env.js';
import { warn } from '../utils/logger.js';
import { t } from '../locales/index.js';
import { git } from '../utils/git.js';
import { extractReviewSummary, extractImplementationSummary } from '../utils/issue-pipeline-utils.js';
import { notify } from '../services/notify.js';
import { createIssueProvider } from '../services/provider-factory.js';
import type { Issue } from '../types/index.js';
import { FILE_WORK_PLAN, FILE_REVIEW_FEEDBACK, MAX_PLAN_CYCLES } from '../config.js';
import { cleanOldRuns } from './run-directory-manager.js';
import { runPlanningLoop } from './planning-runner.js';
import { runImplementationCycles } from './implementation-runner.js';
import type { PipelineContext } from './pipeline-types.js';

/**
 * 이슈 식별자를 브랜치명·디렉토리명에 사용 가능한 형태로 변환함.
 * git 브랜치명에 허용되지 않는 문자(#, 공백 등)를 제거/치환함.
 * 예: "#42" → "gh-42", "TEAM-42" → "TEAM-42"
 */
function sanitizeIdentifier(identifier: string): string {
  return identifier.replace(/^#/, 'gh-').replace(/[^a-zA-Z0-9_\-]/g, '-');
}

/**
 * 단일 이슈에 대해 전체 구현 파이프라인을 실행함.
 * 브랜치 생성 → 플래닝 → 구현 → 리뷰 → 이슈 업데이트 → push 순으로 진행함.
 * @param issue 처리할 이슈
 * @param projectRoot 프로젝트 루트 경로
 * @param baseBranch 리뷰 기준 브랜치 (예: "main")
 */
export async function processIssue(issue: Issue, projectRoot: string, baseBranch: string): Promise<void> {
  // --- 초기화 ---
  loadEnv(projectRoot);
  const projectName = basename(projectRoot);
  const runsDir = getRunsDir(projectRoot);
  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 15);
  const safeIdentifier = sanitizeIdentifier(issue.identifier);
  const runtimeDir = join(runsDir, `${projectName}-${safeIdentifier}-${timestamp}`);
  mkdirSync(runtimeDir, { recursive: true });
  cleanOldRuns(runsDir, projectName, safeIdentifier);

  const planFile = join(runtimeDir, FILE_WORK_PLAN);
  const feedbackFile = join(runtimeDir, FILE_REVIEW_FEEDBACK);
  // sanitizeIdentifier: '#42' 같은 GitHub 식별자에서 브랜치명·디렉토리명 불가 문자 제거
  const branch = `${sanitizeIdentifier(issue.identifier)}-${timestamp}`;
  const prefixLabel = `[${issue.identifier}] `;

  const provider = createIssueProvider();
  const ctx: PipelineContext = { issue, projectRoot, runtimeDir, planFile, feedbackFile, prefixLabel, branch, baseBranch, provider };
  writeFileSync(feedbackFile, '', 'utf8');

  // 브랜치 생성 전 원격 최신 상태 반영 — fast-forward만 허용해 의도치 않은 merge commit 방지
  // markInProgress는 pull/브랜치 생성 성공 후 호출 — 실패 시 Todo → Blocked 전환을 위해 순서 조정
  // 이 return은 아래 try...finally 블록 바깥이지만, 이 시점은 아직 baseBranch에 있으므로 finally의 브랜치 복귀 불필요
  try {
    git(['pull', '--ff-only', 'origin', baseBranch], projectRoot);
  } catch (err) {
    warn(t.pipelineSyncFailed(String(err)));
    await provider.markBlocked(issue.id).catch(e => {
      warn(t.pipelineBlockedUpdateFailed(String(e)));
    });
    await notify({ eventType: 'fail', message: `${prefixLabel}${t.pipelineSyncFailedNotify}`, detail: String(err) });
    return;
  }

  // feature 브랜치 생성 — 실패 시 파이프라인 중단
  // 이 return도 try...finally 바깥이지만, checkout -b 실패 시 여전히 baseBranch에 있으므로 복귀 불필요
  try {
    git(['checkout', '-b', branch], projectRoot);
  } catch (err) {
    warn(t.pipelineBranchFailed(String(err)));
    await provider.markBlocked(issue.id).catch(e => {
      warn(t.pipelineBlockedUpdateFailed(String(e)));
    });
    await notify({ eventType: 'fail', message: `${prefixLabel}${t.pipelineBranchFailedNotify}`, detail: String(err) });
    return;
  }

  // --- In Progress 상태 업데이트 (브랜치 생성 성공 후) ---
  // 실패해도 파이프라인 계속 진행 — 상태 불일치는 warn으로 인지만 시켜줌
  await provider.markInProgress(issue.id).catch(err => {
    warn(t.pipelineIssueUpdateFailed(String(err)));
    // notify는 await 없이 fire-and-forget — 알림 실패가 파이프라인을 막으면 안 됨
    notify({ eventType: 'warn', message: `${prefixLabel}${t.pipelineIssueUpdateFailedNotify}`, detail: String(err) });
  });
  await notify({ eventType: 'start', message: `${prefixLabel}${t.pipelineIssueStart(issue.title)}` });
  await notify({ eventType: 'info', message: `${prefixLabel}${t.pipelineBranchCreated(branch)}` });

  try {
    // --- 플래닝 ---
    const { passed: planPassed, lastPlanText, failReason } = await runPlanningLoop(ctx);

    if (!planPassed) {
      // failReason 있음 = planIssue throw (세션 crash / 태스크 0개) — 재시도 없이 즉시 중단
      // failReason 없음 = MAX_PLAN_CYCLES 소진 — 반복 검토 후에도 PASS 못 받은 케이스
      const message = failReason
        ? `${prefixLabel}${t.pipelinePlanningFailed(failReason)}`
        : `${prefixLabel}${t.pipelinePlanningMaxFail(MAX_PLAN_CYCLES)}`;
      await notify({
        eventType: 'fail',
        message,
        detail: failReason ? undefined : (extractReviewSummary(lastPlanText) || undefined),
      });
      await provider.markBlocked(issue.id).catch(err => {
        warn(t.pipelineIssueUpdateFailed(String(err)));
      });
      return; // finally가 base 브랜치 복귀 처리
    }

    // --- 구현/리뷰 ---
    const { finalVerdict, finalReviewText, finalCommitSha, finalReviewModel, noChanges } = await runImplementationCycles(ctx);

    // --- 이슈 업데이트 ---
    if (noChanges) {
      // 변경사항 없음 — Done 처리 후 push 없이 복귀
      await provider.markDone(issue.id).catch(err => {
        warn(t.pipelineIssueUpdateFailed(String(err)));
      });
      return; // finally가 base 브랜치 복귀 처리
    }

    // --- push (상태 업데이트 전 먼저 수행 — push 실패 시 상태 불일치 방지) ---
    try {
      git(['push', 'origin', branch], projectRoot);
    } catch (err) {
      // push 실패 — 판정 결과 무관하게 Blocked 처리
      warn(t.pipelinePushFailed(String(err)));
      await provider.markBlocked(issue.id).catch(e => {
        warn(t.pipelineBlockedUpdateFailed(String(e)));
      });
      await notify({ eventType: 'fail', message: `${prefixLabel}${t.pipelinePushFailedNotify}`, detail: String(err) });
      return;
    }

    // --- 이슈 상태 업데이트 (push 성공 후) ---
    // push 성공이 확인된 후 상태 변경 — 순서 역전 시 push 실패 상태에서 Done/InReview로 잘못 마킹됨
    if (finalCommitSha) {
      await provider.updateAfterReview(finalVerdict, issue.identifier, finalCommitSha, finalReviewText, finalReviewModel).catch(err => {
        warn(t.pipelineReviewUpdateFailed(String(err)));
      });
    }

    // --- 알림 ---
    const modelLabel = finalReviewModel ? `(${finalReviewModel})` : '';
    const testGuide = extractImplementationSummary(finalReviewText);

    if (finalVerdict === 'PASS') {
      await notify({
        eventType: 'pass',
        message: `${prefixLabel}${t.pipelineReviewPassNotify(modelLabel)}`,
        detail: extractReviewSummary(finalReviewText) || undefined,
      });
      await notify({
        eventType: 'done',
        message: `${prefixLabel}${t.pipelineDonePass}`,
        detail: testGuide ? t.pipelineDonePassDetailWithGuide(branch, testGuide) : t.pipelineDonePassDetail(branch),
      });
    } else {
      await notify({
        eventType: finalVerdict === 'WARN' ? 'warn' : 'fail',
        message: `${prefixLabel}${t.pipelineDoneVerdict(finalVerdict, modelLabel)}`,
        detail: testGuide ? t.pipelineDoneVerdictDetailWithGuide(branch, testGuide) : t.pipelineDoneVerdictDetail(branch),
      });
    }

  } finally {
    // --- base 브랜치 복귀 (예외 발생 시에도 항상 실행) ---
    try {
      const uncommitted = git(['status', '--porcelain'], projectRoot);
      if (uncommitted) {
        git(['stash'], projectRoot);
      }
    } catch { /* ignore */ }
    try {
      git(['checkout', baseBranch], projectRoot);
    } catch {
      warn(t.pipelineBaseBranchFailed(baseBranch));
      await notify({ eventType: 'warn', message: `${prefixLabel}${t.pipelineBaseBranchFailedNotify}` });
    }
  }
}
