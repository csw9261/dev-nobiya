import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { select, input, confirm } from '@inquirer/prompts';
import { getProjectRoot } from '../utils/env.js';
import { CONFIG_DIR_NAME } from '../config.js';
import { fetchLinearTeams, fetchLinearStates } from '../services/linear-setup-api.js';
import { fetchJiraProjects, fetchJiraStatuses } from '../services/jira-setup-api.js';
import { fetchGithubUser, fetchGithubRepos } from '../services/github-setup-api.js';

/** Creates or updates .dev-nobiya/, .claude/settings.json, and .gitignore */
function scaffoldProject(projectRoot: string): void {
  const configDir = join(projectRoot, CONFIG_DIR_NAME);
  mkdirSync(configDir, { recursive: true });
  console.log(`[OK] ${CONFIG_DIR_NAME}/ ready`);

  // .claude/settings.json — Claude Code autonomous execution permissions
  const claudeDir = join(projectRoot, '.claude');
  const settingsDest = join(claudeDir, 'settings.json');
  if (!existsSync(settingsDest)) {
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(settingsDest, JSON.stringify({
      permissions: {
        allow: [
          'Read', 'Edit', 'Write', 'Glob', 'Grep', 'Agent',
          'Bash(ls *)', 'Bash(cat *)', 'Bash(echo *)', 'Bash(mkdir *)',
          'Bash(cp *)', 'Bash(mv *)', 'Bash(chmod *)',
          'Bash(git add *)', 'Bash(git commit *)', 'Bash(git status*)',
          'Bash(git log*)', 'Bash(git diff*)', 'Bash(git checkout -b *)',
          'Bash(git branch*)', 'Bash(git fetch*)', 'Bash(git merge *)',
          'Bash(npm *)', 'Bash(node *)', 'Bash(npx *)',
          'Bash(python3 *)', 'Bash(curl -s *)', 'Bash(which *)', 'Bash(jq *)',
        ],
        deny: [
          'Bash(rm -rf /)', 'Bash(rm -rf ~*)', 'Bash(sudo *)',
          'Bash(git push origin main*)', 'Bash(git push origin master*)',
          'Bash(git push --force*)', 'Bash(git reset --hard*)',
          'Bash(* DROP TABLE*)', 'Bash(* drop table*)',
        ],
      },
    }, null, 2));
    console.log('[OK] .claude/settings.json created');
    console.log('[WARN] Commit .claude/settings.json to git — it may be stashed if uncommitted before run');
  } else {
    console.log('[SKIP] .claude/settings.json already exists');
  }

  // Add .dev-nobiya/.env and runs/ to .gitignore
  const gitignorePath = join(projectRoot, '.gitignore');
  const envIgnoreEntry = `${CONFIG_DIR_NAME}/.env`;
  const runsIgnoreEntry = `${CONFIG_DIR_NAME}/runs/`;
  if (existsSync(gitignorePath)) {
    const content = readFileSync(gitignorePath, 'utf8');
    const lines = content.split('\n').map(l => l.trim());
    const dirIgnoreEntry = `${CONFIG_DIR_NAME}/`;
    const missing: string[] = [];
    if (!lines.includes(envIgnoreEntry) && !lines.includes(dirIgnoreEntry)) missing.push(envIgnoreEntry);
    if (!lines.includes(runsIgnoreEntry) && !lines.includes(dirIgnoreEntry)) missing.push(runsIgnoreEntry);
    if (missing.length > 0) {
      writeFileSync(gitignorePath, content + `\n# dev-nobiya\n${missing.join('\n')}\n`);
      console.log(`[OK] .gitignore entries added: ${missing.join(', ')}`);
    } else {
      console.log('[SKIP] .gitignore up to date');
    }
  } else {
    writeFileSync(gitignorePath, `# dev-nobiya\n${envIgnoreEntry}\n${runsIgnoreEntry}\n`);
    console.log('[OK] .gitignore created');
  }
}

