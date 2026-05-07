import { ko } from './ko.js';
import { en } from './en.js';

/**
 * DEV_NOBIYA_LANG 환경변수로 출력 언어를 설정함. 기본값: ko.
 * 지원 언어: ko (한국어), en (English)
 * 설정 위치: .dev-nobiya/.env
 *
 * Proxy를 사용해 접근 시점에 환경변수를 읽음 — loadEnv() 이후에도 언어가 올바르게 적용됨.
 */
export const t = new Proxy({} as typeof ko, {
  get(_, prop: string) {
    const lang = (process.env['DEV_NOBIYA_LANG'] ?? 'ko').toLowerCase();
    const messages = lang === 'en' ? en : ko;
    return messages[prop as keyof typeof ko];
  },
});
