import { existsSync, readFileSync, writeFileSync } from 'fs';
import type { Issue } from '../types/index.js';
import { t } from '../locales/index.js';

/** 정규식 메타문자를 이스케이프해 리터럴 문자열로 취급함 */
export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** work-plan 파일에서 미완료 태스크(`- [ ]`) 수를 반환함 */
export function countPending(planFile: string): number {
  if (!existsSync(planFile)) return 0;
  const content = readFileSync(planFile, 'utf8');
  return (content.match(/^- \[ \]/gm) ?? []).length;
}

/**
 * 이슈 정보를 기반으로 기본 work-plan 파일을 생성함.
 * @param planFile 생성할 파일 경로
 * @param issue 플래닝할 Linear 이슈
 */
export function writePlanFile(planFile: string, issue: Issue): void {
  const content = [
    `# dev-nobiya - 태스크 큐`,
    ``,
    `> 위에서 아래 순서로 처리. \`[ ]\` 미완료 / \`[x]\` 완료 / \`[!]\` 오류`,
    ``,
    `## ${issue.identifier}`,
    ``,
    `- [ ] ${issue.identifier}: ${issue.title}`,
    ``,
  ].join('\n');
  writeFileSync(planFile, content, 'utf8');
}

/**
 * 피드백 파일에 섹션을 추가함. 기존 내용 뒤에 이어 씀.
 * @param feedbackFile 피드백 파일 경로
 * @param section 섹션 제목
 * @param content 섹션 내용
 */
export function saveFeedback(feedbackFile: string, section: string, content: string): void {
  const existing = existsSync(feedbackFile) ? readFileSync(feedbackFile, 'utf8') : '';
  const entry = `\n## ${section}\n\n${content.trim()}\n`;
  writeFileSync(feedbackFile, existing + entry, 'utf8');
}

/**
 * work-plan 파일 끝에 미완료 태스크 항목을 추가함.
 * @param planFile work-plan 파일 경로
 * @param identifier 이슈 식별자 (태스크 접두어로 사용)
 * @param label 태스크 설명 문자열
 */
export function appendFixTask(planFile: string, identifier: string, label: string): void {
  if (!existsSync(planFile)) return;
  const content = readFileSync(planFile, 'utf8');
  writeFileSync(planFile, content + `- [ ] ${identifier}: ${label}\n`, 'utf8');
}

/**
 * 구현 완료 검증 결과 텍스트에서 "## 미완료 항목" 섹션의 태스크 목록을 추출함.
 * @param text 검증 결과 마크다운 텍스트
 */
export function extractImplFixTasks(text: string): string[] {
  const lines = text.split('\n');
  const sectionIdx = lines.findIndex(l => /^## 미완료 항목/.test(l));
  if (sectionIdx === -1) return [];

  const tasks: string[] = [];
  for (let i = sectionIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('## ')) break;
    // 테이블 행 필터: 구분선(|---|) 및 헤더행('확인 내용' 포함) 제외
    if (line.startsWith('|') && !/^[\s|:-]+$/.test(line) && !line.includes('확인 내용')) {
      const cols = line.split('|').map(c => c.trim()).filter(Boolean);
      if (cols.length >= 3) {
        tasks.push(t.implFixTaskIncomplete(cols[0]!, cols[2]!));
      }
    }
  }
  return tasks;
}

/**
 * 코드 리뷰 결과 텍스트에서 "## 발견된 문제" 섹션의 수정 태스크 목록을 추출함.
 * INFO 심각도 항목은 제외함.
 * @param reviewText 리뷰 결과 마크다운 텍스트
 * @param reviewCycle 현재 리뷰 사이클 번호 (태스크 레이블에 사용)
 */
export function extractFixTasks(reviewText: string, reviewCycle: number): string[] {
  const lines = reviewText.split('\n');
  const problemIdx = lines.findIndex(l => /^## 발견된 문제/.test(l));
  if (problemIdx === -1) return [];

  const tasks: string[] = [];
  for (let i = problemIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('## ')) break;
    if (line.startsWith('|') && !line.includes('심각도') && !/^\|[-\s|]+\|$/.test(line)) {
      const cols = line.split('|').map(c => c.trim()).filter(Boolean);
      if (cols.length >= 3 && cols[0] !== 'INFO') {
        tasks.push(t.implFixTaskReview(reviewCycle + 1, cols[1]!, cols[2]!));
      }
    }
  }
  return tasks;
}

/**
 * 리뷰 결과 텍스트에서 판정 이유와 발견된 문제를 요약 문자열로 추출함.
 * 해당 섹션이 없으면 앞 4000자를 반환함.
 */
export function extractReviewSummary(text: string): string {
  const lines = text.split('\n');
  const parts: string[] = [];

  const reasonIdx = lines.findIndex(l => /^## 판정 이유/.test(l));
  if (reasonIdx !== -1) {
    const reasonLine = lines.slice(reasonIdx + 1).find(l => l.trim());
    if (reasonLine) parts.push(t.reviewSummaryReason(reasonLine.trim()));
  }

  const problemIdx = lines.findIndex(l => /^## 발견된 문제/.test(l));
  if (problemIdx !== -1) {
    const problems: string[] = [];
    for (let i = problemIdx + 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('## ')) break;
      if (line.startsWith('|') && !line.includes('심각도') && !/^\|[-\s|]+\|$/.test(line)) {
        const cols = line.split('|').map(c => c.trim()).filter(Boolean);
        if (cols.length >= 3) {
          problems.push(`- [${cols[0]}] ${cols[1]} — ${cols[2]}`);
        }
      }
    }
    if (problems.length > 0) parts.push(t.reviewSummaryProblems(problems.join('\n')));
  }

  // 알림 서비스 메시지 길이 제한을 고려해 4000자로 truncate
  return parts.join('\n') || text.slice(0, 4000);
}

/**
 * 리뷰 결과 텍스트에서 "## 구현 요약" 섹션 내용을 추출함.
 * 섹션이 없으면 빈 문자열을 반환함.
 */
export function extractImplementationSummary(reviewText: string): string {
  const lines = reviewText.split('\n');
  const summaryIdx = lines.findIndex(l => /^## 구현 요약/.test(l));
  if (summaryIdx === -1) return '';

  const summaryLines: string[] = [];
  for (let i = summaryIdx + 1; i < lines.length; i++) {
    if (lines[i].startsWith('## ')) break;
    if (lines[i].trim()) summaryLines.push(lines[i].trim());
  }
  return summaryLines.length > 0 ? t.reviewSummaryImpl(summaryLines.join('\n')) : '';
}
