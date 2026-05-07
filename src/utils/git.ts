import { execFileSync } from 'child_process';

/** git 명령어를 실행하고 표준 출력을 반환함. 셸을 거치지 않아 인자 주입 불가 */
export function git(args: string[], cwd: string): string {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}
