import type { Issue, Verdict } from '../types/index.js';
import type { IssueProvider } from './issue-provider.js';
import { optionalEnv } from '../utils/env.js';
import { info, warn } from '../utils/logger.js';
import { t } from '../locales/index.js';

const JIRA_API_BASE = '/rest/api/3';

/**
 * Jira REST API v3에 요청을 보내고 응답을 반환함.
 * @param baseUrl Jira 인스턴스 URL (예: https://your-domain.atlassian.net)
 * @param email Jira 계정 이메일
 * @param token Jira API 토큰
 * @param path API 경로 (예: /issue/PROJ-1/transitions)
 * @param method HTTP 메서드
 * @param body 요청 바디 (JSON 직렬화됨)
 */
async function jiraRequest(
  baseUrl: string,
  email: string,
  token: string,
  path: string,
  method = 'GET',
  body?: unknown
): Promise<unknown> {
  const credentials = Buffer.from(`${email}:${token}`).toString('base64');
  const headers: Record<string, string> = {
    'Authorization': `Basic ${credentials}`,
    'Accept': 'application/json',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${JIRA_API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(t.jiraApiError(res.status, method, path, text));
  }

  if (res.status === 204) return null;
  return res.json();
}

/**
 * Atlassian Document Format(ADF) 객체에서 plain text를 추출함.
 * Jira v3 API는 description/comment body를 ADF 형식으로 반환함.
 */
function extractTextFromAdf(adf: unknown): string {
  if (!adf || typeof adf !== 'object') return '';

  const node = adf as { type?: string; text?: string; content?: unknown[] };

  if (node.type === 'text') return node.text ?? '';
  // hardBreak은 Shift+Enter로 생성되는 줄바꿈 노드
  if (node.type === 'hardBreak') return '\n';

  if (node.content && Array.isArray(node.content)) {
    const parts = node.content.map(extractTextFromAdf);
    const blockTypes = new Set(['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'codeBlock', 'rule']);
    // 블록 노드는 각 블록 간 구분이 필요하므로 줄바꿈 추가 — 인라인 노드(mention, emoji 등)는 줄바꿈 없이 이어붙임
    if (node.type && blockTypes.has(node.type)) {
      return parts.join('') + '\n';
    }
    return parts.join('');
  }

  return '';
}

/**
 * plain text를 Atlassian Document Format(ADF) 문서 객체로 변환함.
 * 빈 줄 기준으로 단락을 분리함.
 */
function textToAdf(text: string): object {
  const lines = text.split('\n');
  const paragraphs: object[] = [];
  let buffer: string[] = [];

  for (const line of lines) {
    if (line.trim() === '') {
      if (buffer.length > 0) {
        paragraphs.push({
          type: 'paragraph',
          content: [{ type: 'text', text: buffer.join('\n') }],
        });
        buffer = [];
      }
    } else {
      buffer.push(line);
    }
  }

  // 마지막 줄이 빈 줄로 끝나지 않은 경우 남은 버퍼를 단락으로 추가
  if (buffer.length > 0) {
    paragraphs.push({
      type: 'paragraph',
      content: [{ type: 'text', text: buffer.join('\n') }],
    });
  }

  // 입력이 공백만으로 이루어진 경우 ADF 최소 구조 유지를 위해 빈 단락 추가
  if (paragraphs.length === 0) {
    paragraphs.push({ type: 'paragraph', content: [{ type: 'text', text: text }] });
  }

  return { type: 'doc', version: 1, content: paragraphs };
}

/**
 * Jira Cloud 기반 IssueProvider 구현체.
 * Todo 이슈 = JIRA_STATUS_TODO에 설정된 상태 ID의 이슈.
 * 상태 전환은 Jira transition API를 통해 대상 상태 ID로 매칭함.
 * JIRA_BASE_URL / JIRA_EMAIL / JIRA_API_TOKEN 미설정 시 모든 메서드가 no-op으로 동작함.
 */
export class JiraProvider implements IssueProvider {
  private readonly baseUrl: string;
  private readonly email: string;
  private readonly token: string;
  private readonly statusTodo: string;
  private readonly statusInProgress: string;
  private readonly statusInReview: string;
  private readonly statusBlocked: string;
  private readonly statusDone: string;

  constructor() {
    this.baseUrl = optionalEnv('JIRA_BASE_URL').replace(/\/$/, '');
    this.email = optionalEnv('JIRA_EMAIL');
    this.token = optionalEnv('JIRA_API_TOKEN');
    this.statusTodo = optionalEnv('JIRA_STATUS_TODO');
    this.statusInProgress = optionalEnv('JIRA_STATUS_IN_PROGRESS');
    this.statusInReview = optionalEnv('JIRA_STATUS_IN_REVIEW');
    this.statusBlocked = optionalEnv('JIRA_STATUS_BLOCKED');
    this.statusDone = optionalEnv('JIRA_STATUS_DONE');
  }

  getRequiredEnvKeys(): string[] {
    return [
      'JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN', 'JIRA_PROJECT_KEY',
      'JIRA_STATUS_TODO', 'JIRA_STATUS_IN_PROGRESS', 'JIRA_STATUS_IN_REVIEW',
      'JIRA_STATUS_BLOCKED', 'JIRA_STATUS_DONE',
    ];
  }

  private hasConfig(): boolean {
    return !!(this.baseUrl && this.email && this.token);
  }

  /**
   * JIRA_PROJECT_KEY를 읽어 단일 소스로 반환함.
   * 키가 비어있으면 warn 후 빈 배열을 반환함.
   */
  getSources(): string[] {
    const projectKey = optionalEnv('JIRA_PROJECT_KEY', '').trim();
    if (!projectKey) {
      warn(t.jiraProjectKeyMissing);
      return [];
    }
    return [projectKey];
  }

  /**
   * 지정한 프로젝트에서 Todo 상태 이슈 목록을 가져옴.
   * @param projectKey Jira 프로젝트 키 (예: "KAN", "PROJ")
   * @param limit 최대 조회 수 (기본값: 50)
   */
  async fetchTodoIssues(projectKey: string, limit = 50): Promise<Issue[]> {
    if (!this.hasConfig()) {
      info(t.jiraConfigMissingFetch);
      return [];
    }

    // status ID는 따옴표 없이 숫자로 조회 (이름 기반 조회 시 로컬라이즈 문제 발생)
    const jql = encodeURIComponent(`project = "${projectKey}" AND status = ${this.statusTodo} ORDER BY created ASC`);
    const raw = await jiraRequest(
      this.baseUrl, this.email, this.token,
      `/search/jql?jql=${jql}&fields=summary,description,key,id&maxResults=${limit}`
    ) as { issues?: Array<{ id: string; key: string; fields: { summary: string; description: unknown } }> };

    const issueList = Array.isArray(raw?.issues) ? raw.issues : [];
    return issueList.map(issue => ({
      id: issue.key,
      identifier: issue.key,
      title: issue.fields.summary,
      description: extractTextFromAdf(issue.fields.description).trim() || undefined,
    }));
  }

  /** 이슈 상태를 In Progress로 전환함. */
  async markInProgress(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.jiraConfigMissingState); return; }
    const success = await this.transitionIssue(issueId, this.statusInProgress);
    // transitionIssue 실패 시 로그를 찍지 않음 — 성공한 경우에만 상태 변경 로그 기록
    if (success) info(t.jiraStateInProgress(issueId));
  }

  /** 이슈 상태를 Done으로 전환함. */
  async markDone(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.jiraConfigMissingState); return; }
    const success = await this.transitionIssue(issueId, this.statusDone);
    if (success) info(t.jiraStateDone(issueId));
  }

  /** 이슈 상태를 Blocked로 전환함. */
  async markBlocked(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.jiraConfigMissingState); return; }
    const success = await this.transitionIssue(issueId, this.statusBlocked);
    if (success) info(t.jiraStateBlocked(issueId));
  }

  /** 이슈 상태를 In Review로 전환함. */
  async markInReview(issueId: string): Promise<void> {
    if (!this.hasConfig()) { info(t.jiraConfigMissingState); return; }
    const success = await this.transitionIssue(issueId, this.statusInReview);
    if (success) info(t.jiraStateInReview(issueId));
  }

  /**
   * 코드 리뷰 완료 후 Jira 이슈에 코멘트를 달고 판정 결과에 따라 상태를 전환함.
   * PASS → Done, WARN → In Review, FAIL → Blocked
   */
  async updateAfterReview(
    verdict: Verdict,
    identifier: string,
    commitSha: string,
    reviewText: string,
    reviewModel: string
  ): Promise<void> {
    if (!this.hasConfig()) { info(t.jiraConfigMissingReview); return; }

    const commentText = `Code Review: ${verdict} (${reviewModel})\n\nCommit: ${commitSha}\nModel: ${reviewModel}\n\n---\n\n${reviewText}`;
    await jiraRequest(
      this.baseUrl, this.email, this.token,
      `/issue/${identifier}/comment`,
      'POST',
      { body: textToAdf(commentText) }
    );
    info(t.jiraReviewCommentAdded);

    // 판정 결과에 따라 이슈 상태 전환: PASS → 완료, WARN → 재검토 필요, FAIL → 차단
    if (verdict === 'PASS') {
      await this.markDone(identifier);
    } else if (verdict === 'WARN') {
      await this.markInReview(identifier);
    } else {
      await this.markBlocked(identifier);
    }
  }

  /**
   * 이슈에서 사용 가능한 transition 목록을 조회해 대상 상태 ID와 매칭 후 전환함.
   * transition.to.id 기준으로 매칭 (to.name은 계정 언어로 로컬라이즈되므로 사용 안 함).
   * @returns 전환 성공 시 true, 실패(목록 조회 실패 또는 매칭 실패) 시 false
   */
  private async transitionIssue(issueKey: string, targetStatusId: string): Promise<boolean> {
    let data: { transitions: Array<{ id: string; to: { id: string; name: string } }> };
    try {
      data = await jiraRequest(
        this.baseUrl, this.email, this.token,
        `/issue/${issueKey}/transitions`
      ) as typeof data;
    } catch (err) {
      warn(t.jiraTransitionListFailed(issueKey, String(err)));
      return false;
    }

    const transitions = Array.isArray(data?.transitions) ? data.transitions : [];
    // to.name은 계정 언어로 로컬라이즈되므로 to.id(상태 ID)로 매칭
    const transition = transitions.find(tr => tr.to.id === targetStatusId);

    if (!transition) {
      warn(t.jiraTransitionNotFound(targetStatusId, issueKey));
      return false;
    }

    await jiraRequest(
      this.baseUrl, this.email, this.token,
      `/issue/${issueKey}/transitions`,
      'POST',
      { transition: { id: transition.id } }
    );
    return true;
  }
}
