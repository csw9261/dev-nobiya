export type Verdict = 'PASS' | 'WARN' | 'FAIL';

export type ReviewMode =
  | { type: 'commit'; sha: string }
  | { type: 'base'; branch: string };

export interface ReviewResult {
  /** 리뷰 판정 결과 */
  verdict: Verdict;
  /** 리뷰 본문 텍스트 */
  reviewText: string;
  /** 리뷰 대상 커밋 메시지 */
  commitMsg: string;
  /** 리뷰 대상 커밋 SHA */
  commitSha: string;
  /** 리뷰에 사용된 모델명 */
  reviewModel: string;
}

export interface Issue {
  /** provider 내부 이슈 ID (Linear UUID, GitHub number 등) */
  id: string;
  /** 사용자에게 표시되는 이슈 식별자 (예: "TEAM-33", "#42") */
  identifier: string;
  /** 이슈 제목 */
  title: string;
  /** 이슈 상세 설명 */
  description?: string;
}

export interface NotifyOptions {
  /** 알림 이벤트 타입 — 채널별 아이콘/색상 결정에 사용됨 */
  eventType: 'pass' | 'warn' | 'fail' | 'start' | 'done' | 'error' | 'commit' | 'info';
  /** 알림 주요 메시지 */
  message: string;
  /** 알림 부가 설명 (생략 가능) */
  detail?: string;
}
