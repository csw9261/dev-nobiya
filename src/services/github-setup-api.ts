const GITHUB_API_BASE = 'https://api.github.com';

/** GitHub REST API 요청 헬퍼 */
async function githubRequest(token: string, path: string): Promise<unknown> {
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`GitHub API error: HTTP ${res.status} — ${text}`);
  }
  return res.json();
}

export interface GithubRepo {
  name: string;
  full_name: string;
  private: boolean;
}

/**
 * 인증된 사용자의 login(username)을 조회함.
 * @param token GitHub Personal Access Token
 */
export async function fetchGithubUser(token: string): Promise<string> {
  const data = await githubRequest(token, '/user') as { login?: string };
  if (!data?.login) throw new Error('GitHub user info fetch failed');
  return data.login;
}

/**
 * owner(사용자 또는 조직)의 레포지토리 목록을 조회함.
 * @param token GitHub Personal Access Token
 * @param owner GitHub 사용자명 또는 조직명
 */
export async function fetchGithubRepos(token: string, owner: string): Promise<GithubRepo[]> {
  // 사용자 레포와 조직 레포를 구분하지 않고 owner 기준으로 조회
  const data = await githubRequest(token, `/users/${owner}/repos?per_page=50&sort=updated`) as GithubRepo[];
  return Array.isArray(data) ? data : [];
}
