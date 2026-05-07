import { config } from 'dotenv';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CONFIG_DIR_NAME, PROMPTS_DIR_NAME } from '../config.js';
import { t } from '../locales/index.js';

/** 현재 패키지 루트 디렉토리 절대 경로를 반환함 */
export function getPackageDir(): string {
  // dist/utils/env.js → dist/utils/ → dist/ → package root
  return dirname(dirname(dirname(fileURLToPath(import.meta.url))));
}

/** 프롬프트 파일이 위치한 디렉토리 경로를 반환함 */
export function getPromptsDir(): string {
  return join(getPackageDir(), PROMPTS_DIR_NAME);
}

/** 프로젝트의 runs 디렉토리 경로를 반환함 */
export function getRunsDir(projectRoot: string): string {
  return join(projectRoot, CONFIG_DIR_NAME, 'runs');
}

/**
 * 프로젝트 루트의 .dev-nobiya/.env를 로드함.
 * 파일이 없으면 시스템 환경변수를 그대로 사용함 — 환경변수 검증은 validate.ts에서 수행.
 */
export function loadEnv(projectRoot: string): void {
  const envPath = join(projectRoot, CONFIG_DIR_NAME, '.env');
  if (existsSync(envPath)) {
    config({ path: envPath });
  }
}

/**
 * 필수 환경변수를 읽어 반환함. 값이 없으면 예외를 던짐.
 * @param key 환경변수 이름
 */
export function requireEnv(key: string): string {
  const value = process.env[key];
  // 값이 없거나 빈 문자열이면 필수 환경변수 누락으로 간주해 즉시 중단
  if (!value) {
    throw new Error(t.envVarRequired(key));
  }
  return value;
}

/**
 * 선택적 환경변수를 읽어 반환함. 값이 없으면 기본값을 반환함.
 * @param key 환경변수 이름
 * @param defaultValue 값이 없을 때 사용할 기본값 (기본: 빈 문자열)
 */
export function optionalEnv(key: string, defaultValue = ''): string {
  return process.env[key] ?? defaultValue;
}

/** CLAUDE_PROJECT_DIR 환경변수 또는 현재 작업 디렉토리를 프로젝트 루트로 반환함 */
export function getProjectRoot(): string {
  return process.env['CLAUDE_PROJECT_DIR'] ?? process.cwd();
}

/**
 * DEV_NOBIYA_LANG 환경변수에 따라 언어 지시문을 반환함.
 * work-plan, 리뷰 결과 등 모든 산출물에 적용되며, 기본값은 한국어(ko)임.
 */
export function getLangInstruction(): string {
  const lang = (process.env['DEV_NOBIYA_LANG'] ?? 'ko').toLowerCase();
  if (lang === 'en') {
    return 'Write all output (verdict reason, issues found, summaries, etc.) in English.';
  }
  return '모든 출력(판정 이유, 발견된 문제, 요약 등)은 한국어로 작성할 것.';
}
