// 플래닝 검토 FAIL 시 재시도 최대 횟수
// 초과 시 마지막 플랜으로 구현 진행
export const MAX_PLAN_CYCLES = 3;

// 태스크 체크 FAIL 시 재시도 최대 횟수
// 초과 시 미완료 태스크가 있어도 코드 리뷰로 넘어감
export const MAX_IMPL_CYCLES = 3;

// 코드 리뷰 사이클 최대 횟수
// 초과 시 FAIL/WARN 상태로 브랜치 push 후 종료
export const MAX_REVIEW_CYCLES = 5;

// 같은 이슈의 런타임 디렉토리 최대 보존 수 (-1 = 무제한)
// 재실행 시 오래된 것부터 삭제
export const RUNS_KEEP_COUNT: number = 3;

// 런타임 디렉토리 보존 기간 (일, -1 = 무제한)
// 마지막 수정일 기준으로 초과된 것 삭제
export const RUNS_KEEP_DAYS: number = 30;

// 구현 실행 프롬프트 파일명
export const PROMPT_IMPL_EXECUTE = 'IMPL-EXECUTE.md';

// 이슈 분해 플래닝 프롬프트 파일명
export const PROMPT_PLAN_ISSUE_DECOMPOSE = 'PLAN-ISSUE-DECOMPOSE.md';

// 플래닝 요건 검증 프롬프트 파일명
export const PROMPT_PLAN_REQUIREMENTS_VERIFY = 'PLAN-REQUIREMENTS-VERIFY.md';

// 구현 완료 체크 프롬프트 파일명
export const PROMPT_IMPL_COMPLETION_VERIFY = 'IMPL-COMPLETION-VERIFY.md';

// 코드 품질 리뷰 프롬프트 파일명
export const PROMPT_CODE_QUALITY_REVIEW = 'CODE-QUALITY-REVIEW.md';

// 코드 수정 후 검증 프롬프트 파일명
export const PROMPT_CODE_FIX_VERIFY = 'CODE-FIX-VERIFY.md';

// 구현 태스크 큐 파일명
export const FILE_WORK_PLAN = 'work-plan.md';

// 리뷰 피드백 누적 파일명
export const FILE_REVIEW_FEEDBACK = 'review-feedback.md';

// 플래닝 검토 결과 파일명
export const FILE_PLAN_REVIEW_RESULT = 'plan-review-result.md';

// 구현 완료 체크 결과 파일명
export const FILE_IMPL_REVIEW_RESULT = 'impl-review-result.md';

// 코드 품질 리뷰 결과 파일명
export const FILE_REVIEW_RESULT = 'review-result.md';

// 코드 수정 검증 결과 파일명
export const FILE_CODE_FIX_RESULT = 'code-fix-verify-result.md';

// Task Runner 중복 실행 방지 락 파일명
export const FILE_LOCK = '.running';

// 프롬프트 파일이 위치하는 패키지 내 디렉토리명
export const PROMPTS_DIR_NAME = 'prompts';

// 프로젝트별 설정 및 런타임 파일이 위치하는 디렉토리명
export const CONFIG_DIR_NAME = '.dev-nobiya';

