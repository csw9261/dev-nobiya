import type { Issue, Verdict } from '../types/index.js';
import type { IssueProvider } from './issue-provider.js';
import { optionalEnv } from '../utils/env.js';
import { info, warn } from '../utils/logger.js';
import { t } from '../locales/index.js';

const GITHUB_API_URL = 'https://api.github.com';

/**
 * GitHub REST API에 요청을 보내고 응답을 반환함.
 * @param token GitHub PAT
 * @param path API 경로 (예: /repos/owner/repo/issues)
 * @param method HTTP 메서드
 * @param body 요청 바디 (JSON 직렬화됨)
 */
async function githubRequest(token: string, path: string, method = 'GET', body?: unknown): Promise<unknown> {
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (body) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${GITHUB_API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(t.githubApiError(res.status, method, path, text));
  }

  // 204 No Content
  if (res.status === 204) return null;
  return res.json();
}

/**
 * GitHub Issues 기반 IssueProvider 구현체.
 * Todo 이슈 = "todo" 라벨이 붙은 오픈 이슈.
 * 상태 전환은 라벨로 표현함 (in-progress, in-review, blocked).
 * Done = 이슈 close.
 * GITHUB_TOKEN / GITHUB_OWNER / GITHUB_REPO 미설정 시 모든 메서드가 no-op으로 동작함.
 */
export class GitHubProvider implements IssueProvider {
  private readonly token: string;
  private readonly owner: string;
  private readonly repo: string;

  constructor() {
    this.token = optionalEnv('GITHUB_TOKEN');
    this.owner = optionalEnv('GITHUB_OWNER');
    this.repo = optionalEnv('GITHUB_REPO');
  }

  getRequiredEnvKeys(): string[] {
    return ['GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO'];
  }

  /** GITHUB_OWNER/GITHUB_REPO 조합을 단일 소스로 반환함. */
  getSources(): string[] {
    return [`${this.owner}/${this.repo}`];
  }

  private hasConfig(): boolean {
    return !!(this.token && this.owner && this.repo);
  }

  /**
   * "todo" 라벨이 붙은 오픈 이슈 목록을 가져옴.
   * @param _source 사용 안 함 — GITHUB_OWNER/GITHUB_REPO 환경변수로 대체
   * @param limit 최대 조회 수 (기본값: 50)
   */
  async fetchTodoIssues(_source: string, limit = 50): Promise<Issue[]> {
    if (!this.hasConfig()) {
      info(t.githubConfigMissingFetch);
      return [];
    }

    const raw = await githubRequest(
      this.token,
      `/repos/${this.owner}/${this.repo}/issues?state=open&labels=todo&per_page=${limit}`
    );
    const issueList = Array.isArray(raw) ? raw as Array<{ number: number; title: string; body: string | null }> : [];

    return issueList.map(issue => ({
      id: String(issue.number),
      identifier: `#${issue.number}`,
      title: issue.title,
      description: issue.body ?? undefined,
    }));
  }

  /** 이슈에 "in-progress" 라벨을 추가하고 "todo" 라벨을 제거함. */
  async markInProgress(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.githubConfigMissingState); return; }
    await this.addLabel(issueId, 'in-progress');
    await this.removeLabelIfPresent(issueId, 'todo');
    info(t.githubStateInProgress(issueId));
  }

  /** 이슈를 close함 (completed). */
  async markDone(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.githubConfigMissingState); return; }
    await githubRequest(
      this.token,
      `/repos/${this.owner}/${this.repo}/issues/${issueId}`,
      'PATCH',
      { state: 'closed', state_reason: 'completed' }
    );
    info(t.githubStateDone(issueId));
  }

  /** 이슈에 "blocked" 라벨을 추가함. */
  async markBlocked(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.githubConfigMissingState); return; }
    await this.addLabel(issueId, 'blocked');
    info(t.githubStateBlocked(issueId));
  }

  /** 이슈에 "in-review" 라벨을 추가하고 "in-progress" 라벨을 제거함. */
  async markInReview(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.githubConfigMissingState); return; }
    await this.addLabel(issueId, 'in-review');
    await this.removeLabelIfPresent(issueId, 'in-progress');
    info(t.githubStateInReview(issueId));
  }

  /**
   * 코드 리뷰 완료 후 이슈에 코멘트를 달고 판정 결과에 따라 상태를 변경함.
   * PASS → close, WARN → in-review, FAIL → blocked
   */
  async updateAfterReview(
    verdict: Verdict,
    identifier: string,
    commitSha: string,
    reviewText: string,
    reviewModel: string
  ): Promise<void> {
    if (!this.hasConfig()) { info(t.githubConfigMissingReview); return; }

    // identifier: "#42" 형식에서 번호 추출
    const issueNumber = identifier.replace(/^#/, '');
    if (!issueNumber || isNaN(Number(issueNumber))) {
      warn(t.githubIssueNumberParseFailed(identifier));
      return;
    }

    const body = `**Code Review: ${verdict}** (${reviewModel})\n\nCommit: \`${commitSha}\`\nModel: ${reviewModel}\n\n---\n\n${reviewText}`;
    await githubRequest(
      this.token,
      `/repos/${this.owner}/${this.repo}/issues/${issueNumber}/comments`,
      'POST',
      { body }
    );
    info(t.githubReviewCommentAdded);

    if (verdict === 'PASS') {
      await this.markDone(issueNumber);
    } else if (verdict === 'WARN') {
      await this.markInReview(issueNumber);
    } else {
      await this.markBlocked(issueNumber);
    }
  }

  /** 이슈에 라벨을 추가함. */
  private async addLabel(issueNumber: string, label: string): Promise<void> {
    await githubRequest(
      this.token,
      `/repos/${this.owner}/${this.repo}/issues/${issueNumber}/labels`,
      'POST',
      { labels: [label] }
    );
  }

  /**
   * 이슈에서 라벨을 제거함.
   * 라벨이 없는 경우(404)는 정상 케이스로 무시함.
   */
  private async removeLabelIfPresent(issueNumber: string, label: string): Promise<void> {
    const res = await fetch(
      `${GITHUB_API_URL}/repos/${this.owner}/${this.repo}/issues/${issueNumber}/labels/${encodeURIComponent(label)}`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${this.token}`,
          'Accept': 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      }
    );
    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => '');
      throw new Error(t.githubApiError(res.status, 'DELETE', `labels/${label}`, text));
    }
  }
}
