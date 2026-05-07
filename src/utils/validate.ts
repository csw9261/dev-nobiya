import { existsSync } from 'fs';
import { join } from 'path';
import { CONFIG_DIR_NAME } from '../config.js';
import { notify } from '../services/notify.js';
import { createIssueProvider } from '../services/provider-factory.js';
import { t } from '../locales/index.js';

// 모든 provider에 공통으로 필요한 환경변수
const COMMON_REQUIRED_KEYS = ['BASE_BRANCH', 'NOTIFY_CHANNEL'] as const;

/** 실패 알림 전송을 시도함. 알림 자체 실패는 무시함. */
async function tryNotifyFailure(message: string): Promise<void> {
  try {
    await notify({ eventType: 'fail', message });
  } catch { /* ignore */ }
}

/**
 * 필수 환경변수와 설정 파일 존재 여부를 검증함.
 * 누락 항목이 있으면 알림 후 프로세스를 종료함.
 * @param projectRoot 검증할 프로젝트 루트 경로
 */
export async function validateEnv(projectRoot: string): Promise<void> {
  const configDir = join(projectRoot, CONFIG_DIR_NAME);
  const envFile = join(configDir, '.env');

  if (!existsSync(configDir)) {
    await tryNotifyFailure(t.validateConfigDirMissing(CONFIG_DIR_NAME));
    process.exit(1);
  }

  if (!existsSync(envFile)) {
    await tryNotifyFailure(t.validateEnvFileMissing(CONFIG_DIR_NAME));
    process.exit(1);
  }

  const missing: string[] = [];

  // provider별 필수 키는 각 구현체에서 주입받음 (OCP)
  // ISSUE_PROVIDER 미설정 시 'linear'로 fallback됨 (의도된 기본값)
  let providerKeys: string[] = [];
  try {
    providerKeys = createIssueProvider().getRequiredEnvKeys();
  } catch (err) {
    // 잘못된 ISSUE_PROVIDER 값 등 — 알림 후 종료
    await tryNotifyFailure(t.validateProviderConfigError(String(err)));
    process.exit(1);
  }
  const requiredKeys = [...COMMON_REQUIRED_KEYS, ...providerKeys];

  for (const key of requiredKeys) {
    if (!process.env[key]) missing.push(key);
  }

  const channel = process.env['NOTIFY_CHANNEL']?.toLowerCase();
  if (channel === 'discord' && !process.env['DISCORD_WEBHOOK_URL']) {
    missing.push('DISCORD_WEBHOOK_URL');
  } else if (channel === 'slack' && !process.env['SLACK_WEBHOOK_URL']) {
    missing.push('SLACK_WEBHOOK_URL');
  } else if (channel === 'teams' && !process.env['TEAMS_WEBHOOK_URL']) {
    missing.push('TEAMS_WEBHOOK_URL');
  }

  if (missing.length > 0) {
    await tryNotifyFailure(t.validateEnvMissing(missing.join(', '), CONFIG_DIR_NAME));
    process.exit(1);
  }
}
