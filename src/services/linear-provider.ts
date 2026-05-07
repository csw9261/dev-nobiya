import type { Issue, Verdict } from '../types/index.js';
import type { IssueProvider } from './issue-provider.js';
import { requireEnv, optionalEnv } from '../utils/env.js';
import { info, warn } from '../utils/logger.js';
import { t } from '../locales/index.js';

const LINEAR_API_URL = 'https://api.linear.app/graphql';

/**
 * Linear GraphQL API에 요청을 보내고 응답을 반환함.
 * @param query GraphQL 쿼리 또는 뮤테이션 문자열
 * @param variables 쿼리에 전달할 변수 객체
 */
async function graphql(query: string, variables?: Record<string, unknown>): Promise<unknown> {
  const apiKey = requireEnv('LINEAR_API_KEY');

  const body: Record<string, unknown> = { query };
  if (variables) body['variables'] = variables;

  const res = await fetch(LINEAR_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(t.linearApiError(res.status));
  }

  return res.json();
}

/**
 * Linear 이슈의 상태를 변경함. stateId가 없으면 스킵함.
 * @param issueId Linear 이슈 UUID
 * @param stateId 변경할 상태 UUID
 * @param stateName 로그 출력용 상태 이름
 */
async function updateIssueState(issueId: string, stateId: string, stateName: string): Promise<void> {
  if (!stateId) {
    info(t.linearStateUuidMissing(stateName));
    return;
  }

  await graphql(
    'mutation($id: String!, $stateId: String!) { issueUpdate(id: $id, input: { stateId: $stateId }) { success } }',
    { id: issueId, stateId }
  );

  info(t.linearStateUpdated(stateName));
}

/**
 * 이슈 식별자(예: "TEAM-123")로 Linear 이슈 UUID를 조회함.
 * 찾지 못하면 null을 반환함.
 * @param identifier 팀키-번호 형태의 이슈 식별자
 */
async function findIssueByIdentifier(identifier: string): Promise<string | null> {
  const parts = identifier.split('-');
  if (parts.length !== 2) return null;

  const teamKey = parts[0]!;
  const issueNum = parseInt(parts[1]!, 10);
  // NaN이면 유효한 이슈 번호가 아니므로 즉시 반환
  if (isNaN(issueNum)) return null;

  const data = await graphql(
    `query($teamKey: String!, $issueNum: Float!) {
       issues(filter: {
         number: { eq: $issueNum },
         team: { key: { eq: $teamKey } }
       }) {
         nodes { id identifier }
       }
     }`,
    { teamKey, issueNum }
  ) as { data?: { issues?: { nodes?: Array<{ id: string; identifier: string }> } } };

  return data?.data?.issues?.nodes?.[0]?.id ?? null;
}

/**
 * Linear 이슈에 코드 리뷰 결과를 코멘트로 추가함.
 * @param issueId Linear 이슈 UUID
 * @param verdict 리뷰 판정 결과 (PASS / WARN / FAIL)
 * @param commitSha 리뷰 대상 커밋 SHA
 * @param reviewText 리뷰 본문 텍스트
 * @param reviewModel 리뷰에 사용된 모델명
 */
async function addReviewComment(
  issueId: string,
  verdict: Verdict,
  commitSha: string,
  reviewText: string,
  reviewModel: string
): Promise<void> {
  const body = `**Code Review: ${verdict}** (${reviewModel})

Commit: \`${commitSha}\`
Model: ${reviewModel}

---

${reviewText}`;

  await graphql(
    'mutation($issueId: String!, $body: String!) { commentCreate(input: { issueId: $issueId, body: $body }) { success } }',
    { issueId, body }
  );

  info(t.linearReviewCommentAdded);
}

/**
 * Linear 기반 IssueProvider 구현체.
 * 상태 전환은 LINEAR_STATE_* 환경변수의 UUID를 사용함.
 * LINEAR_API_KEY 미설정 시 모든 메서드가 no-op으로 동작함.
 */
export class LinearProvider implements IssueProvider {
  /** LINEAR_API_KEY 환경변수가 설정되어 있는지 확인함. */
  private hasApiKey(): boolean {
    return !!process.env['LINEAR_API_KEY'];
  }

