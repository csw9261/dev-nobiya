import { spawnSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'fs';
import { join, basename } from 'path';
import { loadEnv, optionalEnv, getProjectRoot, getPromptsDir, getRunsDir, getLangInstruction } from '../utils/env.js';
import { info, warn, log } from '../utils/logger.js';
import { t } from '../locales/index.js';
import { git } from '../utils/git.js';
import { countPending, escapeRegex } from '../utils/issue-pipeline-utils.js';
import { notify } from '../services/notify.js';
import { PROMPT_IMPL_EXECUTE, FILE_WORK_PLAN, FILE_REVIEW_FEEDBACK, FILE_LOCK, CONFIG_DIR_NAME } from '../config.js';

/** 지정된 디렉토리가 git 저장소인지 여부를 반환함 */
function isGitRepo(cwd: string): boolean {
  try {
    git(['rev-parse', '--git-dir'], cwd);
    return true;
  } catch {
    return false;
  }
}


/** work-plan 파일에서 완료 태스크(`- [x]`) 수를 반환함 */
function countCompleted(planFile: string): number {
  if (!existsSync(planFile)) return 0;
  const content = readFileSync(planFile, 'utf8');
  return (content.match(/^- \[x\]/gm) ?? []).length;
}

/** work-plan 파일에서 완료 태스크의 이름 목록을 반환함 */
function getCompletedTaskNames(planFile: string): string[] {
  if (!existsSync(planFile)) return [];
  const content = readFileSync(planFile, 'utf8');
  return (content.match(/^- \[x\] (.+)/gm) ?? []).map(l => l.replace(/^- \[x\] /, ''));
}

/**
 * work-plan 파일 내용에서 Linear 이슈 식별자를 추출해 알림 접두어로 반환함.
 * 식별자가 없으면 브랜치명을 반환함.
 * @param planFile work-plan 파일 경로
 * @param branch 현재 브랜치명
 * @param teamPrefixes 쉼표 구분 팀 접두어 목록 (예: "TEAM,OPS")
 */
function getRunPrefix(planFile: string, branch: string, teamPrefixes: string): string {
  const content = readFileSync(planFile, 'utf8');
  const pattern = teamPrefixes.split(',').map(prefix => escapeRegex(prefix.trim())).join('|');
  const re = new RegExp(`(${pattern})-\\d+`, 'g');
  const matches = content.match(re);
  // 이슈 식별자가 있으면 Set으로 중복 제거 후 쉼표로 연결 (동일 이슈가 여러 번 언급될 수 있음)
  if (matches && matches.length > 0) {
    return [...new Set(matches)].join(',');
  }
  return branch;
}

export interface TaskRunnerOptions {
  /** 체크아웃할 브랜치명. 없으면 자동 생성 */
  branch?: string;
  /** 대상 프로젝트 루트 경로. 없으면 env에서 로드 */
  projectRoot?: string;
  /** 리뷰 보완 실행 회차. undefined면 최초 구현 실행으로 간주 */
  reviewFixCycle?: number;
  /** 런타임 디렉토리 경로. 없으면 runs/ 하위에 자동 생성 */
  runtimeDir?: string;
  /** lock 파일 식별자. 없으면 runtimeDir 기준으로 생성 */
  lockId?: string;
}

/**
 * work-plan의 미완료 태스크가 모두 완료될 때까지 Claude 구현 루프를 반복 실행함.
 * lock 파일로 중복 실행을 방지하며, 태스크 완료 시 알림을 전송함.
 * @param opts 태스크 러너 실행 옵션 (브랜치, 프로젝트 루트, 런타임 디렉토리 등)
 */
export async function runTaskRunner(opts: TaskRunnerOptions = {}): Promise<void> {
  const projectRoot = opts.projectRoot ?? getProjectRoot();
  loadEnv(projectRoot);

  const promptFile = join(getPromptsDir(), PROMPT_IMPL_EXECUTE);

  const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 15);
  const runtimeDir = opts.runtimeDir ?? (() => {
    const projectName = basename(projectRoot);
    return join(getRunsDir(projectRoot), `${projectName}-manual-${timestamp}`);
  })();
  mkdirSync(runtimeDir, { recursive: true });

  const planFile = join(runtimeDir, FILE_WORK_PLAN);

  if (!existsSync(promptFile)) {
    throw new Error(t.taskRunnerPromptMissing(PROMPT_IMPL_EXECUTE));
  }

  if (!existsSync(planFile)) {
    throw new Error(t.taskRunnerPlanMissing(planFile));
  }

  const pending = countPending(planFile);
  if (pending === 0) {
    log(t.taskRunnerAllDone);
    return;
  }

  const lockFile = opts.lockId
    ? join(projectRoot, CONFIG_DIR_NAME, `${opts.lockId}${FILE_LOCK}`)
    : join(runtimeDir, FILE_LOCK);
  // lock 파일이 존재하면 동일 이슈에 대해 다른 프로세스가 실행 중일 수 있음 — PID로 생사 확인
  if (existsSync(lockFile)) {
    const pid = parseInt(readFileSync(lockFile, 'utf8').trim(), 10);
    if (isNaN(pid)) {
      // 파싱 불가 — 비정상 lock 파일, stale로 간주하고 삭제
      warn(t.taskRunnerLockPidFailed(lockFile));
      unlinkSync(lockFile);
    } else {
      const isAlive = (() => {
        try { process.kill(pid, 0); return true; }
        catch { return false; }
      })();
      if (isAlive) {
        // PID가 살아있음 — 진짜 실행 중, 중복 구현 방지
        throw new Error(t.taskRunnerAlreadyRunning(pid, lockFile));
      }
      // PID가 죽어있음 — crash 잔재 lock, 자동 정리 후 계속 진행
      warn(t.taskRunnerStaleLock(pid, lockFile));
      unlinkSync(lockFile);
    }
  }

  info(t.taskRunnerPendingCount(pending));

  let branch = opts.branch ?? '';
  // git repo인 경우에만 실제 브랜치 작업 수행, 아닌 경우 브랜치명만 설정 (알림 레이블용)
  if (isGitRepo(projectRoot)) {
    // issue-pipeline에서 이미 생성한 브랜치를 넘겨받은 경우 해당 브랜치로 체크아웃
    // 브랜치 없이 standalone으로 실행한 경우 새 브랜치를 자동 생성
    if (branch) {
      try {
        git(['checkout', branch], projectRoot);
      } catch (err) {
        throw new Error(t.taskRunnerBranchCheckoutFailed(branch, String(err)));
      }
      info(t.taskRunnerBranchUsing(branch));
    } else {
      branch = timestamp;
      git(['checkout', '-b', branch], projectRoot);
      info(t.taskRunnerBranchCreated(branch));
    }
  } else {
    branch = branch || timestamp;
  }

  // lockId(issue.identifier)가 있으면 직접 사용, 없으면 플랜 파일에서 역추출 (standalone 실행 폴백)
  const teamPrefixes = optionalEnv('LINEAR_TEAM_PREFIXES', 'TEAM');
  const runPrefix = opts.lockId ?? getRunPrefix(planFile, branch, teamPrefixes);
  const prefixLabel = runPrefix ? `[${runPrefix}] ` : '';

  writeFileSync(lockFile, String(process.pid));

  const totalTasks = countCompleted(planFile) + countPending(planFile);
  // 리뷰 보완 실행 시 알림 "N/M 완료" 카운트 계산용
  // 이미 완료된 기존 태스크 수를 오프셋으로 빼서 보완 태스크만의 진행률 표시
  const fixTaskOffset = opts.reviewFixCycle !== undefined ? countCompleted(planFile) : 0;
  const fixTaskTotal = opts.reviewFixCycle !== undefined ? countPending(planFile) : 0;
  let knownCompleted = new Set(getCompletedTaskNames(planFile));
  let loopCount = 0;

  try {
    // work-plan의 미완료 태스크가 모두 없어질 때까지 반복
    // 한 번의 claude 세션이 여러 태스크를 한꺼번에 처리할 수도 있고,
    // 한 태스크만 처리하고 종료할 수도 있어서 루프로 감쌈
    while (true) {
      loopCount++;
      const remaining = countPending(planFile);

      // 미완료 태스크가 없으면 정상 종료
      if (remaining === 0) {
        log(t.taskRunnerLoopDone);
        break;
      }

      log(t.taskRunnerLoopStart(loopCount, remaining));

      const rawPrompt = readFileSync(promptFile, 'utf8');
      const feedbackFile = join(runtimeDir, FILE_REVIEW_FEEDBACK);
      const feedbackContent = existsSync(feedbackFile) ? readFileSync(feedbackFile, 'utf8').trim() : '';

      // 리뷰 피드백이 있으면 프롬프트에 주입해서 이전 리뷰 결과를 반영한 보완 구현을 유도함
      // 피드백이 없으면 {{REVIEW_FEEDBACK}} 자리를 빈 문자열로 치환해 프롬프트 오염 방지
      const prompt = feedbackContent
        ? rawPrompt
            .replaceAll('{{LANG}}', getLangInstruction())
            .replaceAll('{{RUNTIME_DIR}}', runtimeDir)
            .replaceAll('{{REVIEW_FEEDBACK}}', `## 이전 피드백\n\n${feedbackContent}`)
        : rawPrompt
            .replaceAll('{{LANG}}', getLangInstruction())
            .replaceAll('{{RUNTIME_DIR}}', runtimeDir)
            .replaceAll('{{REVIEW_FEEDBACK}}', '');

      // stdio: inherit — claude의 출력을 그대로 터미널에 흘려보내 실시간 진행상황 확인 가능
      // cwd: projectRoot — claude가 대상 프로젝트 루트 컨텍스트에서 파일을 읽고 수정하게 함
      const result = spawnSync('claude', ['-p', prompt], {
        stdio: ['inherit', 'inherit', 'inherit'],
        cwd: projectRoot,
        env: process.env,
      });

      // result.error: claude 바이너리 자체를 찾지 못한 경우(ENOENT 등 OS 레벨 오류)
      // result.status !== 0: claude가 실행됐지만 비정상 종료한 경우
      // 두 경우 모두 다음 루프를 돌아도 같은 실패가 반복되므로 즉시 중단
      if (result.error || result.status !== 0) {
        warn(t.taskRunnerClaudeAbnormal(result.status));
        break;
      }

      // knownCompleted로 이미 알림을 보낸 태스크를 추적해 중복 알림 방지
      // (루프를 반복할수록 완료 태스크가 누적되므로 이전 루프에서 처리한 것은 건너뜀)
      const nowCompleted = getCompletedTaskNames(planFile);
      for (const taskName of nowCompleted) {
        if (!knownCompleted.has(taskName)) {
          const taskNum = nowCompleted.indexOf(taskName) + 1;
          const taskLabel = opts.reviewFixCycle !== undefined
            ? t.taskRunnerFixTaskDone(taskNum, fixTaskTotal, fixTaskOffset, opts.reviewFixCycle)
            : t.taskRunnerImplTaskDone(taskNum, totalTasks);
          await notify({ eventType: 'commit', message: `${prefixLabel}${taskLabel}`, detail: taskName });
          knownCompleted.add(taskName);
        }
      }

      // claude가 실행됐지만 태스크가 하나도 줄지 않은 경우 무한루프 방지를 위해 중단
      // (claude가 작업을 거부하거나 work-plan 파일을 수정하지 못한 상황)
      const newRemaining = countPending(planFile);
      if (newRemaining === remaining) {
        warn(t.taskRunnerNoProgress);
        break;
      }
    }
  } finally {
    // 정상 종료, 에러, 중단 어떤 경우에도 lock 파일을 반드시 제거해 다음 실행이 막히지 않게 함
    try { unlinkSync(lockFile); } catch { /* ignore */ }
  }

  const completed = countCompleted(planFile);
  const remaining = countPending(planFile);
  log(t.taskRunnerResult(completed, remaining));

  // 정상 종료(remaining === 0)면 알림 불필요, 미완료가 있는 비정상 종료일 때만 경고 알림
  if (remaining > 0) {
    await notify({
      eventType: 'warn',
      message: `${prefixLabel}${t.taskRunnerDoneWithPending}`,
      detail: t.taskRunnerDoneDetail(completed, remaining),
    });
  }
}
