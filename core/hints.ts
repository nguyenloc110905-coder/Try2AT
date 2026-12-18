import { readFileSync } from 'node:fs';

export interface Progress {
  firstOpenAt?: number;
  lastActivityAt?: number;
  activeMinutes: number;
  wrongSubmits: number;
  solvedAt?: number;
  earlyL2Unlocked?: boolean;
}
export const emptyProgress = (): Progress => ({ activeMinutes: 0, wrongSubmits: 0 });

/** HNT-026 / HNT-049: Configurable hint & note unlock thresholds (server-enforced). */
export interface HintThresholds {
  l2ActiveMinutes: number;
  l2WrongSubmits: number;
  l4WriteupDays: number;
  minNoteLines: number;
  minNoteChars: number;
  maxNoteBytes: number;
}

export const DEFAULT_HINT_THRESHOLDS: Readonly<HintThresholds> = {
  l2ActiveMinutes: 30,
  l2WrongSubmits: 5,
  l4WriteupDays: 7,
  minNoteLines: 3,
  minNoteChars: 120,
  maxNoteBytes: 16 * 1024,
};

export type HintUnlockReason =
  | 'default'
  | 'active_time'
  | 'wrong_submits'
  | 'early_unlock'
  | 'valid_note'
  | 'solved'
  | 'time_elapsed_7d';

export interface NoteValidationResult {
  valid: boolean;
  code?: 'empty' | 'too_large' | 'too_short' | 'repetitive_spam';
  reason?: string;
  distinctLines: number;
  charCount: number;
}

