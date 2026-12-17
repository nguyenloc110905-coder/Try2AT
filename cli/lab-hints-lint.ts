import { readFileSync } from 'node:fs';
import { FLAG_ANY_PATTERN } from '../core/crypto.ts';
import { lintHintsContent } from '../core/hints.ts';

/**
 * HNT-002 / HNT-003 / HNT-045 / CON-011:
 * - Guided labs: `hints.md` must include L0..L4, no hardcoded flags, and no exploit payloads in L0..L3.
 * - Capstone labs: `hints.md` must NOT contain L1..L4 guided hints or hardcoded flags.
 */
export function assertHintsValid(
  hintsPath: string,
  labId: string,
  mode: 'guided' | 'capstone' = 'guided',
): void {
  const raw = readFileSync(hintsPath, 'utf8');
  if (mode === 'capstone') {
    if (/^##\s+L[1-4]\b/im.test(raw)) {
      throw new Error(`${labId}: capstone hints.md không được chứa mức L1..L4`);
    }
    if (new RegExp(FLAG_ANY_PATTERN.source).test(raw)) {
      throw new Error(`${labId}: capstone hints.md chứa chuỗi FLAG{...} cố định`);
    }
    return;
  }
  const issues = lintHintsContent(raw, labId);
  const errors = issues.filter((i) => i.severity === 'error');
  if (errors.length > 0) {
    throw new Error(errors.map((e) => e.message).join('; '));
  }
}
