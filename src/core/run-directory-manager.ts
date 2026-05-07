import { existsSync, readdirSync, statSync, rmSync } from 'fs';
import { join } from 'path';
import { RUNS_KEEP_COUNT, RUNS_KEEP_DAYS } from '../config.js';

/**
 * runs 디렉토리에서 기간 초과 또는 이슈당 개수 초과된 오래된 런 디렉토리를 삭제함.
 * @param runsDir runs 디렉토리 경로
 * @param projectName 프로젝트 이름 (디렉토리명)
 * @param identifier 파일시스템 안전 형태의 이슈 식별자
 */
export function cleanOldRuns(runsDir: string, projectName: string, identifier: string): void {
  if (!existsSync(runsDir)) return;

  const allDirs = readdirSync(runsDir);
  const now = Date.now();

  // 기간 초과 삭제 (전체 runs 대상)
  if (RUNS_KEEP_DAYS !== -1) {
    for (const dir of allDirs) {
      const dirPath = join(runsDir, dir);
      try {
        const mtime = statSync(dirPath).mtime.getTime();
        if (now - mtime > RUNS_KEEP_DAYS * 24 * 60 * 60 * 1000) {
          rmSync(dirPath, { recursive: true, force: true });
        }
      } catch { /* ignore */ }
    }
  }

  // 이슈당 개수 초과 삭제
  if (RUNS_KEEP_COUNT !== -1) {
    const pattern = `${projectName}-${identifier}-`;
    // statSync는 readdirSync 이후 디렉토리가 삭제됐을 수 있으므로 flatMap으로 race condition 방어
    const issueDirs = readdirSync(runsDir)
      .filter(d => d.startsWith(pattern))
      .flatMap(d => {
        try { return [{ name: d, mtime: statSync(join(runsDir, d)).mtime }]; } catch { return []; }
      })
      .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

    for (const dir of issueDirs.slice(RUNS_KEEP_COUNT)) {
      rmSync(join(runsDir, dir.name), { recursive: true, force: true });
    }
  }
}
