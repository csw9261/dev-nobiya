/**
 * 한국어 메시지 정의.
 * 파라미터 포함 메시지는 함수 형태로 정의함.
 */
export const ko = {
  // env.ts
  envVarRequired: (key: string) => `${key} 환경변수 필요`,

  // provider-factory.ts
  unsupportedIssueProvider: (provider: string) => `지원하지 않는 ISSUE_PROVIDER: ${provider} (지원: linear, github, jira)`,

  // notify.ts
  notifyChannelNotImplemented: (channel: string) => `${channel} 알림 미구현 — 추후 지원 예정`,
  unknownNotifyChannel: (channel: string) => `알 수 없는 NOTIFY_CHANNEL: ${channel}`,

  // code-reviewer.ts
  promptFileMissing: (filename: string) => `${filename} 없음. 패키지 설치 상태를 확인하세요.`,
  reviewSessionFailed: (exitCode: number | null) => `리뷰 세션 비정상 종료 (exit: ${exitCode})`,
  reviewResultEmpty: (resultFile: string) => `리뷰 결과 파일이 비어 있음 — FAIL 처리: ${resultFile}`,
  reviewDone: (verdict: string) => `리뷰 완료: ${verdict}`,

  // linear-provider.ts
  linearApiError: (status: number) => `Linear API 오류: HTTP ${status}`,
  linearStateUuidMissing: (stateName: string) => `${stateName} UUID 미설정 — 상태 변경 스킵`,
  linearStateUpdated: (stateName: string) => `Linear -> ${stateName}`,
  linearIssueNotFound: (ticketId: string) => `Linear에서 ${ticketId} 이슈 못 찾음 — 업데이트 스킵`,
  linearReviewCommentAdded: 'Linear 리뷰 코멘트 추가됨',

  // discord-notify.ts
  discordNotifyFailed: (status: number) => `Discord 알림 실패 (HTTP ${status})`,
  discordNotifyError: (err: string) => `Discord 알림 오류: ${err}`,

  // planning-runner.ts
  planningFeedbackFail: (cycle: number) => `플래닝 검토 ${cycle}회 FAIL`,
  planningPromptFileMissing: (promptFile: string) => `플래닝 프롬프트 파일 없음: ${promptFile}`,
  planningSessionFailed: '플래닝 세션 비정상 종료',
  planningNoTasks: '플래닝 결과 태스크 없음',
  planningDone: (count: number) => `플래닝 완료: 태스크 ${count}개`,
  planningReviewPass: '플래닝 검토 PASS',
  planningReviewFail: (cycle: number, max: number) => `플래닝 검토 FAIL (${cycle}/${max})`,

  // claude-session-runner.ts
  verifyPromptFileMissing: (promptFile: string) => `프롬프트 파일 없음 — FAIL 처리: ${promptFile}`,
  verifyResultEmpty: (resultFile: string) => `검증 결과 파일이 비어 있음 — FAIL 처리: ${resultFile}`,
  verifyResultEmptyNotify: '검증 결과 파일 비어있음 — FAIL 처리',
  planReviewSessionFailed: '플래닝 검토 세션 비정상 종료 — FAIL 처리',
  implCheckSessionFailed: '태스크 체크 세션 비정상 종료 — FAIL 처리',
  codeFixCheckSessionFailed: '코드 리뷰 보완 체크 세션 비정상 종료 — FAIL 처리',

  // jira-provider.ts
  jiraApiError: (status: number, method: string, path: string, detail: string) => `Jira API 오류: HTTP ${status} ${method} ${path} — ${detail}`,
  jiraConfigMissingFetch: 'JIRA_BASE_URL/EMAIL/API_TOKEN 미설정 — fetchTodoIssues 스킵',
  jiraConfigMissingState: 'Jira 설정 미완료 — 상태 변경 스킵',
  jiraConfigMissingReview: 'Jira 설정 미완료 — 리뷰 업데이트 스킵',
  jiraStateInProgress: (issueId: string) => `Jira -> In Progress (${issueId})`,
  jiraStateDone: (issueId: string) => `Jira -> Done (${issueId})`,
  jiraStateBlocked: (issueId: string) => `Jira -> Blocked (${issueId})`,
  jiraStateInReview: (issueId: string) => `Jira -> In Review (${issueId})`,
  jiraReviewCommentAdded: 'Jira 리뷰 코멘트 추가됨',
  jiraTransitionListFailed: (issueKey: string, err: string) => `Jira transition 목록 조회 실패 (${issueKey}): ${err} — 상태 변경 스킵`,
  jiraTransitionNotFound: (targetStatusId: string, issueKey: string) => `Jira transition 없음: status ID "${targetStatusId}" (${issueKey}) — 상태 변경 스킵`,

  // github-provider.ts
  githubApiError: (status: number, method: string, path: string, detail: string) => `GitHub API 오류: HTTP ${status} ${method} ${path} — ${detail}`,
  githubConfigMissingFetch: 'GITHUB_TOKEN/OWNER/REPO 미설정 — fetchTodoIssues 스킵',
  githubConfigMissingState: 'GITHUB_TOKEN/OWNER/REPO 미설정 — 상태 변경 스킵',
  githubConfigMissingReview: 'GITHUB_TOKEN/OWNER/REPO 미설정 — 리뷰 업데이트 스킵',
  githubStateInProgress: (issueId: string) => `GitHub -> In Progress (#${issueId})`,
  githubStateDone: (issueId: string) => `GitHub -> Done (closed) (#${issueId})`,
  githubStateBlocked: (issueId: string) => `GitHub -> Blocked (#${issueId})`,
  githubStateInReview: (issueId: string) => `GitHub -> In Review (#${issueId})`,
  githubIssueNumberParseFailed: (identifier: string) => `GitHub 이슈 번호 파싱 실패: ${identifier} — 업데이트 스킵`,
  githubReviewCommentAdded: 'GitHub 리뷰 코멘트 추가됨',

  // implementation-runner.ts
  implTaskCheckFeedback: (attempt: number) => `태스크 체크 ${attempt}회 FAIL`,
  implFixTaskLabel: (attempt: number) => `구현 보완 (${attempt}회차 피드백 반영)`,
  implTaskCheckFail: (attempt: number, max: number) => `태스크 체크 FAIL (${attempt}/${max})`,
  implContextLabelFirst: '구현',
  implContextLabelNth: (cycle: number) => `${cycle}회차 보완`,
  implTaskCheckPass: (contextLabel: string) => `태스크 체크 PASS (${contextLabel})`,
  implPendingTasks: (count: number) => `미완료 태스크: ${count}개`,
  implGitStatusFailed: (err: string) => `git status 실패: ${err}`,
  implGitStatusFailedNotify: 'git status 실패 — 수동 확인 필요',
  implCommitSubject: (identifier: string) => `feat: ${identifier} 구현 완료`,
  implCommitDone: '커밋 완료',
  implCommitFailed: (err: string) => `커밋 실패: ${err}`,
  implBlockedUpdateFailed: (err: string) => `Blocked 상태 업데이트 실패: ${err}`,
  implCommitFailedNotify: '커밋 실패',
  implReviewSessionStart: (cycle: number) => `리뷰 세션 시작 (${cycle}회차)`,
  implNoChanges: '변경사항 없음 — 이미 구현됨',
  implReviewFeedback: (cycle: number, verdict: string) => `코드 리뷰 ${cycle}회 ${verdict}`,
  implReviewResultNotify: (cycle: number, verdict: string) => `코드 리뷰 ${cycle}회차: ${verdict}`,
  implReviewFixTaskLabel: (cycle: number) => `코드 리뷰 보완 (${cycle}회차 피드백 반영)`,
  implFixResumeNotify: (cycle: number) => `보완 후 재구현 시작 (${cycle}회차)`,

  // setup.ts (cli.ts에서 호출)
  // setup 내부 출력은 직접 console.log 사용 (대화형 UI와 혼용 시 로케일 적용 어려움)

  // issue-pipeline.ts
  pipelineSyncFailed: (err: string) => `원격 브랜치 동기화 실패: ${err}`,
  pipelineBlockedUpdateFailed: (err: string) => `Blocked 상태 업데이트 실패: ${err}`,
  pipelineSyncFailedNotify: '원격 브랜치 동기화 실패',
  pipelineBranchFailed: (err: string) => `브랜치 생성 실패: ${err}`,
  pipelineBranchFailedNotify: '브랜치 생성 실패',
  pipelineIssueUpdateFailed: (err: string) => `이슈 상태 업데이트 실패 — 계속 진행: ${err}`,
  pipelineIssueUpdateFailedNotify: '이슈 상태 업데이트 실패 — 계속 진행',
  pipelineIssueStart: (title: string) => `이슈 처리 시작: ${title}`,
  pipelineBranchCreated: (branch: string) => `브랜치 생성: ${branch}`,
  pipelinePlanningFailed: (reason: string) => `플래닝 실패: ${reason}`,
  pipelinePlanningMaxFail: (max: number) => `플래닝 검토 ${max}회 FAIL — 이슈 처리 중단`,
  pipelinePushFailed: (err: string) => `Push 실패: ${err}`,
  pipelinePushFailedNotify: 'Push 실패',
  pipelineReviewUpdateFailed: (err: string) => `이슈 업데이트 실패: ${err}`,
  pipelineReviewPassNotify: (modelLabel: string) => `코드 리뷰: PASS ${modelLabel}`,
  pipelineDonePass: '완료 - PASS',
  pipelineDonePassDetail: (branch: string) => `브랜치: ${branch} | PR 생성해주세요`,
  pipelineDonePassDetailWithGuide: (branch: string, guide: string) => `브랜치: ${branch} | PR 생성해주세요\n\n${guide}`,
  pipelineDoneVerdict: (verdict: string, modelLabel: string) => `완료 - 리뷰 ${verdict} ${modelLabel}`,
  pipelineDoneVerdictDetail: (branch: string) => `브랜치: ${branch} | 수동 확인 필요`,
  pipelineDoneVerdictDetailWithGuide: (branch: string, guide: string) => `브랜치: ${branch} | 수동 확인 필요\n\n${guide}`,
  pipelineBaseBranchFailed: (baseBranch: string) => `base 브랜치 복귀 실패 — 수동 확인 필요: git checkout ${baseBranch}`,
  pipelineBaseBranchFailedNotify: 'base 브랜치 복귀 실패 — 수동 확인 필요',

  // task-runner.ts
  taskRunnerPromptMissing: (filename: string) => `${filename} 없음. 패키지 설치 상태를 확인하세요.`,
  taskRunnerPlanMissing: (planFile: string) => `${planFile} 없음. 태스크 큐 생성 필요.`,
  taskRunnerAllDone: '[OK] 모든 태스크 완료. Task Runner 종료.',
  taskRunnerLockPidFailed: (lockFile: string) => `lock 파일 PID 파싱 실패 — stale로 간주, 삭제 후 계속 진행: ${lockFile}`,
  taskRunnerAlreadyRunning: (pid: number, lockFile: string) => `Task Runner 이미 실행 중 (PID: ${pid}). (${lockFile} 존재)`,
  taskRunnerStaleLock: (pid: number, lockFile: string) => `stale lock 파일 감지 (PID: ${pid} 종료됨) — 삭제 후 계속 진행: ${lockFile}`,
  taskRunnerPendingCount: (count: number) => `미완료 태스크: ${count}개`,
  taskRunnerBranchCheckoutFailed: (branch: string, err: string) => `브랜치 체크아웃 실패 (${branch}): ${err}`,
  taskRunnerBranchUsing: (branch: string) => `브랜치 사용: ${branch}`,
  taskRunnerBranchCreated: (branch: string) => `브랜치 생성: ${branch}`,
  taskRunnerLoopStart: (loop: number, remaining: number) => `[LOOP ${loop}] 미완료 태스크 ${remaining}개 — claude 실행 중...`,
  taskRunnerClaudeAbnormal: (exitCode: number | null) => `claude 비정상 종료 (exit: ${exitCode}). 루프 중단.`,
  taskRunnerFixTaskDone: (num: number, total: number, offset: number, fixCycle: number) => `코드 리뷰 보완 태스크 완료 (${num - offset}/${total}) (${fixCycle}회차)`,
  taskRunnerImplTaskDone: (num: number, total: number) => `구현 태스크 ${num}/${total} 완료`,
  taskRunnerNoProgress: '태스크 진행 없음. 루프 중단.',
  taskRunnerLoopDone: '[DONE] 모든 태스크 완료. 루프 종료.',
  taskRunnerResult: (completed: number, remaining: number) => `[RESULT] 완료: ${completed}개 | 남음: ${remaining}개`,
  taskRunnerDoneWithPending: 'Task Runner 종료 (미완료 있음)',
  taskRunnerDoneDetail: (completed: number, remaining: number) => `완료: ${completed}개 | 남음: ${remaining}개`,

  // validate.ts
  validateConfigDirMissing: (dir: string) => `${dir}/ 디렉토리 없음. 먼저 실행하세요: dev-nobiya setup`,
  validateEnvFileMissing: (dir: string) => `${dir}/.env 없음. 먼저 실행하세요: dev-nobiya setup`,
  validateProviderConfigError: (err: string) => `ISSUE_PROVIDER 설정 오류: ${err}`,
  validateEnvMissing: (keys: string, dir: string) => `필수 환경변수 누락: ${keys}\n${dir}/.env 파일을 확인하세요.`,

  // linear-provider.ts
  linearConfigMissingFetch: 'LINEAR_API_KEY 없음 — fetchTodoIssues 스킵',
  linearConfigMissingState: 'LINEAR_API_KEY 없음 — 상태 변경 스킵',
  linearConfigMissingReview: 'LINEAR_API_KEY 없음 — 리뷰 업데이트 스킵',

  // cli.ts
  cliDescription: 'Claude Code 기반 자동화 워크플로우 CLI',
  cliSetupDescription: '프로젝트 초기화 및 이슈 트래커 연동 설정 (대화형)',
  cliRunDescription: '이슈 트래커에서 Todo 이슈 전체 조회 후 순차 처리',

  // issue-pipeline-utils.ts
  implFixTaskIncomplete: (task: string, reason: string) => `[미완] ${task} — ${reason}`,
  implFixTaskReview: (cycle: number, task: string, reason: string) => `[${cycle}회차 리뷰] ${task} — ${reason}`,
  reviewSummaryReason: (reason: string) => `판정 이유: ${reason}`,
  reviewSummaryProblems: (problems: string) => `\n발견된 문제:\n${problems}`,
  reviewSummaryImpl: (summary: string) => `구현 요약:\n${summary}`,

  // backlog-sync.ts
  uncommittedChanges: 'uncommitted 변경사항 있음. 커밋 또는 stash 후 실행.',
  jiraProjectKeyMissing: 'JIRA_PROJECT_KEY 미설정 — 처리할 소스 없음',
  backlogSyncStart: (provider: string, sources: string) => `dev-nobiya run 시작 (provider: ${provider}, 소스: ${sources})`,
  noIssuesToProcess: '처리할 이슈 없음',
  backlogSyncDone: 'dev-nobiya run 완료',
};

export type Messages = typeof ko;
