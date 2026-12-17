import { readFileSync } from 'node:fs';
import { lintHintsContent } from '../core/hints.ts';

/**
 * HNT-002 / HNT-003 / HNT-045: Kiểm tra file `hints.md` có đủ nội dung cho cả 5 mức L0..L4,
 * không chứa chuỗi flag cố định và không lọt payload khai thác vào mức L0..L3.
 */
export function assertHintsValid(hintsPath: string, labId: string): void {
  const raw = readFileSync(hintsPath, 'utf8');
  const issues = lintHintsContent(raw, labId);
  const errors = issues.filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new Error(errors.map((e) => e.message).join('; '));
  }
}
