export type ConfirmableHintLevel = 1 | 2 | 3;

export interface HintConfirmCopy {
  level: ConfirmableHintLevel;
  title: string;
  description: string;
  recordingNotice: string;
  confirmLabel: string;
  cancelLabel: string;
  requiresNote: boolean;
}

export interface HintConfirmReadiness {
  canConfirm: boolean;
  validNoteLines: number;
  missingNoteLines: number;
  requirementMessage: string | null;
}

export const MIN_NOTE_LINES_FOR_L3 = 3;
export const MIN_NOTE_LINE_LENGTH = 4;

const HINT_DESCRIPTIONS: Record<ConfirmableHintLevel, string> = {
  1: 'Level L1 hint points you to the area of the application to inspect first so you can narrow down your investigation.',
  2: 'Level L2 hint provides guiding questions to help you test your own hypotheses about server behavior.',
  3: 'Level L3 hint outlines the relevant technique and reference documentation based on what you have already tried.',
};

const RECORDING_NOTICE =
  'Hint unlocks are recorded in your learning timeline so you and your instructor can track progress. Using hints when stuck is completely normal.';

/** Checks whether a hint level requires deliberate confirmation before unlocking (L1-L3). */
export function isConfirmableHintLevel(level: number): level is ConfirmableHintLevel {
  return level === 1 || level === 2 || level === 3;
}

/** Counts non-empty note lines matching server criteria (>= 4 chars after trim). */
export function countValidNoteLines(note: string): number {
  return note.split('\n').filter((line) => line.trim().length >= MIN_NOTE_LINE_LENGTH).length;
}

/** Checks whether a reflection note meets the minimum 3-line requirement to unlock L3. */
export function hasEnoughNoteLinesForL3(note: string): boolean {
  return countValidNoteLines(note) >= MIN_NOTE_LINES_FOR_L3;
}

/** Returns calm, neutral copy for the deliberate hint-unlock confirmation dialog (L1-L3). */
export function getHintConfirmCopy(level: ConfirmableHintLevel): HintConfirmCopy {
  return {
    level,
    title: `Unlock Level L${level} hint?`,
    description: HINT_DESCRIPTIONS[level],
    recordingNotice: RECORDING_NOTICE,
    confirmLabel: `Unlock Level L${level} hint`,
    cancelLabel: 'Not now',
    requiresNote: level === 3,
  };
}

/**
 * Evaluates whether the learner can confirm unlocking a hint level.
 * Level L3 requires either an already-saved valid note or at least 3 valid lines in the current draft.
 */
export function evaluateHintConfirmReadiness(
  level: ConfirmableHintLevel,
  options?: { note?: string; hasValidSavedNote?: boolean },
): HintConfirmReadiness {
  if (level !== 3) {
    return {
      canConfirm: true,
      validNoteLines: 0,
      missingNoteLines: 0,
      requirementMessage: null,
    };
  }

  if (options?.hasValidSavedNote) {
    return {
      canConfirm: true,
      validNoteLines: MIN_NOTE_LINES_FOR_L3,
      missingNoteLines: 0,
      requirementMessage: null,
    };
  }

  const validNoteLines = countValidNoteLines(options?.note ?? '');
  const missingNoteLines = Math.max(0, MIN_NOTE_LINES_FOR_L3 - validNoteLines);
  if (missingNoteLines === 0) {
    return {
      canConfirm: true,
      validNoteLines,
      missingNoteLines: 0,
      requirementMessage: null,
    };
  }

  return {
    canConfirm: false,
    validNoteLines,
    missingNoteLines,
    requirementMessage: `To unlock the L3 hint, write at least ${MIN_NOTE_LINES_FOR_L3} lines describing what you have tried (${validNoteLines}/${MIN_NOTE_LINES_FOR_L3} lines so far).`,
  };
}
