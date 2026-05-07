const LINEAR_API_URL = 'https://api.linear.app/graphql';

/** Linear GraphQL 요청 헬퍼 */
async function linearGraphql(apiKey: string, query: string, variables?: Record<string, unknown>): Promise<unknown> {
  const body: Record<string, unknown> = { query };
  if (variables) body['variables'] = variables;
  const res = await fetch(LINEAR_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': apiKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Linear API error: HTTP ${res.status}`);
  return res.json();
}

export interface LinearTeam {
  id: string;
  key: string;
  name: string;
}

export interface LinearState {
  id: string;
  name: string;
  /** triage | backlog | unstarted | started | completed | cancelled */
  type: string;
}

/**
 * API 키로 접근 가능한 Linear 팀 목록을 조회함.
 * @param apiKey Linear API 키
 */
export async function fetchLinearTeams(apiKey: string): Promise<LinearTeam[]> {
  const data = await linearGraphql(apiKey, `
    query { teams { nodes { id key name } } }
  `) as { data?: { teams?: { nodes?: LinearTeam[] } } };
  return data?.data?.teams?.nodes ?? [];
}

/**
 * Linear 팀의 워크플로우 상태 목록을 조회함.
 * @param apiKey Linear API 키
 * @param teamId 팀 UUID
 */
export async function fetchLinearStates(apiKey: string, teamId: string): Promise<LinearState[]> {
  const data = await linearGraphql(
    apiKey,
    `query($teamId: String!) { team(id: $teamId) { states { nodes { id name type } } } }`,
    { teamId }
  ) as { data?: { team?: { states?: { nodes?: LinearState[] } } } };
  return data?.data?.team?.states?.nodes ?? [];
}
