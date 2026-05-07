import type { NotifyOptions } from '../types/index.js';
import { discordNotify } from './discord-notify.js';
import { warn } from '../utils/logger.js';
import { t } from '../locales/index.js';

const CONSOLE_PREFIX: Record<NotifyOptions['eventType'], string> = {
  start:  '[START]',
  done:   '[ DONE]',
  pass:   '[ PASS]',
  fail:   '[ FAIL]',
  warn:   '[ WARN]',
  error:  '[  ERR]',
  commit: '[ TASK]',
  info:   '[ INFO]',
};

/**
 * 이벤트 알림을 콘솔 출력과 설정된 채널(Discord 등)로 전송함.
 * NOTIFY_CHANNEL 환경변수로 채널을 결정함.
 */
export async function notify(opts: NotifyOptions): Promise<void> {
  const prefix = CONSOLE_PREFIX[opts.eventType];
  console.error(`${prefix} ${opts.message}`);
  if (opts.detail) console.error(`        ${opts.detail}`);

  const channel = process.env['NOTIFY_CHANNEL']?.toLowerCase() ?? 'discord';

  switch (channel) {
    case 'discord':
      await discordNotify(opts);
      break;
    case 'slack':
    case 'teams':
      warn(t.notifyChannelNotImplemented(channel));
      break;
    default:
      warn(t.unknownNotifyChannel(channel));
  }
}
