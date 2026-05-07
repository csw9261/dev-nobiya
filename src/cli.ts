import { Command } from 'commander';
import { cmdSetup } from './commands/setup.js';
import { runBacklogSync } from './core/backlog-sync.js';
import { t } from './locales/index.js';

/** CLI 프로그램 인스턴스를 생성하고 모든 명령어를 등록해 반환함 */
export function createCli(): Command {
  const program = new Command();

  program
    .name('dev-nobiya')
    .description(t.cliDescription)
    .version('0.1.0');

  program
    .command('setup')
    .description(t.cliSetupDescription)
    .action(async () => {
      await cmdSetup();
    });

  program
    .command('run')
    .description(t.cliRunDescription)
    .action(async () => {
      await runBacklogSync();
    });

  return program;
}
