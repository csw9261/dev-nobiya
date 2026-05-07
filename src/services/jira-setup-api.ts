const JIRA_API_BASE = '/rest/api/3';

/** Jira REST API 요청 헬퍼 */
async function jiraRequest(baseUrl: string, email: string, token: string, path: string): Promise<unknown> {
  const credentials = Buffer.from(`${email}:${token}`).toString('base64');
  const res = await fetch(`${baseUrl}${JIRA_API_BASE}${path}`, {
    headers: { 'Authorization': `Basic ${credentials}`, 'Accept': 'application/json' },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Jira API error: HTTP ${res.status} — ${text}`);
  }
  return res.json();
}

export interface JiraProject {
  id: string;
  key: string;
  name: string;
}

export interface JiraStatus {
  id: string;
  name: string;
}

/**
 * Jira 인스턴스에서 프로젝트 목록을 조회함.
 * @param baseUrl Jira 인스턴스 URL (예: https://xxx.atlassian.net)
 * @param email 계정 이메일
 * @param token API 토큰
 */
export async function fetchJiraProjects(baseUrl: string, email: string, token: string): Promise<JiraProject[]> {
  const data = await jiraRequest(baseUrl, email, token, '/project/search?maxResults=50') as {
    values?: JiraProject[];
  };
  return data?.values ?? [];
}

/**
 * Jira 프로젝트의 워크플로우 상태 목록을 조회함.
 * issue type별로 중복되는 상태를 id 기준으로 dedup해 반환함.
 * @param baseUrl Jira 인스턴스 URL
 * @param email 계정 이메일
 * @param token API 토큰
 * @param projectKey 프로젝트 키 (예: "KAN")
 */
export async function fetchJiraStatuses(
  baseUrl: string,
  email: string,
  token: string,
  projectKey: string
): Promise<JiraStatus[]> {
  const data = await jiraRequest(baseUrl, email, token, `/project/${projectKey}/statuses`) as Array<{
    statuses?: Array<{ id: string; name: string }>;
  }>;

  if (!Array.isArray(data)) return [];

  // issue type별로 동일 상태가 중복되므로 id 기준으로 dedup
  const seen = new Set<string>();
  const result: JiraStatus[] = [];
  for (const issueType of data) {
    for (const status of issueType.statuses ?? []) {
      if (!seen.has(status.id)) {
        seen.add(status.id);
        result.push({ id: status.id, name: status.name });
      }
    }
  }
  return result;
}
