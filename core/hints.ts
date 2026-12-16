import { readFileSync } from 'node:fs';

export interface Progress {
  firstOpenAt?: number;
  lastActivityAt?: number;
  activeMinutes: number;
  wrongSubmits: number;
  solvedAt?: number;
}
export const emptyProgress = (): Progress => ({ activeMinutes: 0, wrongSubmits: 0 });

export function parseHints(file: string): string[] {
  const out: string[] = ['', '', '', '', ''];
  const parts = readFileSync(file, 'utf8').split(/^##\s*L([0-4])\s*$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const level = parts[i];
    const body = parts[i + 1];
    if (level === undefined || body === undefined) continue;
    out[+level] = body.trim();
  }
  return out;
}

export const noteIsValid = (n: string) =>
  n.split('\n').filter((l) => l.trim().length > 3).length >= 3;

/** Mức cao nhất đang mở. Quyết định luôn ở server. */
export function unlockedLevel(p: Progress, validNotes: number, now = Date.now()): number {
  let lv = 1;
  const l2 = p.activeMinutes >= 30 || p.wrongSubmits >= 5;
  if (l2) lv = 2;
  if (l2 && validNotes >= 1) lv = 3;
  if (p.solvedAt || (p.firstOpenAt && now - p.firstOpenAt >= 7 * 86400_000)) lv = 4;
  return lv;
}

export function conditions(p: Progress, validNotes: number) {
  return {
    L2: {
      need: '30 phút hoạt động hoặc 5 lần nộp sai',
      have: `${Math.floor(p.activeMinutes)} phút, ${p.wrongSubmits} lần sai`,
    },
    L3: {
      need: 'đã mở L2 và viết ghi chú ≥3 dòng về những gì đã thử',
      have: `${validNotes} ghi chú hợp lệ`,
    },
    L4: { need: 'giải xong, hoặc 7 ngày kể từ lần mở đầu', have: p.solvedAt ? 'đã giải' : '' },
  };
}

/** Cộng thời gian hoạt động; khoảng nghỉ >5 phút không tính. */
export function touch(p: Progress, now = Date.now()): Progress {
  const gap = p.lastActivityAt ? Math.min(now - p.lastActivityAt, 5 * 60_000) : 0;
  return {
    ...p,
    firstOpenAt: p.firstOpenAt ?? now,
    lastActivityAt: now,
    activeMinutes: p.activeMinutes + gap / 60_000,
  };
}

/** CAP-015 / CAP-021: Ghi nhận bước capstone ở server, không đếm trùng khi lặp lại cùng bước. */
export function recordCapstoneStep(existingSteps: readonly string[], stepId: string): string[] {
  const clean = stepId.trim();
  if (!clean || existingSteps.includes(clean)) return [...existingSteps];
  return [...existingSteps, clean];
}
