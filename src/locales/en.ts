import type { Messages } from './ko.js';

/**
 * English message definitions.
 * Must match all keys defined in ko.ts.
 */
export const en = {
  // env.ts
  envVarRequired: (key: string) => `${key} environment variable is required`,

  // provider-factory.ts
  unsupportedIssueProvider: (provider: string) => `Unsupported ISSUE_PROVIDER: ${provider} (supported: linear, github, jira)`,

  // notify.ts
  notifyChannelNotImplemented: (channel: string) => `${channel} notifications not implemented — coming soon`,
  unknownNotifyChannel: (channel: string) => `Unknown NOTIFY_CHANNEL: ${channel}`,

  // code-reviewer.ts
  promptFileMissing: (filename: string) => `${filename} not found. Please check your package installation.`,
  reviewSessionFailed: (exitCode: number | null) => `Review session exited abnormally (exit: ${exitCode})`,
  reviewResultEmpty: (resultFile: string) => `Review result file is empty — treating as FAIL: ${resultFile}`,
  reviewDone: (verdict: string) => `Review complete: ${verdict}`,

  // linear-provider.ts
  linearApiError: (status: number) => `Linear API error: HTTP ${status}`,
  linearStateUuidMissing: (stateName: string) => `${stateName} UUID not set — skipping state update`,
  linearStateUpdated: (stateName: string) => `Linear -> ${stateName}`,
  linearIssueNotFound: (ticketId: string) => `Linear issue not found: ${ticketId} — skipping update`,
  linearReviewCommentAdded: 'Linear review comment added',

  // discord-notify.ts
  discordNotifyFailed: (status: number) => `Discord notification failed (HTTP ${status})`,
  discordNotifyError: (err: string) => `Discord notification error: ${err}`,

  // planning-runner.ts
  planningFeedbackFail: (cycle: number) => `Planning review ${cycle} FAIL`,
  planningPromptFileMissing: (promptFile: string) => `Planning prompt file not found: ${promptFile}`,
  planningSessionFailed: 'Planning session exited abnormally',
  planningNoTasks: 'Planning produced no tasks',
  planningDone: (count: number) => `Planning complete: ${count} task(s)`,
  planningReviewPass: 'Planning review: PASS',
  planningReviewFail: (cycle: number, max: number) => `Planning review: FAIL (${cycle}/${max})`,

  // claude-session-runner.ts
  verifyPromptFileMissing: (promptFile: string) => `Prompt file not found — treating as FAIL: ${promptFile}`,
  verifyResultEmpty: (resultFile: string) => `Verify result file is empty — treating as FAIL: ${resultFile}`,
  verifyResultEmptyNotify: 'Verify result file is empty — treating as FAIL',
  planReviewSessionFailed: 'Plan review session exited abnormally — treating as FAIL',
  implCheckSessionFailed: 'Task check session exited abnormally — treating as FAIL',
  codeFixCheckSessionFailed: 'Code fix check session exited abnormally — treating as FAIL',

  // jira-provider.ts
  jiraApiError: (status: number, method: string, path: string, detail: string) => `Jira API error: HTTP ${status} ${method} ${path} — ${detail}`,
  jiraConfigMissingFetch: 'JIRA_BASE_URL/EMAIL/API_TOKEN not set — skipping fetchTodoIssues',
  jiraConfigMissingState: 'Jira config incomplete — skipping state update',
  jiraConfigMissingReview: 'Jira config incomplete — skipping review update',
  jiraStateInProgress: (issueId: string) => `Jira -> In Progress (${issueId})`,
  jiraStateDone: (issueId: string) => `Jira -> Done (${issueId})`,
  jiraStateBlocked: (issueId: string) => `Jira -> Blocked (${issueId})`,
  jiraStateInReview: (issueId: string) => `Jira -> In Review (${issueId})`,
  jiraReviewCommentAdded: 'Jira review comment added',
  jiraTransitionListFailed: (issueKey: string, err: string) => `Jira transition list fetch failed (${issueKey}): ${err} — skipping state update`,
  jiraTransitionNotFound: (targetStatusId: string, issueKey: string) => `Jira transition not found: status ID "${targetStatusId}" (${issueKey}) — skipping state update`,

  // github-provider.ts
  githubApiError: (status: number, method: string, path: string, detail: string) => `GitHub API error: HTTP ${status} ${method} ${path} — ${detail}`,
  githubConfigMissingFetch: 'GITHUB_TOKEN/OWNER/REPO not set — skipping fetchTodoIssues',
  githubConfigMissingState: 'GITHUB_TOKEN/OWNER/REPO not set — skipping state update',
  githubConfigMissingReview: 'GITHUB_TOKEN/OWNER/REPO not set — skipping review update',
  githubStateInProgress: (issueId: string) => `GitHub -> In Progress (#${issueId})`,
  githubStateDone: (issueId: string) => `GitHub -> Done (closed) (#${issueId})`,
  githubStateBlocked: (issueId: string) => `GitHub -> Blocked (#${issueId})`,
  githubStateInReview: (issueId: string) => `GitHub -> In Review (#${issueId})`,
  githubIssueNumberParseFailed: (identifier: string) => `GitHub issue number parse failed: ${identifier} — skipping update`,
  githubReviewCommentAdded: 'GitHub review comment added',

  // implementation-runner.ts
  implTaskCheckFeedback: (attempt: number) => `Task check ${attempt} FAIL`,
  implFixTaskLabel: (attempt: number) => `Fix implementation (feedback from attempt ${attempt})`,
  implTaskCheckFail: (attempt: number, max: number) => `Task check FAIL (${attempt}/${max})`,
  implContextLabelFirst: 'implementation',
  implContextLabelNth: (cycle: number) => `fix cycle ${cycle}`,
  implTaskCheckPass: (contextLabel: string) => `Task check PASS (${contextLabel})`,
  implPendingTasks: (count: number) => `Pending tasks: ${count}`,
  implGitStatusFailed: (err: string) => `git status failed: ${err}`,
  implGitStatusFailedNotify: 'git status failed — manual check required',
  implCommitSubject: (identifier: string) => `feat: ${identifier} implementation complete`,
  implCommitDone: 'Commit complete',
  implCommitFailed: (err: string) => `Commit failed: ${err}`,
  implBlockedUpdateFailed: (err: string) => `Failed to update Blocked state: ${err}`,
  implCommitFailedNotify: 'Commit failed',
  implReviewSessionStart: (cycle: number) => `Review session start (cycle ${cycle})`,
  implNoChanges: 'No changes — already implemented',
  implReviewFeedback: (cycle: number, verdict: string) => `Code review ${cycle} ${verdict}`,
  implReviewResultNotify: (cycle: number, verdict: string) => `Code review cycle ${cycle}: ${verdict}`,
  implReviewFixTaskLabel: (cycle: number) => `Fix from code review (feedback from cycle ${cycle})`,
  implFixResumeNotify: (cycle: number) => `Resuming implementation after fix (cycle ${cycle})`,

  // setup.ts (called from cli.ts)
  // setup output uses console.log directly (locale not applied in interactive UI context)

  // issue-pipeline.ts
  pipelineSyncFailed: (err: string) => `Remote branch sync failed: ${err}`,
  pipelineBlockedUpdateFailed: (err: string) => `Failed to update Blocked state: ${err}`,
  pipelineSyncFailedNotify: 'Remote branch sync failed',
  pipelineBranchFailed: (err: string) => `Branch creation failed: ${err}`,
  pipelineBranchFailedNotify: 'Branch creation failed',
  pipelineIssueUpdateFailed: (err: string) => `Issue state update failed — continuing: ${err}`,
  pipelineIssueUpdateFailedNotify: 'Issue state update failed — continuing',
  pipelineIssueStart: (title: string) => `Processing issue: ${title}`,
  pipelineBranchCreated: (branch: string) => `Branch created: ${branch}`,
  pipelinePlanningFailed: (reason: string) => `Planning failed: ${reason}`,
  pipelinePlanningMaxFail: (max: number) => `Planning review FAIL after ${max} cycles — aborting issue`,
  pipelinePushFailed: (err: string) => `Push failed: ${err}`,
  pipelinePushFailedNotify: 'Push failed',
  pipelineReviewUpdateFailed: (err: string) => `Issue update failed: ${err}`,
  pipelineReviewPassNotify: (modelLabel: string) => `Code review: PASS ${modelLabel}`,
  pipelineDonePass: 'Done - PASS',
  pipelineDonePassDetail: (branch: string) => `Branch: ${branch} | Please create a PR`,
  pipelineDonePassDetailWithGuide: (branch: string, guide: string) => `Branch: ${branch} | Please create a PR\n\n${guide}`,
  pipelineDoneVerdict: (verdict: string, modelLabel: string) => `Done - review ${verdict} ${modelLabel}`,
  pipelineDoneVerdictDetail: (branch: string) => `Branch: ${branch} | Manual review required`,
  pipelineDoneVerdictDetailWithGuide: (branch: string, guide: string) => `Branch: ${branch} | Manual review required\n\n${guide}`,
  pipelineBaseBranchFailed: (baseBranch: string) => `Base branch checkout failed — manual check required: git checkout ${baseBranch}`,
  pipelineBaseBranchFailedNotify: 'Base branch checkout failed — manual check required',

  // task-runner.ts
  taskRunnerPromptMissing: (filename: string) => `${filename} not found. Please check your package installation.`,
  taskRunnerPlanMissing: (planFile: string) => `${planFile} not found. Task queue creation required.`,
  taskRunnerAllDone: '[OK] All tasks complete. Task Runner exiting.',
  taskRunnerLockPidFailed: (lockFile: string) => `Lock file PID parse failed — treating as stale, deleting and continuing: ${lockFile}`,
  taskRunnerAlreadyRunning: (pid: number, lockFile: string) => `Task Runner already running (PID: ${pid}). (${lockFile} exists)`,
  taskRunnerStaleLock: (pid: number, lockFile: string) => `Stale lock file detected (PID: ${pid} not running) — deleting and continuing: ${lockFile}`,
  taskRunnerPendingCount: (count: number) => `Pending tasks: ${count}`,
  taskRunnerBranchCheckoutFailed: (branch: string, err: string) => `Branch checkout failed (${branch}): ${err}`,
  taskRunnerBranchUsing: (branch: string) => `Using branch: ${branch}`,
  taskRunnerBranchCreated: (branch: string) => `Branch created: ${branch}`,
  taskRunnerLoopStart: (loop: number, remaining: number) => `[LOOP ${loop}] ${remaining} pending task(s) — running claude...`,
  taskRunnerClaudeAbnormal: (exitCode: number | null) => `claude exited abnormally (exit: ${exitCode}). Stopping loop.`,
  taskRunnerFixTaskDone: (num: number, total: number, offset: number, fixCycle: number) => `Fix task complete (${num - offset}/${total}) (cycle ${fixCycle})`,
  taskRunnerImplTaskDone: (num: number, total: number) => `Implementation task ${num}/${total} complete`,
  taskRunnerNoProgress: 'No task progress. Stopping loop.',
  taskRunnerLoopDone: '[DONE] All tasks complete. Loop exiting.',
  taskRunnerResult: (completed: number, remaining: number) => `[RESULT] Completed: ${completed} | Remaining: ${remaining}`,
  taskRunnerDoneWithPending: 'Task Runner exited (pending tasks remain)',
  taskRunnerDoneDetail: (completed: number, remaining: number) => `Completed: ${completed} | Remaining: ${remaining}`,

  // validate.ts
  validateConfigDirMissing: (dir: string) => `${dir}/ directory not found. Run first: dev-nobiya setup`,
  validateEnvFileMissing: (dir: string) => `${dir}/.env not found. Run first: dev-nobiya setup`,
  validateProviderConfigError: (err: string) => `ISSUE_PROVIDER config error: ${err}`,
  validateEnvMissing: (keys: string, dir: string) => `Missing required env vars: ${keys}\nCheck ${dir}/.env file.`,

  // linear-provider.ts
  linearConfigMissingFetch: 'LINEAR_API_KEY not set — skipping fetchTodoIssues',
  linearConfigMissingState: 'LINEAR_API_KEY not set — skipping state update',
  linearConfigMissingReview: 'LINEAR_API_KEY not set — skipping review update',

  // cli.ts
  cliDescription: 'Claude Code-based automated workflow CLI',
  cliSetupDescription: 'Initialize project and configure issue tracker integration (interactive)',
  cliRunDescription: 'Fetch all Todo issues from issue tracker and process sequentially',

  // issue-pipeline-utils.ts
  implFixTaskIncomplete: (task: string, reason: string) => `[incomplete] ${task} — ${reason}`,
  implFixTaskReview: (cycle: number, task: string, reason: string) => `[review cycle ${cycle}] ${task} — ${reason}`,
  reviewSummaryReason: (reason: string) => `Verdict reason: ${reason}`,
  reviewSummaryProblems: (problems: string) => `\nProblems found:\n${problems}`,
  reviewSummaryImpl: (summary: string) => `Implementation summary:\n${summary}`,

  // backlog-sync.ts
  uncommittedChanges: 'Uncommitted changes detected. Please commit or stash before running.',
  jiraProjectKeyMissing: 'JIRA_PROJECT_KEY not set — no sources to process',
  backlogSyncStart: (provider: string, sources: string) => `dev-nobiya run started (provider: ${provider}, sources: ${sources})`,
  noIssuesToProcess: 'No issues to process',
  backlogSyncDone: 'dev-nobiya run complete',
} as const satisfies Messages;