/** Writes key=value pairs to .env, overwriting any existing file */
function writeEnv(envPath: string, entries: Record<string, string>): void {
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${v}`);
  writeFileSync(envPath, lines.join('\n') + '\n');
}

/** Interactively collects Linear provider config and returns env entries */
async function collectLinearConfig(): Promise<Record<string, string>> {
  const apiKey = await input({ message: 'Linear API Key:' });

  console.log('  Fetching teams...');
  const teams = await fetchLinearTeams(apiKey);
  if (teams.length === 0) throw new Error('No accessible Linear teams found');

  const teamId = await select({
    message: 'Select team:',
    choices: teams.map(t => ({ name: `${t.key} — ${t.name}`, value: t.id })),
  });
  const selectedTeam = teams.find(t => t.id === teamId)!;

  console.log('  Fetching workflow states...');
  const states = await fetchLinearStates(apiKey, teamId);
  if (states.length === 0) throw new Error('No workflow states found for team');

  const stateChoices = states.map(s => ({ name: s.name, value: s.id }));

  // Default to 'started' type — fall back to first state if not found
  const defaultStarted = states.find(s => s.type === 'started')?.id ?? states[0]!.id;
  const defaultCompleted = states.find(s => s.type === 'completed')?.id ?? states[0]!.id;

  const inProgressId = await select({
    message: 'Select "In Progress" state:',
    choices: stateChoices,
    default: defaultStarted,
  });
  const inReviewId = await select({
    message: 'Select "In Review" state:',
    choices: stateChoices,
    default: defaultStarted,
  });
  const doneId = await select({
    message: 'Select "Done" state:',
    choices: stateChoices,
    default: defaultCompleted,
  });
  const blockedId = await select({
    message: 'Select "Blocked" state:',
    choices: stateChoices,
    default: defaultStarted,
  });

  return {
    ISSUE_PROVIDER: 'linear',
    LINEAR_API_KEY: apiKey,
    LINEAR_TEAM_PREFIXES: selectedTeam.key,
    LINEAR_STATE_IN_PROGRESS: inProgressId,
    LINEAR_STATE_IN_REVIEW: inReviewId,
    LINEAR_STATE_DONE: doneId,
    LINEAR_STATE_BLOCKED: blockedId,
  };
}

/** Interactively collects Jira provider config and returns env entries */
async function collectJiraConfig(): Promise<Record<string, string>> {
  const baseUrl = await input({
    message: 'Jira Base URL (e.g. https://xxx.atlassian.net):',
    validate: v => v.startsWith('http') || 'Must start with http:// or https://',
  });
  const email = await input({
    message: 'Jira account email:',
    validate: v => v.includes('@') || 'Enter a valid email address',
  });
  const token = await input({ message: 'Jira API Token:' });

  const cleanBaseUrl = baseUrl.replace(/\/$/, '');

  console.log('  Fetching projects...');
  const projects = await fetchJiraProjects(cleanBaseUrl, email, token);
  if (projects.length === 0) throw new Error('No accessible Jira projects found');

  const projectKey = await select({
    message: 'Select project:',
    choices: projects.map(p => ({ name: `${p.key} — ${p.name}`, value: p.key })),
  });

  console.log('  Fetching workflow statuses...');
  const statuses = await fetchJiraStatuses(cleanBaseUrl, email, token, projectKey);
  if (statuses.length === 0) throw new Error('No workflow statuses found for project');

  const statusChoices = statuses.map(s => ({ name: `${s.name} (id: ${s.id})`, value: s.id }));

  const todoId = await select({ message: 'Select "Todo" status:', choices: statusChoices });
  const inProgressId = await select({ message: 'Select "In Progress" status:', choices: statusChoices });
  const inReviewId = await select({ message: 'Select "In Review" status:', choices: statusChoices });
  const doneId = await select({ message: 'Select "Done" status:', choices: statusChoices });
  const blockedId = await select({ message: 'Select "Blocked" status:', choices: statusChoices });

  return {
    ISSUE_PROVIDER: 'jira',
    JIRA_BASE_URL: cleanBaseUrl,
    JIRA_EMAIL: email,
    JIRA_API_TOKEN: token,
    JIRA_PROJECT_KEY: projectKey,
    JIRA_STATUS_TODO: todoId,
    JIRA_STATUS_IN_PROGRESS: inProgressId,
    JIRA_STATUS_IN_REVIEW: inReviewId,
    JIRA_STATUS_DONE: doneId,
    JIRA_STATUS_BLOCKED: blockedId,
  };
}

/** Interactively collects GitHub provider config and returns env entries */
async function collectGithubConfig(): Promise<Record<string, string>> {
  const token = await input({ message: 'GitHub Personal Access Token:' });

  console.log('  Fetching user info...');
  const login = await fetchGithubUser(token);
  console.log(`  Authenticated as: ${login}`);

  const ownerInput = await input({
    message: 'Owner (username or org):',
    default: login,
  });

  console.log('  Fetching repositories...');
  const repos = await fetchGithubRepos(token, ownerInput);
  if (repos.length === 0) throw new Error('No accessible repositories found');

  const repoName = await select({
    message: 'Select repository:',
    choices: repos.map(r => ({ name: r.full_name, value: r.name })),
  });

  return {
    ISSUE_PROVIDER: 'github',
    GITHUB_TOKEN: token,
    GITHUB_OWNER: ownerInput,
    GITHUB_REPO: repoName,
  };
}

/** Interactively collects notification channel config and returns env entries */
async function collectNotifyConfig(): Promise<Record<string, string>> {
  const channel = await select({
    message: 'Select notification channel:',
    choices: [
      { name: 'Discord', value: 'discord' },
      { name: 'Slack', value: 'slack' },
      { name: 'None', value: 'none' },
    ],
  });

  const result: Record<string, string> = { NOTIFY_CHANNEL: channel };

  if (channel === 'discord') {
    result['DISCORD_WEBHOOK_URL'] = await input({
      message: 'Discord Webhook URL:',
      validate: v => v.startsWith('https://') || 'Must start with https://',
    });
  } else if (channel === 'slack') {
    result['SLACK_WEBHOOK_URL'] = await input({
      message: 'Slack Webhook URL:',
      validate: v => v.startsWith('https://') || 'Must start with https://',
    });
  }

  return result;
}

/**
 * Interactively initializes a dev-nobiya project and configures issue tracker integration.
 * Flow: scaffold → provider select → API auth → source/state mapping → .env write
 */
export async function cmdSetup(): Promise<void> {
  const projectRoot = getProjectRoot();
  const envPath = join(projectRoot, CONFIG_DIR_NAME, '.env');

  console.log('=== dev-nobiya setup ===\n');

  // Confirm before overwriting existing config
  if (existsSync(envPath)) {
    const ok = await confirm({ message: 'Existing config found. Overwrite?', default: false });
    if (!ok) {
      console.log('Setup cancelled.');
      return;
    }
  }

  scaffoldProject(projectRoot);
  console.log('');

  const provider = await select({
    message: 'Select issue provider:',
    choices: [
      { name: 'Linear', value: 'linear' },
      { name: 'Jira', value: 'jira' },
      { name: 'GitHub Issues', value: 'github' },
    ],
  });

  let providerConfig: Record<string, string>;
  try {
    if (provider === 'linear') {
      providerConfig = await collectLinearConfig();
    } else if (provider === 'jira') {
      providerConfig = await collectJiraConfig();
    } else {
      providerConfig = await collectGithubConfig();
    }
  } catch (err) {
    console.error(`\nAPI error: ${String(err)}`);
    console.error('Check your API key/token and run again: dev-nobiya setup');
    process.exit(1);
  }

  console.log('');
  const notifyConfig = await collectNotifyConfig();

  console.log('');
  const baseBranchInput = await input({ message: 'Base branch:', default: 'main' });
  const baseBranch = baseBranchInput.trim() || 'main';

  const lang = await select({
    message: 'Language:',
    choices: [
      { name: 'Korean', value: 'ko' },
      { name: 'English', value: 'en' },
    ],
  });

  const envEntries: Record<string, string> = {
    ...providerConfig,
    ...notifyConfig,
    BASE_BRANCH: baseBranch,
    DEV_NOBIYA_LANG: lang,
  };

  writeEnv(envPath, envEntries);
  console.log(`\n[OK] ${CONFIG_DIR_NAME}/.env saved`);

  // Warn if no remote — run requires git push
  try {
    const { execSync } = await import('child_process');
    execSync('git remote get-url origin', { cwd: projectRoot, stdio: 'ignore' });
  } catch {
    console.log('\n[WARN] git remote (origin) is not configured.');
    console.log('       Set up a remote repository before running:');
    console.log('       git remote add origin <url>');
  }

  console.log('\nRun dev-nobiya run to start.');
}
