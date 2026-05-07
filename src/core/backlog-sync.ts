import { loadEnv, getProjectRoot, requireEnv } from '../utils/env.js';
import { git } from '../utils/git.js';
import { log } from '../utils/logger.js';
import { t } from '../locales/index.js';
import { processIssue } from './issue-pipeline.js';
import { createIssueProvider } from '../services/provider-factory.js';
import { validateEnv } from '../utils/validate.js';

/**
 * 설정된 IssueProvider에서 Todo 상태 이슈를 1개씩 조회해 순차적으로 구현 파이프라인을 실행함.
 * 매 루프마다 새로 조회하므로 실행 중 추가/삭제된 이슈가 반영됨.
 * uncommitted 변경사항이 있으면 즉시 에러를 던짐.
 */
export async function runBacklogSync(): Promise<void> {
  const projectRoot = getProjectRoot();
  loadEnv(projectRoot);
  await validateEnv(projectRoot);

  const baseBranch = requireEnv('BASE_BRANCH');
  const status = git(['status', '--porcelain'], projectRoot);
  if (status) throw new Error(t.uncommittedChanges);

  const issueProvider = (process.env['ISSUE_PROVIDER'] ?? 'linear').toLowerCase();

  const provider = createIssueProvider();
  const sources = provider.getSources();
  if (sources.length === 0) return;

  log(t.backlogSyncStart(issueProvider, sources.join(', ')));

  // 소스별로 1개씩 조회 → 처리 → 반복. 모든 소스에서 이슈가 없으면 종료.
  while (true) {
    let found = false;
    for (const source of sources) {
      const issues = await provider.fetchTodoIssues(source, 1);
      if (issues.length === 0) continue;

      found = true;
      const issue = issues[0]!;
      log(`\n--- [${issue.identifier}] ${issue.title} ---`);
      await processIssue(issue, projectRoot, baseBranch);
      // 소스 내 첫 번째 이슈 처리 후 다음 소스로 넘어가지 않고 루프 재시작
      // — 처리 완료 후 같은 소스에 남은 이슈가 있을 수 있으므로
      break;
    }

    if (!found) break;
  }

  log(t.backlogSyncDone);
}
