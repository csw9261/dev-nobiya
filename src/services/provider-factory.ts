import type { IssueProvider } from './issue-provider.js';
import { t } from '../locales/index.js';
import { LinearProvider } from './linear-provider.js';
import { GitHubProvider } from './github-provider.js';
import { JiraProvider } from './jira-provider.js';

/**
 * ISSUE_PROVIDER 환경변수 값에 따라 IssueProvider 구현체를 반환함.
 * 기본값은 'linear'.
 * @throws ISSUE_PROVIDER 값이 지원되지 않는 경우
 */
export function createIssueProvider(): IssueProvider {
  const provider = (process.env['ISSUE_PROVIDER'] ?? 'linear').toLowerCase();

  switch (provider) {
    case 'linear':
      return new LinearProvider();
    case 'github':
      return new GitHubProvider();
    case 'jira':
      return new JiraProvider();
    default:
      throw new Error(t.unsupportedIssueProvider(provider));
  }
}
