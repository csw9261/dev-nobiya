import type { NotifyOptions } from '../types/index.js';
import { warn } from '../utils/logger.js';
import { t } from '../locales/index.js';

const COLOR_MAP: Record<NotifyOptions['eventType'], number> = {
  pass:   3066993,   // 초록
  warn:   16776960,  // 노랑
  fail:   15158332,  // 빨강
  start:  3447003,   // 파랑
  done:   3066993,   // 초록
  error:  15158332,  // 빨강
  commit: 10181046,  // 보라
  info:   9807270,   // 회색
};

/**
 * Discord Webhook으로 임베드 메시지를 전송함.
 * DISCORD_WEBHOOK_URL이 없으면 아무 동작도 하지 않음.
 */
export async function discordNotify(opts: NotifyOptions): Promise<void> {
  const webhookUrl = process.env['DISCORD_WEBHOOK_URL'];
  if (!webhookUrl) return;

  const embed: Record<string, unknown> = {
    title: opts.message,
    color: COLOR_MAP[opts.eventType],
  };

  if (opts.detail) {
    embed['description'] = opts.detail;
  }

  const payload = { embeds: [embed] };

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.status !== 204) {
      warn(t.discordNotifyFailed(res.status));
    }
  } catch (err) {
    warn(t.discordNotifyError(String(err)));
  }
}
