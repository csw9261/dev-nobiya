/** 일반 정보 메시지를 stderr에 출력함 */
export function info(msg: string): void {
  console.error(`[INFO] ${msg}`);
}

/** 경고 메시지를 stderr에 출력함 */
export function warn(msg: string): void {
  console.error(`[WARN] ${msg}`);
}

/** 일반 메시지를 stdout에 출력함 */
export function log(msg: string): void {
  console.log(msg);
}
