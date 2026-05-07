import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getPromptsDir, getLangInstruction } from '../utils/env.js';
import { countPending, saveFeedback, extractReviewSummary } from '../utils/issue-pipeline-utils.js';
import { notify } from '../services/notify.js';
import { t } from '../locales/index.js';
import { spawnClaude, runPlanReview } from './claude-session-runner.js';
import { PROMPT_PLAN_ISSUE_DECOMPOSE, MAX_PLAN_CYCLES } from '../config.js';
import type { PipelineContext } from './pipeline-types.js';

/**
 * 이슈를 분석하여 work-plan 태스크 목록을 생성함.
 * 아래 세 가지 경우 모두 throw — 호출자(runPlanningLoop)가 catch 후 failReason으로 처리함:
 *   - 프롬프트 파일 없음: 패키지 내장 파일 손상/누락 (설정 오류, 재시도 불가)
 *   - 세션 비정상 종료: Claude 프로세스가 0이 아닌 exit code로 종료
 *   - 태스크 0개: 플래닝 결과가 빈 work-plan (유효하지 않은 결과)
 * @param ctx 파이프라인 실행 컨텍스트
 * @param planFile work-plan 파일 경로
 * @param feedbackFile 이전 피드백 파일 경로
 */
async function planIssue(ctx: PipelineContext, planFile: string, feedbackFile: string): Promise<void> {
  const { issue, projectRoot, runtimeDir } = ctx;
  const promptFile = join(getPromptsDir(), PROMPT_PLAN_ISSUE_DECOMPOSE);

  // 패키지 내장 파일 손상/누락 — 설정 오류이므로 즉시 중단
  if (!existsSync(promptFile)) {
    throw new Error(t.planningPromptFileMissing(promptFile));
  }

  const rawPrompt = readFileSync(promptFile, 'utf8');
  const feedbackContent = existsSync(feedbackFile) ? readFileSync(feedbackFile, 'utf8').trim() : '';
  const promptWithFeedback = feedbackContent
    ? rawPrompt.replaceAll('{{REVIEW_FEEDBACK}}', `## 이전 피드백\n\n${feedbackContent}`)
    : rawPrompt.replaceAll('{{REVIEW_FEEDBACK}}', '');
  const prompt = promptWithFeedback
    .replaceAll('{{LANG}}', getLangInstruction())
    .replaceAll('{{RUNTIME_DIR}}', runtimeDir)
    .replaceAll('{{IDENTIFIER}}', issue.identifier)
    .replaceAll('{{TITLE}}', issue.title)
    .replaceAll('{{DESCRIPTION}}', issue.description ?? '(설명 없음)');

  writeFileSync(planFile, '', 'utf8');

  // 세션 비정상 종료 — Claude 프로세스 실패이므로 결과를 신뢰할 수 없음
  if (!spawnClaude(prompt, projectRoot)) {
    throw new Error(t.planningSessionFailed);
  }

  // 태스크 0개 — 플래닝이 유효한 결과를 생성하지 못한 것으로 간주
  if (countPending(planFile) === 0) {
    throw new Error(t.planningNoTasks);
  }
}

/**
 * 플래닝 루프를 실행함. MAX_PLAN_CYCLES 안에 PASS가 나오면 true, 소진되면 false 반환.
 * @returns passed: 플래닝 통과 여부, lastPlanText: 마지막 검토 결과 텍스트,
 *          failReason: planIssue throw 시 에러 메시지 (MAX_PLAN_CYCLES 소진과 구분용)
 */
export async function runPlanningLoop(ctx: PipelineContext): Promise<{ passed: boolean; lastPlanText: string; failReason?: string }> {
  const { issue, projectRoot, runtimeDir, planFile, feedbackFile, prefixLabel } = ctx;

  let lastPlanText = '';
  for (let planCycle = 0; planCycle < MAX_PLAN_CYCLES; planCycle++) {
    writeFileSync(planFile, '', 'utf8');
    // planIssue throw = 세션 crash 또는 태스크 0개 — 재시도 무의미, 즉시 중단
    // failReason을 반환해 processIssue가 케이스별로 적절한 메시지를 전송하게 함
    try {
      await planIssue(ctx, planFile, feedbackFile);
    } catch (err) {
      return { passed: false, lastPlanText: '', failReason: err instanceof Error ? err.message : String(err) };
    }
    const taskCount = countPending(planFile);
    const taskList = readFileSync(planFile, 'utf8')
      .split('\n')
      .filter(l => /^- \[ \]/.test(l))
      .map(l => l.replace(/^- \[ \] /, ''))
      .join('\n');
    await notify({ eventType: 'info', message: `${prefixLabel}${t.planningDone(taskCount)}`, detail: taskList });

    const { verdict: planVerdict, text: planText } = runPlanReview(issue, projectRoot, runtimeDir);
    if (planVerdict === 'PASS') {
      await notify({
        eventType: 'info',
        message: `${prefixLabel}${t.planningReviewPass}`,
        detail: extractReviewSummary(planText) || undefined,
      });
      return { passed: true, lastPlanText: planText };
    }

    lastPlanText = planText;
    saveFeedback(feedbackFile, t.planningFeedbackFail(planCycle + 1), planText);
    await notify({
      eventType: 'warn',
      message: `${prefixLabel}${t.planningReviewFail(planCycle + 1, MAX_PLAN_CYCLES)}`,
      detail: extractReviewSummary(planText) || undefined,
    });
  }

  return { passed: false, lastPlanText };
}