  /** Linear provider 동작에 필요한 환경변수 키 목록을 반환함. */
  getRequiredEnvKeys(): string[] {
    return [
      'LINEAR_API_KEY',
      'LINEAR_TEAM_PREFIXES',
      'LINEAR_STATE_IN_PROGRESS',
      'LINEAR_STATE_IN_REVIEW',
      'LINEAR_STATE_DONE',
      'LINEAR_STATE_BLOCKED',
    ];
  }

  /** LINEAR_TEAM_PREFIXES를 쉼표로 분리해 팀 키 목록을 반환함. */
  getSources(): string[] {
    return optionalEnv('LINEAR_TEAM_PREFIXES', 'TEAM').split(',').map(teamKey => teamKey.trim());
  }

  /**
   * 지정된 팀의 Todo 상태 이슈 목록을 Linear에서 가져옴.
   * @param teamKey Linear 팀 키 (예: "TEAM")
   * @param limit 최대 조회 수 (기본값: 50)
   */
  async fetchTodoIssues(teamKey: string, limit = 50): Promise<Issue[]> {
    if (!this.hasApiKey()) { info(t.linearConfigMissingFetch); return []; }

    const data = await graphql(
      `query($teamKey: String!, $limit: Int!) {
         issues(first: $limit, filter: {
           team: { key: { eq: $teamKey } },
           state: { name: { eq: "Todo" } }
         }) {
           nodes { id identifier title description }
         }
       }`,
      { teamKey, limit }
    ) as { data?: { issues?: { nodes?: Issue[] } } };

    return data?.data?.issues?.nodes ?? [];
  }

  /** 이슈 상태를 In Progress로 전환함. */
  async markInProgress(issueId: string): Promise<void> {
    if (!this.hasApiKey()) { info(t.linearConfigMissingState); return; }
    const stateId = optionalEnv('LINEAR_STATE_IN_PROGRESS');
    await updateIssueState(issueId, stateId, 'In Progress');
  }

  /** 이슈 상태를 Done으로 전환함. */
  async markDone(issueId: string): Promise<void> {
    if (!this.hasApiKey()) { info(t.linearConfigMissingState); return; }
    const stateId = optionalEnv('LINEAR_STATE_DONE');
    await updateIssueState(issueId, stateId, 'Done');
  }

  /** 이슈 상태를 Blocked로 전환함. */
  async markBlocked(issueId: string): Promise<void> {
    if (!this.hasApiKey()) { info(t.linearConfigMissingState); return; }
    const stateId = optionalEnv('LINEAR_STATE_BLOCKED');
    await updateIssueState(issueId, stateId, 'Blocked');
  }

  /** 이슈 상태를 In Review로 전환함. */
  async markInReview(issueId: string): Promise<void> {
    if (!this.hasApiKey()) { info(t.linearConfigMissingState); return; }
    const stateId = optionalEnv('LINEAR_STATE_IN_REVIEW');
    await updateIssueState(issueId, stateId, 'In Review');
  }

  /**
   * 코드 리뷰 완료 후 Linear 이슈에 결과를 반영함 (코멘트 추가 + 상태 변경).
   * PASS → Done, WARN → In Review, FAIL → Blocked
   */
  async updateAfterReview(
    verdict: Verdict,
    identifier: string,
    commitSha: string,
    reviewText: string,
    reviewModel: string
  ): Promise<void> {
    if (!this.hasApiKey()) { info(t.linearConfigMissingReview); return; }

    const issueId = await findIssueByIdentifier(identifier);
    if (!issueId) {
      warn(t.linearIssueNotFound(identifier));
      return;
    }

    await addReviewComment(issueId, verdict, commitSha, reviewText, reviewModel);

    const stateInReview = optionalEnv('LINEAR_STATE_IN_REVIEW');
    const stateDone = optionalEnv('LINEAR_STATE_DONE');
    const stateBlocked = optionalEnv('LINEAR_STATE_BLOCKED');

    if (verdict === 'PASS') {
      await updateIssueState(issueId, stateDone, 'Done');
    } else if (verdict === 'WARN') {
      await updateIssueState(issueId, stateInReview, 'In Review');
    } else {
      await updateIssueState(issueId, stateBlocked, 'Blocked');
    }
  }
}