export interface HintsLintIssue {
  level: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

const FLAG_LEAK_RE = /FLAG\{[0-9a-fA-F]{6,64}\}/;
const L3_PAYLOAD_PATTERNS: readonly [string, RegExp][] = [
  ['SQL injection literal payload', /(?:'\s*(?:OR|AND)\s+1\s*=\s*1|UNION\s+ALL?\s+SELECT)/i],
  ['XSS script payload', /<script[^>]*>.*?<\/script>/i],
  ['Shell command exploit payload', /\b(?:curl\s+-[A-Za-z]*X|sqlmap\s+-u|;\s*rm\s+-rf)\b/i],
];

/** HNT-002: Parse `hints.md` into the 5 ordered sections `[L0, L1, L2, L3, L4]`. */
export function parseHintsContent(raw: string): string[] {
  const out: string[] = ['', '', '', '', ''];
  const normalized = raw.replace(/\r\n/g, '\n');
  const parts = normalized.split(/^##\s*L([0-4])\s*$/m);
  for (let i = 1; i < parts.length; i += 2) out[+parts[i]] = parts[i + 1].trim();
  return out;
}

export function parseHints(file: string): string[] {
  return parseHintsContent(readFileSync(file, 'utf8'));
}

/**
 * HNT-002 / HNT-003 / HNT-045..047: Strict parser & anti-spoiler validator for `hints.md`.
 * Returns structured issues; error-level issues fail CI (`cli/lab.ts lint`).
 */
export function lintHintsContent(raw: string, labId = 'lab'): HintsLintIssue[] {
  const levels = parseHintsContent(raw);
  const issues: HintsLintIssue[] = [];

  for (let i = 0; i <= 4; i++) {
    const body = levels[i];
    if (!body || body.trim().length === 0) {
      issues.push({
        level: `L${i}`,
        severity: 'error',
        code: 'missing_level',
        message: `${labId}: hints.md thiếu hoặc rỗng mức L${i}`,
      });
      continue;
    }
    if (FLAG_LEAK_RE.test(body)) {
      issues.push({
        level: `L${i}`,
        severity: 'error',
        code: 'flag_leak',
        message: `${labId}: hints.md mức L${i} chứa chuỗi FLAG{...} cố định`,
      });
    }
  }

  // HNT-047: L2 must be framed as a guiding question rather than a direct answer.
  if (levels[2] && !levels[2].includes('?')) {
    issues.push({
      level: 'L2',
      severity: 'warning',
      code: 'l2_missing_question',
      message: `${labId}: mức L2 nên chứa câu hỏi dẫn (?) thay vì câu trả lời trực tiếp`,
    });
  }

  // HNT-045: L0..L3 must never contain copy-paste exploit payloads.
  for (let i = 0; i <= 3; i++) {
    const body = levels[i];
    if (!body) continue;
    for (const [label, re] of L3_PAYLOAD_PATTERNS) {
      if (re.test(body)) {
        issues.push({
          level: `L${i}`,
          severity: 'error',
          code: 'spoiler_payload',
          message: `${labId}: mức L${i} chứa payload khai thác (${label})`,
        });
      }
    }
  }

  return issues;
}

/** HNT-002: Strictly parse `hints.md` and throw a clear error when any required level is missing. */
export function parseHintsStrict(file: string, labId?: string): string[] {
  const raw = readFileSync(file, 'utf8');
  const levels = parseHintsContent(raw);
  const errors = lintHintsContent(raw, labId ?? file).filter((x) => x.severity === 'error');
  if (errors.length > 0) {
    throw new Error(errors.map((e) => e.message).join('; '));
  }
  return levels;
}

/** Check whether a single line is a meaningful reflection line (not single-char or punctuation spam). */
function isMeaningfulLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length <= 3) return false;
  const compact = trimmed.replace(/\s+/g, '').toLowerCase();
  if (compact.length <= 3) return false;
  const chars = [...compact];
  const uniqueChars = new Set(chars);
  // Reject repeated single-char or 2-char filler like "aaaa", "121212", "....".
  if (uniqueChars.size < 3) return false;
  // Must contain at least 2 distinct word/letter/digit characters.
  const wordChars = compact.match(/[\p{L}\p{N}]/gu) ?? [];
  if (new Set(wordChars).size < 2) return false;
  // Reject lines dominated >= 75% by one repeated character.
  const counts = new Map<string, number>();
  let maxCount = 0;
  for (const ch of chars) {
    const next = (counts.get(ch) ?? 0) + 1;
    counts.set(ch, next);
    if (next > maxCount) maxCount = next;
  }
  if (maxCount / chars.length >= 0.75) return false;
  return true;
}

/**
 * HNT-026 / HNT-028 / HNT-029: Server-side reflection note quality & anti-spam validation.
 *
 * Accepts a note when it is <= 16 KB, non-repetitive, and satisfies EITHER:
 *  - >= 3 distinct meaningful non-repetitive lines, OR
 *  - >= 120 characters of meaningful non-repetitive reflection (>= 15 words, diverse vocabulary).
 */
export function validateNote(
  text: string,
  thresholds: Pick<
    HintThresholds,
    'minNoteLines' | 'minNoteChars' | 'maxNoteBytes'
  > = DEFAULT_HINT_THRESHOLDS,
): NoteValidationResult {
  const byteLen = Buffer.byteLength(text, 'utf8');
  if (byteLen > thresholds.maxNoteBytes) {
    return {
      valid: false,
      code: 'too_large',
      reason: `Reflection note exceeds the ${Math.floor(thresholds.maxNoteBytes / 1024)} KB limit.`,
      distinctLines: 0,
      charCount: text.trim().length,
    };
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return {
      valid: false,
      code: 'empty',
      reason: 'Reflection note cannot be empty.',
      distinctLines: 0,
      charCount: 0,
    };
  }

  const compactAll = trimmed.replace(/\s+/g, '').toLowerCase();
  const allChars = [...compactAll];
  const uniqueAllChars = new Set(allChars);
  const charFreq = new Map<string, number>();
  let maxCharCount = 0;
  for (const ch of allChars) {
    const next = (charFreq.get(ch) ?? 0) + 1;
    charFreq.set(ch, next);
    if (next > maxCharCount) maxCharCount = next;
  }

  // Global anti-spam check: repeated single/pair characters or single char >= 70% of text.
  if (allChars.length >= 4 && (uniqueAllChars.size < 4 || maxCharCount / allChars.length >= 0.7)) {
    return {
      valid: false,
      code: 'repetitive_spam',
      reason:
        'Reflection note contains repeated filler characters. Briefly describe what you observed and tested.',
      distinctLines: 0,
      charCount: trimmed.length,
    };
  }

  // Deduplicate normalized meaningful lines to defeat copy-paste spam of the same line 3x.
  const rawLines = trimmed.split(/\r?\n/);
  const meaningfulNormalized = new Set<string>();
  let totalMeaningfulLines = 0;
  for (const rawLine of rawLines) {
    if (!isMeaningfulLine(rawLine)) continue;
    totalMeaningfulLines += 1;
    const norm = rawLine.trim().toLowerCase().replace(/\s+/g, ' ');
    meaningfulNormalized.add(norm);
  }
  const distinctLines = meaningfulNormalized.size;

  if (totalMeaningfulLines >= thresholds.minNoteLines && distinctLines < thresholds.minNoteLines) {
    return {
      valid: false,
      code: 'repetitive_spam',
      reason:
        'Duplicate reflection lines detected. Include at least 3 distinct observations or tests.',
      distinctLines,
      charCount: trimmed.length,
    };
  }

  if (distinctLines >= thresholds.minNoteLines) {
    return { valid: true, distinctLines, charCount: trimmed.length };
  }

  // Alternative path: single or two-paragraph reflection >= 120 characters with diverse words.
  if (trimmed.length >= thresholds.minNoteChars) {
    const words = trimmed
      .toLowerCase()
      .split(/[\s,.;:!?()[\]{}"'`/\\|-]+/)
      .filter((w) => w.length >= 2);
    const uniqueWords = new Set(words);
    const uniqueRatio = words.length > 0 ? uniqueWords.size / words.length : 0;
    if (
      words.length >= 15 &&
      uniqueWords.size >= 10 &&
      uniqueRatio >= 0.4 &&
      uniqueAllChars.size >= 10 &&
      maxCharCount / allChars.length < 0.45
    ) {
      return { valid: true, distinctLines, charCount: trimmed.length };
    }
    return {
      valid: false,
      code: 'repetitive_spam',
      reason:
        'Reflection note looks repetitive. Clearly describe the requests you tested and what you observed.',
      distinctLines,
      charCount: trimmed.length,
    };
  }

  return {
    valid: false,
    code: 'too_short',
    reason: `Provide at least ${thresholds.minNoteLines} distinct meaningful lines or ${thresholds.minNoteChars} characters describing what you tested.`,
    distinctLines,
    charCount: trimmed.length,
  };
}

export const noteIsValid = (n: string): boolean => validateNote(n).valid;

/** Mức cao nhất đang mở. Quyết định luôn ở server (HNT-016..HNT-024). */
export function unlockedLevel(
  p: Progress,
  validNotes: number,
  now = Date.now(),
  thresholds: HintThresholds = DEFAULT_HINT_THRESHOLDS,
): number {
  let lv = 1;
  const l2 =
    Boolean(p.earlyL2Unlocked) ||
    p.activeMinutes >= thresholds.l2ActiveMinutes ||
    p.wrongSubmits >= thresholds.l2WrongSubmits;
  if (l2) lv = 2;
  if (l2 && validNotes >= 1) lv = 3;
  const writeupWindowMs = thresholds.l4WriteupDays * 86400_000;
  if (p.solvedAt || (p.firstOpenAt && now - p.firstOpenAt >= writeupWindowMs)) lv = 4;
  return lv;
}

/** HNT-033: Trả về lý do chính xác mà mức gợi ý hiện tại được mở. */
export function unlockReason(
  p: Progress,
  validNotes: number,
  now = Date.now(),
  thresholds: HintThresholds = DEFAULT_HINT_THRESHOLDS,
): HintUnlockReason {
  const writeupWindowMs = thresholds.l4WriteupDays * 86400_000;
  if (p.solvedAt) return 'solved';
  if (p.firstOpenAt && now - p.firstOpenAt >= writeupWindowMs) return 'time_elapsed_7d';
  const l2ByTime = p.activeMinutes >= thresholds.l2ActiveMinutes;
  const l2ByWrongs = p.wrongSubmits >= thresholds.l2WrongSubmits;
  const l2ByEarly = Boolean(p.earlyL2Unlocked);
  if ((l2ByTime || l2ByWrongs || l2ByEarly) && validNotes >= 1) return 'valid_note';
  if (l2ByTime) return 'active_time';
  if (l2ByWrongs) return 'wrong_submits';
  if (l2ByEarly) return 'early_unlock';
  return 'default';
}

export function conditions(
  p: Progress,
  validNotes: number,
  thresholds: HintThresholds = DEFAULT_HINT_THRESHOLDS,
) {
  return {
    L2: {
      need: `${thresholds.l2ActiveMinutes} active minutes or ${thresholds.l2WrongSubmits} wrong submissions`,
      have: `${Math.floor(p.activeMinutes)} min, ${p.wrongSubmits} wrong submits`,
    },
    L3: {
      need: `L2 unlocked and a reflection note of ≥${thresholds.minNoteLines} lines (or ≥${thresholds.minNoteChars} chars) describing what you tried`,
      have: `${validNotes} valid ${validNotes === 1 ? 'note' : 'notes'}`,
    },
    L4: {
      need: `solve the lab, or wait ${thresholds.l4WriteupDays} days from first opening it`,
      have: p.solvedAt ? 'solved' : 'not solved yet',
    },
  };
}

/** Cộng thời gian hoạt động; khoảng nghỉ >5 phút không tính (HNT-010 / HNT-012). */
export function touch(p: Progress, now = Date.now()): Progress {
  const gap = p.lastActivityAt ? Math.min(Math.max(0, now - p.lastActivityAt), 5 * 60_000) : 0;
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
