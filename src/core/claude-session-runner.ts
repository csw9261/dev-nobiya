import { spawnSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { warn } from '../utils/logger.js';
import { notify } from '../services/notify.js';
import { t } from '../locales/index.js';
import { getPromptsDir, getLangInstruction } from '../utils/env.js';
import {
  PROMPT_PLAN_REQUIREMENTS_VERIFY,
  PROMPT_IMPL_COMPLETION_VERIFY,
  PROMPT_CODE_FIX_VERIFY,
  FILE_PLAN_REVIEW_RESULT,
  FILE_IMPL_REVIEW_RESULT,
  FILE_CODE_FIX_RESULT,
} from '../config.js';
import type { Issue } from '../types/index.js';

/** runVerifySession에 전달할 설정 */
interface VerifySessionConfig {
  /** 실행할 프롬프트 파일 경로 */
  promptFile: string;
  /** Claude 세션 결과를 저장할 파일 경로 */
  resultFile: string;
  /** 프롬프트 내 {{KEY}} 템플릿을 치환할 변수 맵 */
  promptVars: Record<string, string>;
  /** 세션 오류 시 출력할 경고 메시지 */
  failWarnMessage: string;
  /** Claude를 실행할 작업 디렉토리 (대상 프로젝트 루트) */
  cwd: string;
}

/**
 * claude CLI를 프롬프트와 함께 실행함.
 * OS 레벨 오류(ENOENT 등)와 비정상 종료를 모두 감지해 false 반환.
 * @returns 정상 종료 시 true, 오류/비정상 종료 시 false
 */
export function spawnClaude(prompt: string, cwd: string): boolean {
  const result = spawnSync('claude', ['-p', prompt], {
    stdio: ['inherit', 'inherit', 'inherit'],
    cwd,
    env: process.env,
  });
  return !result.error && result.status === 0;
}

/**
 * Claude 세션을 실행해 결과 파일에서 VERDICT를 파싱하는 공통 검증 로직.
 * 프롬프트 파일 없음 또는 세션 비정상 종료 시 FAIL로 처리함 — 검증을 못 한 것이므로 통과 불가.
 */
export function runVerifySession(config: VerifySessionConfig): { verdict: 'PASS' | 'FAIL'; text: string } {
  // 프롬프트 파일 없음 = 패키지 내장 파일 손상/누락 → FAIL (설정 오류이므로 통과 불가)
  if (!existsSync(config.promptFile)) {
    warn(t.verifyPromptFileMissing(config.promptFile));
    return { verdict: 'FAIL', text: '' };
  }

  let prompt = readFileSync(config.promptFile, 'utf8');
  // LANG은 모든 프롬프트에 공통으로 주입 — promptVars에 별도 지정 불필요
  prompt = prompt.replaceAll('{{LANG}}', getLangInstruction());
  for (const [key, val] of Object.entries(config.promptVars)) {
    prompt = prompt.replaceAll(`{{${key}}}`, val);
  }

  writeFileSync(config.resultFile, '', 'utf8');

  // 세션 비정상 종료 = 검증 불가 → FAIL (PASS로 처리하면 검증이 무력화됨)
  if (!spawnClaude(prompt, config.cwd)) {
    warn(config.failWarnMessage);
    return { verdict: 'FAIL', text: '' };
  }

  const text = existsSync(config.resultFile) ? readFileSync(config.resultFile, 'utf8') : '';
  // 결과 파일이 비어 있으면 FAIL로 처리 — 경고 로그 + 알림으로 인지
  // notify는 fire-and-forget (동기 함수라 await 불가) — 이전 단계 알림으로 어느 이슈인지 파악 가능
  if (!text.trim()) {
    warn(t.verifyResultEmpty(config.resultFile));
    notify({ eventType: 'warn', message: t.verifyResultEmptyNotify });
  }
  const verdict = /VERDICT:\s*PASS/i.test(text) ? 'PASS' : 'FAIL';
  return { verdict, text };
}

/**
 * 플래닝 결과가 이슈 요구사항을 충족하는지 Claude 세션으로 검토함.
 * 프롬프트 파일 없음 또는 세션 오류 시 FAIL로 처리함.
 * @param issue 검토 대상 이슈
 * @param projectRoot 프로젝트 루트 경로
 * @param runtimeDir 런타임 파일 저장 디렉토리
 */
export function runPlanReview(issue: Issue, projectRoot: string, runtimeDir: string): { verdict: 'PASS' | 'FAIL'; text: string } {
  return runVerifySession({
    promptFile: join(getPromptsDir(), PROMPT_PLAN_REQUIREMENTS_VERIFY),
    resultFile: join(runtimeDir, FILE_PLAN_REVIEW_RESULT),
    promptVars: {
      RUNTIME_DIR: runtimeDir,
      IDENTIFIER: issue.identifier,
      TITLE: issue.title,
      DESCRIPTION: issue.description ?? '(설명 없음)',
    },
    failWarnMessage: t.planReviewSessionFailed,
    cwd: projectRoot,
  });
}

/**
 * 구현 완료 여부를 Claude 세션으로 검증함.
 * 프롬프트 파일 없음 또는 세션 오류 시 FAIL로 처리함.
 * @param projectRoot 프로젝트 루트 경로
 * @param runtimeDir 런타임 파일 저장 디렉토리
 */
export function runImplReview(projectRoot: string, runtimeDir: string): { verdict: 'PASS' | 'FAIL'; text: string } {
  return runVerifySession({
    promptFile: join(getPromptsDir(), PROMPT_IMPL_COMPLETION_VERIFY),
    resultFile: join(runtimeDir, FILE_IMPL_REVIEW_RESULT),
    promptVars: { RUNTIME_DIR: runtimeDir },
    failWarnMessage: t.implCheckSessionFailed,
    cwd: projectRoot,
  });
}

/**
 * 코드 리뷰 피드백 반영 후 보완 작업이 완료됐는지 Claude 세션으로 검증함.
 * 프롬프트 파일 없음 또는 세션 오류 시 FAIL로 처리함.
 * @param projectRoot 프로젝트 루트 경로
 * @param runtimeDir 런타임 파일 저장 디렉토리
 */
export function runCodeFixVerify(projectRoot: string, runtimeDir: string): { verdict: 'PASS' | 'FAIL'; text: string } {
  return runVerifySession({
    promptFile: join(getPromptsDir(), PROMPT_CODE_FIX_VERIFY),
    resultFile: join(runtimeDir, FILE_CODE_FIX_RESULT),
    promptVars: { RUNTIME_DIR: runtimeDir },
    failWarnMessage: t.codeFixCheckSessionFailed,
    cwd: projectRoot,
  });
}
