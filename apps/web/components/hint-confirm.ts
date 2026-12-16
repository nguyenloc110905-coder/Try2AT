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
  1: 'Gợi ý mức L1 chỉ ra vùng cần quan sát trước trong ứng dụng để bạn thu hẹp phạm vi tìm hiểu.',
  2: 'Gợi ý mức L2 đặt ra các câu hỏi dẫn hướng giúp bạn tự kiểm chứng giả thuyết về hành vi hệ thống.',
  3: 'Gợi ý mức L3 nêu hướng tiếp cận kỹ thuật và tài liệu tham khảo liên quan dựa trên những gì bạn đã thử.',
};

const RECORDING_NOTICE =
  'Lượt mở gợi ý được ghi nhận vào hành trình học để bạn và giảng viên theo dõi tiến độ. Dùng gợi ý khi cần là bình thường.';

/** Kiểm tra mức gợi ý có cần hộp thoại xác nhận cố ý hay không (L1–L3). */
export function isConfirmableHintLevel(level: number): level is ConfirmableHintLevel {
  return level === 1 || level === 2 || level === 3;
}

/** Đếm số dòng ghi chú có nội dung (đồng bộ với tiêu chí phía server: > 3 ký tự sau trim). */
export function countValidNoteLines(note: string): number {
  return note.split('\n').filter((line) => line.trim().length >= MIN_NOTE_LINE_LENGTH).length;
}

/** Kiểm tra ghi chú đã đủ tối thiểu 3 dòng có nội dung để mở L3 chưa. */
export function hasEnoughNoteLinesForL3(note: string): boolean {
  return countValidNoteLines(note) >= MIN_NOTE_LINES_FOR_L3;
}

/** Trả về nội dung trung tính, rõ ràng cho hộp thoại xác nhận mở gợi ý L1–L3. */
export function getHintConfirmCopy(level: ConfirmableHintLevel): HintConfirmCopy {
  return {
    level,
    title: `Mở gợi ý mức L${level}?`,
    description: HINT_DESCRIPTIONS[level],
    recordingNotice: RECORDING_NOTICE,
    confirmLabel: `Mở gợi ý mức L${level}`,
    cancelLabel: 'Để sau',
    requiresNote: level === 3,
  };
}

/**
 * Kiểm tra điều kiện cho phép xác nhận mở gợi ý.
 * Riêng mức L3 yêu cầu đã có ghi chú hợp lệ trên hệ thống hoặc ghi chú hiện tại đủ ít nhất 3 dòng.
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
    requirementMessage: `Để mở gợi ý mức L3, cần ghi chú tối thiểu ${MIN_NOTE_LINES_FOR_L3} dòng có nội dung về những gì bạn đã thử (hiện có ${validNoteLines}/${MIN_NOTE_LINES_FOR_L3} dòng).`,
  };
}
