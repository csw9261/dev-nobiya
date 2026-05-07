import { execFileSync, spawnSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getPromptsDir, getLangInstruction } from '../utils/env.js';
import { info, warn } from '../utils/logger.js';
import { t } from '../locales/index.js';
import { git } from '../utils/git.js';
import type { ReviewMode, ReviewResult } from '../types/index.js';
import { PROMPT_CODE_QUALITY_REVIEW, FILE_REVIEW_RESULT } from '../config.js';

/**
 * 리뷰 텍스트에서 VERDICT 판정을 파싱해 반환함.
 * PASS/WARN이 없으면 FAIL로 처리함.
 */
function parseVerdict(text: string): import('../types/index.js').Verdict {
  if (/VERDICT:\s*PASS/i.test(text)) return 'PASS';
  if (/VERDICT:\s*WARN/i.test(text)) return 'WARN';
  return 'FAIL';
}

/**
 * ReviewMode에 따라 git diff 또는 git show 결과를 반환함.
 * @param mode commit 모드(특정 SHA)이거나 base 모드(브랜치 대비 HEAD)
 */
function buildReviewTarget(mode: ReviewMode, cwd: string): string {
  // maxBuffer: 대용량 diff 처리를 위해 50MB로 설정. execFileSync로 셸 우회해 인자 주입 방지
  const opts = { encoding: 'utf8' as const, maxBuffer: 50 * 1024 * 1024 };
  if (mode.type === 'commit') {
    return execFileSync('git', ['-C', cwd, 'show', mode.sha], opts);
  }
  return execFileSync('git', ['-C', cwd, 'diff', `${mode.branch}...HEAD`], opts);
}

/**
 * Claude를 사용해 코드 리뷰 세션을 실행하고 결과를 반환함.
 * 변경사항이 없으면 null을 반환함.
 * @param mode 리뷰 대상 지정 방식 (commit SHA 또는 base 브랜치)
 * @param projectRoot 리뷰할 프로젝트 루트 경로
 * @param runtimeDir 리뷰 결과 파일을 저장할 런타임 디렉토리
 */
export async function reviewCode(mode: ReviewMode, projectRoot: string, runtimeDir: string): Promise<ReviewResult | null> {
  const promptFile = join(getPromptsDir(), PROMPT_CODE_QUALITY_REVIEW);
  const resultFile = join(runtimeDir, FILE_REVIEW_RESULT);

  if (!existsSync(promptFile)) {
    throw new Error(t.promptFileMissing(PROMPT_CODE_QUALITY_REVIEW));
  }

  const reviewTarget = buildReviewTarget(mode, projectRoot);
  if (!reviewTarget.trim()) {
    return null;
  }

  const rawPrompt = readFileSync(promptFile, 'utf8');
  const prompt = rawPrompt
    .replaceAll('{{LANG}}', getLangInstruction())
    .replaceAll('{{RUNTIME_DIR}}', runtimeDir)
    .replaceAll('{{REVIEW_TARGET}}', reviewTarget);

  writeFileSync(resultFile, '', 'utf8');

  const result = spawnSync('claude', ['-p', prompt], {
    stdio: ['inherit', 'inherit', 'inherit'],
    cwd: projectRoot,
    env: process.env,
  });

  // OS 레벨 오류(ENOENT 등)와 비정상 종료 모두 감지
  if (result.error || result.status !== 0) {
    throw new Error(t.reviewSessionFailed(result.status));
  }

  const reviewText = existsSync(resultFile) ? readFileSync(resultFile, 'utf8') : '';
  // 결과 파일이 비어 있으면 FAIL로 처리되지만 원인 파악을 위해 경고 출력
  if (!reviewText.trim()) warn(t.reviewResultEmpty(resultFile));
  const verdict = parseVerdict(reviewText);

  const commitSha = git(['rev-parse', 'HEAD'], projectRoot);
  const commitMsg = git(['log', '-1', '--pretty=%s'], projectRoot);
  const reviewModel = 'claude';

  info(t.reviewDone(verdict));
  return { verdict, reviewText, commitMsg, commitSha, reviewModel };
}
