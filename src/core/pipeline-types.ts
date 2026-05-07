import type { Issue, Verdict } from '../types/index.js';
import type { IssueProvider } from '../services/issue-provider.js';

/** 파이프라인 단계 함수들이 공유하는 실행 컨텍스트 */
export interface PipelineContext {
  /** 처리 중인 이슈 */
  issue: Issue;
  /** 대상 프로젝트 루트 경로 */
  projectRoot: string;
  /** 런타임 파일(work-plan, 피드백 등)이 저장되는 디렉토리 */
  runtimeDir: string;
  /** work-plan 파일 경로 */
  planFile: string;
  /** 리뷰 피드백 파일 경로 */
  feedbackFile: string;
  /** 알림 메시지 앞에 붙는 이슈 식별자 레이블 (예: "[TEAM-33] ") */
  prefixLabel: string;
  /** 구현 작업에 사용되는 브랜치명 */
  branch: string;
  /** PR 대상 베이스 브랜치명 */
  baseBranch: string;
  /** 이슈 트래커 provider 구현체 */
  provider: IssueProvider;
}

/** runImplementationCycles 반환값 */
export interface ImplCyclesResult {
  /** 최종 코드 리뷰 판정 결과 */
  finalVerdict: Verdict;
  /** 최종 리뷰 본문 텍스트 */
  finalReviewText: string;
  /** 최종 커밋 SHA */
  finalCommitSha: string;
  /** 리뷰에 사용된 모델명 */
  finalReviewModel: string;
  /** 구현 후 변경사항이 없는 경우 true (커밋 없음) */
  noChanges: boolean;
}
