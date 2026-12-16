import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ROLE_LABELS,
  UI_LABELS,
  UI_MESSAGES,
  findCopyViolations,
  formatRoleLabel,
  formatThreePartError,
  isGenericButtonLabel,
} from './ux-copy';

test('UXP-050 (§7.7): ánh xạ nhãn vai trò chuẩn sang Người học và Giảng viên', () => {
  assert.equal(formatRoleLabel('student'), 'Người học');
  assert.equal(formatRoleLabel('staff'), 'Giảng viên');
  for (const label of Object.values(ROLE_LABELS)) {
    assert.deepEqual(findCopyViolations(label), []);
  }
});

test('UXP-050 (§7.3 & §7.7): phát hiện dấu chấm than và thuật ngữ cấm', () => {
  const exclamation = findCopyViolations('Chính xác! Đã giải xong.');
  assert.equal(exclamation.length, 1);
  assert.equal(exclamation[0]?.rule, '§7.3-no-exclamation');

  const forbidden = findCopyViolations('Học viên hỏi admin về bài lab và đáp án.');
  const matchedTerms = forbidden.map((v) => v.match);
  assert.ok(matchedTerms.includes('học viên'));
  assert.ok(matchedTerms.includes('admin'));
  assert.ok(matchedTerms.includes('bài lab'));
  assert.ok(matchedTerms.includes('đáp án'));
});

test('UXP-050 (§7.4): phát hiện nhãn nút chung chung và đảm bảo UI_LABELS dùng động từ cụ thể', () => {
  assert.equal(isGenericButtonLabel('OK'), true);
  assert.equal(isGenericButtonLabel('Xác nhận'), true);
  assert.equal(isGenericButtonLabel('Tiếp tục'), true);
  assert.equal(isGenericButtonLabel('Nộp'), true);
  assert.equal(isGenericButtonLabel('Huỷ'), true);
  assert.equal(isGenericButtonLabel('Bấm vào đây'), true);

  assert.equal(isGenericButtonLabel('Nộp flag'), false);
  assert.equal(isGenericButtonLabel('Mở lab'), false);
  assert.equal(isGenericButtonLabel('Không xoá'), false);

  for (const [key, label] of Object.entries(UI_LABELS)) {
    assert.equal(
      isGenericButtonLabel(label),
      false,
      `UI_LABELS.${key} dùng nhãn chung chung: ${label}`,
    );
    assert.deepEqual(
      findCopyViolations(label),
      [],
      `UI_LABELS.${key} vi phạm quy ước chữ §7: ${label}`,
    );
  }
});

test('UXP-050 (§7.3 & §7.5): toàn bộ thông báo UI_MESSAGES tuân thủ không dấu chấm than và thuật ngữ §7.7', () => {
  for (const [key, message] of Object.entries(UI_MESSAGES)) {
    assert.deepEqual(
      findCopyViolations(message),
      [],
      `UI_MESSAGES.${key} vi phạm quy ước chữ §7: ${message}`,
    );
  }
});

test('UXP-050 (§7.3): formatThreePartError ghép gọn các phần có nội dung', () => {
  assert.equal(
    formatThreePartError('Không tải được lab.', 'Kết nối gián đoạn.', 'Hãy thử lại.'),
    'Không tải được lab. Kết nối gián đoạn. Hãy thử lại.',
  );
  assert.equal(
    formatThreePartError('Chưa nhập flag.', undefined, 'Hãy dán chuỗi flag rồi nộp lại.'),
    'Chưa nhập flag. Hãy dán chuỗi flag rồi nộp lại.',
  );
});
