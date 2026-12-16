import { parseHints } from '../core/hints.ts';

/** Kiểm tra file hints.md có đủ nội dung cho cả 5 mức L0..L4. */
export function assertHintsValid(hintsPath: string, labId: string): void {
  const levels = parseHints(hintsPath);
  const missing = levels
    .map((txt, i) => (txt.trim().length === 0 ? `L${i}` : null))
    .filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`lab ${labId}: hints.md thiếu hoặc rỗng mức ${missing.join(', ')}`);
  }
}
