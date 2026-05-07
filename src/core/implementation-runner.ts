import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { info, warn } from '../utils/logger.js';
import { saveFeedback, appendFixTask, extractImplFixTasks, extractFixTasks, extractReviewSummary, countPending } from '../utils/issue-pipeline-utils.js';
import { notify } from '../services/notify.js';
import { git } from '../utils/git.js';
import { runImplReview, runCodeFixVerify } from './claude-session-runner.js';
import { runTaskRunner } from './task-runner.js';
import { reviewCode } from '../services/code-reviewer.js';
import { MAX_IMPL_CYCLES, MAX_REVIEW_CYCLES } from '../config.js';
import type { PipelineContext, ImplCyclesResult } from './pipeline-types.js';
import { t } from '../locales/index.js';

/**
 * 구현-리뷰 사이클을 실행함. Linear 처리 없이 최종 판정 결과만 반환.
 * noChanges가 true이면 변경사항 없음(이미 구현됨) 케이스임.
 */
export async function runImplementationCycles(ctx: PipelineContext): Promise<ImplCyclesResult> {
  const { issue, projectRoot, runtimeDir, planFile, feedbackFile, prefixLabel, branch, baseBranch, provider } = ctx;

  let finalVerdict = 'FAIL' as ImplCyclesResult['finalVerdict'];
  let finalReviewText = '';
  let finalCommitSha = '';
  let finalReviewModel = '';

  for (let reviewCycle = 0; reviewCycle < MAX_REVIEW_CYCLES; reviewCycle++) {
    // 구현-커밋 루프: 체크 PASS + 커밋 성공까지 또는 MAX_IMPL_CYCLES 소진까지 반복
    for (let implAttempt = 0; implAttempt < MAX_IMPL_CYCLES; implAttempt++) {
      await runTaskRunner({
        branch,
        projectRoot,
        runtimeDir,
        lockId: issue.identifier,
        ...(reviewCycle > 0 ? { reviewFixCycle: reviewCycle } : {}),
      });

      // 첫 구현 사이클은 태스크 완료 여부 검증, 이후는 코드 리뷰 보완 결과 검증
      const checkResult = reviewCycle === 0
        ? runImplReview(projectRoot, runtimeDir)
        : runCodeFixVerify(projectRoot, runtimeDir);

      if (checkResult.verdict === 'FAIL') {
        saveFeedback(feedbackFile, t.implTaskCheckFeedback(implAttempt + 1), checkResult.text);

        // 첫 사이클: 미완료 항목 테이블 파싱, 이후: 발견된 문제 테이블 파싱 (형식 다름)
        const fixTasks = reviewCycle === 0
          ? extractImplFixTasks(checkResult.text)
          : extractFixTasks(checkResult.text, reviewCycle);

        if (fixTasks.length > 0) {
          for (const task of fixTasks) {
            appendFixTask(planFile, issue.identifier, task);
          }
        } else {
          appendFixTask(planFile, issue.identifier, t.implFixTaskLabel(implAttempt + 1));
        }
        await notify({ eventType: 'warn', message: `${prefixLabel}${t.implTaskCheckFail(implAttempt + 1, MAX_IMPL_CYCLES)}` });
        continue;
      }

      // 체크 PASS
      const contextLabel = reviewCycle === 0 ? t.implContextLabelFirst : t.implContextLabelNth(reviewCycle);
      await notify({
        eventType: 'info',
        message: `${prefixLabel}${t.implTaskCheckPass(contextLabel)}`,
        detail: extractReviewSummary(checkResult.text) || undefined,
      });

      // 미완료 태스크 경고
      const remaining = countPending(planFile);
      if (remaining > 0) {
        await notify({ eventType: 'warn', message: `${prefixLabel}${t.implPendingTasks(remaining)}` });
      }

      // 커밋
      let gitStatus: string;
      try {
        gitStatus = git(['status', '--porcelain'], projectRoot);
      } catch (err) {
        // git status 실패 — 드문 예외 상황(권한 오류, git 객체 손상 등)
        // Blocked 처리 후 즉시 반환
        warn(t.implGitStatusFailed(String(err)));
        await provider.markBlocked(issue.id).catch(() => {});
        await notify({ eventType: 'fail', message: `${prefixLabel}${t.implGitStatusFailedNotify}`, detail: String(err) });
        return { finalVerdict: 'FAIL', finalReviewText: '', finalCommitSha: '', finalReviewModel: '', noChanges: false };
      }
      // 변경사항 없음 — 구현 루프 탈출 후 리뷰로 진행
      if (!gitStatus) break;

      git(['add', '-A'], projectRoot);
      const completedTasks = readFileSync(planFile, 'utf8')
        .split('\n')
        .filter(l => l.startsWith('- [x]'))
        .map(l => l.replace(/^- \[x\] /, '').split(' — ')[0].trim()); // ' — ' 이후 설명 제거, 태스크명만 커밋 메시지에 포함
      const subject = t.implCommitSubject(issue.identifier);
      const body = completedTasks.map(task => `- ${task}`).join('\n');
      const commitMsg = `${subject}\n\n${body}`;
      const commitResult = spawnSync('git', ['-C', projectRoot, 'commit', '-m', commitMsg], {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      if (!commitResult.error && commitResult.status === 0) {
        info(t.implCommitDone);
        break;
      }

      // 커밋 실패 — 즉시 Blocked 처리 후 중단
      const commitError = [commitResult.stdout, commitResult.stderr]
        .map(s => s?.trim())
        .filter(Boolean)
        .join('\n');
      warn(t.implCommitFailed(commitError));
      await provider.markBlocked(issue.id).catch(e => {
        warn(t.implBlockedUpdateFailed(String(e)));
      });
      await notify({ eventType: 'fail', message: `${prefixLabel}${t.implCommitFailedNotify}`, detail: commitError || undefined });
      return { finalVerdict: 'FAIL', finalReviewText: '', finalCommitSha: '', finalReviewModel: '', noChanges: false };
    }

    // 코드 리뷰
    await notify({ eventType: 'start', message: `${prefixLabel}${t.implReviewSessionStart(reviewCycle + 1)}` });
    const reviewResult = await reviewCode({ type: 'base', branch: baseBranch }, projectRoot, runtimeDir);

    if (!reviewResult) {
      // 변경사항 없음 — 이미 구현된 상태. Linear Done은 processIssue에서 처리
      await notify({ eventType: 'pass', message: `${prefixLabel}${t.implNoChanges}` });
      return { finalVerdict: 'PASS', finalReviewText: '', finalCommitSha: '', finalReviewModel: '', noChanges: true };
    }

    const { verdict, reviewText, commitSha, reviewModel } = reviewResult;
    finalVerdict = verdict;
    finalReviewText = reviewText;
    finalCommitSha = commitSha;
    finalReviewModel = reviewModel;

    // 코드 리뷰 PASS — 사이클 종료
    if (verdict === 'PASS') break;

    // WARN/FAIL: 피드백 저장 후 보완 태스크 추가
    saveFeedback(feedbackFile, t.implReviewFeedback(reviewCycle + 1, verdict), reviewText);
    await notify({
      eventType: verdict === 'WARN' ? 'warn' : 'fail',
      message: `${prefixLabel}${t.implReviewResultNotify(reviewCycle + 1, verdict)}`,
      detail: extractReviewSummary(reviewText),
    });
    if (reviewCycle < MAX_REVIEW_CYCLES - 1) {
      const fixTasks = extractFixTasks(reviewText, reviewCycle);
      if (fixTasks.length > 0) {
        for (const task of fixTasks) {
          appendFixTask(planFile, issue.identifier, task);
        }
      } else {
        appendFixTask(planFile, issue.identifier, t.implReviewFixTaskLabel(reviewCycle + 1));
      }
      await notify({
        eventType: 'info',
        message: `${prefixLabel}${t.implFixResumeNotify(reviewCycle + 1)}`,
      });
    }
  }

  return { finalVerdict, finalReviewText, finalCommitSha, finalReviewModel, noChanges: false };
}
