import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type ConfirmableHintLevel,
  MIN_NOTE_LINES_FOR_L3,
  countValidNoteLines,
  evaluateHintConfirmReadiness,
  getHintConfirmCopy,
  hasEnoughNoteLinesForL3,
  isConfirmableHintLevel,
} from './hint-confirm.ts';

const LEVELS: readonly ConfirmableHintLevel[] = [1, 2, 3];

const JUDGMENTAL_PATTERNS: readonly RegExp[] = [
  /lười/i,
  /kém/i,
  /yếu/i,
  /bỏ cuộc/i,
  /thất bại/i,
  /phạt/i,
  /trừ điểm/i,
  /đáng tiếc/i,
  /xấu hổ/i,
  /đừng mở/i,
  /cảnh báo/i,
  /gian lận/i,
  /ngại/i,
];

test('UXP-022: chỉ các mức L1–L3 nằm trong nhóm cần xác nhận cố ý', () => {
  assert.equal(isConfirmableHintLevel(0), false);
  assert.equal(isConfirmableHintLevel(1), true);
  assert.equal(isConfirmableHintLevel(2), true);
  assert.equal(isConfirmableHintLevel(3), true);
  assert.equal(isConfirmableHintLevel(4), false);
  assert.equal(isConfirmableHintLevel(-1), false);
});

test('UXP-022: mỗi mức L1–L3 có tiêu đề, mô tả riêng, ghi nhận hành trình học và nhãn nút rõ ràng', () => {
  const descriptions = new Set<string>();
  for (const level of LEVELS) {
    const copy = getHintConfirmCopy(level);
    assert.equal(copy.level, level);
    assert.equal(copy.title, `Mở gợi ý mức L${level}?`);
    assert.equal(copy.confirmLabel, `Mở gợi ý mức L${level}`);
    assert.equal(copy.cancelLabel, 'Để sau');
    assert.equal(copy.requiresNote, level === 3);
    assert.ok(copy.description.includes(`L${level}`), `mô tả mức L${level} cần nêu rõ mức`);
    assert.ok(
      copy.recordingNotice.includes('ghi nhận') && copy.recordingNotice.includes('hành trình học'),
      'cần nêu trung tính việc ghi nhận vào hành trình học',
    );
    descriptions.add(copy.description);
  }
  assert.equal(descriptions.size, 3, 'mỗi mức L1–L3 cần có mô tả khác nhau');
});

test('UXP-022: điều kiện mở L3 yêu cầu tối thiểu 3 dòng ghi chú có nội dung', () => {
  assert.equal(MIN_NOTE_LINES_FOR_L3, 3);
  assert.equal(countValidNoteLines(''), 0);
  assert.equal(countValidNoteLines('a\nbb\nccc\n   \n'), 0);
  assert.equal(countValidNoteLines('Đã thử A\nKết quả B'), 2);
  assert.equal(hasEnoughNoteLinesForL3('Đã thử A\nKết quả B'), false);
  assert.equal(
    hasEnoughNoteLinesForL3(
      'Đã thử thay đổi tham số id\n   \nabc\nKết quả trả về 403\nGiả thuyết: cần kiểm tra cookie',
    ),
    true,
  );

  const l1 = evaluateHintConfirmReadiness(1, { note: '' });
  assert.equal(l1.canConfirm, true);
  assert.equal(l1.requirementMessage, null);

  const l2 = evaluateHintConfirmReadiness(2, { note: '' });
  assert.equal(l2.canConfirm, true);
  assert.equal(l2.requirementMessage, null);

  const l3NotReady = evaluateHintConfirmReadiness(3, { note: 'Đã thử A\nKết quả B' });
  assert.equal(l3NotReady.canConfirm, false);
  assert.equal(l3NotReady.validNoteLines, 2);
  assert.equal(l3NotReady.missingNoteLines, 1);
  assert.ok(l3NotReady.requirementMessage?.includes('3 dòng'));

  const l3ReadyByNote = evaluateHintConfirmReadiness(3, {
    note: 'Đã thử A trên API\nKết quả trả về 200\nTôi nghĩ lỗi nằm ở kiểm tra quyền',
  });
  assert.equal(l3ReadyByNote.canConfirm, true);
  assert.equal(l3ReadyByNote.validNoteLines, 3);
  assert.equal(l3ReadyByNote.missingNoteLines, 0);
  assert.equal(l3ReadyByNote.requirementMessage, null);

  const l3ReadyBySaved = evaluateHintConfirmReadiness(3, { hasValidSavedNote: true });
  assert.equal(l3ReadyBySaved.canConfirm, true);
  assert.equal(l3ReadyBySaved.requirementMessage, null);
});

test('UXP-022: toàn bộ thông điệp trung tính, không dùng ngôn ngữ phán xét hay dấu chấm than', () => {
  const texts: string[] = [];
  for (const level of LEVELS) {
    const copy = getHintConfirmCopy(level);
    texts.push(
      copy.title,
      copy.description,
      copy.recordingNotice,
      copy.confirmLabel,
      copy.cancelLabel,
    );
  }
  const l3Blocked = evaluateHintConfirmReadiness(3, { note: 'Một dòng duy nhất' });
  if (l3Blocked.requirementMessage) {
    texts.push(l3Blocked.requirementMessage);
  }

  for (const text of texts) {
    assert.equal(text.includes('!'), false, `không dùng dấu chấm than trong: ${text}`);
    for (const pattern of JUDGMENTAL_PATTERNS) {
      assert.equal(
        pattern.test(text),
        false,
        `không dùng từ ngữ phán xét (${pattern}) trong: ${text}`,
      );
    }
  }
});
