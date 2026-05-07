import type { Issue, Verdict } from '../types/index.js';

/**
 * 이슈 트래커 provider 인터페이스.
 * Linear, GitHub Issues, Jira 등 구현체가 이 인터페이스를 구현함.
 */
export interface IssueProvider {
  /**
   * 이 provider가 동작하기 위해 필요한 환경변수 키 목록을 반환함.
   * validateEnv에서 provider별 필수 키를 주입받는 데 사용함.
   */
  getRequiredEnvKeys(): string[];

  /**
   * 이슈를 조회할 소스 목록을 반환함.
   * Linear: 팀 키 목록, GitHub: ["owner/repo"], Jira: [프로젝트 키]
   * 소스가 없거나 필수 설정이 빠진 경우 빈 배열을 반환함.
   */
  getSources(): string[];
  /**
   * Todo 상태 이슈 목록을 가져옴.
   * @param source Linear 팀 키, GitHub "owner/repo", Jira 프로젝트 키
   * @param limit 최대 조회 수 (기본값: provider별 상이)
   */
  fetchTodoIssues(source: string, limit?: number): Promise<Issue[]>;

  /**
   * 이슈 상태를 In Progress로 변경함.
   * @param issueId provider별 이슈 ID
   */
  markInProgress(issueId: string): Promise<void>;

  /**
   * 이슈 상태를 Done으로 변경함.
   * @param issueId provider별 이슈 ID
   */
  markDone(issueId: string): Promise<void>;

  /**
   * 이슈 상태를 Blocked로 변경함.
   * @param issueId provider별 이슈 ID
   */
  markBlocked(issueId: string): Promise<void>;

  /**
   * 이슈 상태를 In Review로 변경함.
   * @param issueId provider별 이슈 ID
   */
  markInReview(issueId: string): Promise<void>;

  /**
   * 코드 리뷰 완료 후 이슈에 결과를 반영함 (코멘트 추가 + 상태 변경).
   * @param verdict 리뷰 판정 결과
   * @param identifier 이슈 식별자 (예: "TEAM-33", "#42")
   * @param commitSha 리뷰 대상 커밋 SHA
   * @param reviewText 리뷰 본문 텍스트
   * @param reviewModel 리뷰에 사용된 모델명
   */
  updateAfterReview(
    verdict: Verdict,
    identifier: string,
    commitSha: string,
    reviewText: string,
    reviewModel: string
  ): Promise<void>;
}
