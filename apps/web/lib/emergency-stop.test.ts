import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from './api';
import {
  EMERGENCY_STOP_CONFIRM_PHRASE,
  EMERGENCY_STOP_CONSEQUENCES,
  EMERGENCY_STOP_REASON_MAX_LENGTH,
  buildEmergencyStopPayload,
  canConfirmEmergencyStop,
  canProceedToStepTwo,
  createInitialEmergencyStopState,
  formatEmergencyStopError,
  formatEmergencyStopSuccess,
  isConfirmationPhraseMatch,
} from './emergency-stop';

test('ADM-041: danh sách hệ quả nêu đủ tác động dừng lab và bảo toàn tiến độ trên portal', () => {
  assert.ok(EMERGENCY_STOP_CONSEQUENCES.length >= 4);
  const combined = EMERGENCY_STOP_CONSEQUENCES.join(' ').toLowerCase();
  assert.match(combined, /instance lab/);
  assert.match(combined, /chưa lưu/);
  assert.match(combined, /không thể mở lab mới/);
  assert.match(combined, /tiến độ.*giữ nguyên/);
});

test('ADM-041: canProceedToStepTwo chỉ trả true khi đã tích xác nhận hệ quả', () => {
  assert.equal(canProceedToStepTwo(false), false);
  assert.equal(canProceedToStepTwo(true), true);
});

test('ADM-041: isConfirmationPhraseMatch yêu cầu gõ đúng cụm từ chữ in hoa', () => {
  assert.equal(isConfirmationPhraseMatch(EMERGENCY_STOP_CONFIRM_PHRASE), true);
  assert.equal(isConfirmationPhraseMatch(`  ${EMERGENCY_STOP_CONFIRM_PHRASE}  `), true);
  assert.equal(isConfirmationPhraseMatch(EMERGENCY_STOP_CONFIRM_PHRASE.toLowerCase()), false);
  assert.equal(isConfirmationPhraseMatch('TAT TOAN BO'), false);
  assert.equal(isConfirmationPhraseMatch(''), false);
});

test('ADM-041: canConfirmEmergencyStop bắt buộc đủ bước hai, đã xác nhận hệ quả và đúng cụm từ', () => {
  assert.equal(canConfirmEmergencyStop(1, EMERGENCY_STOP_CONFIRM_PHRASE, true), false);
  assert.equal(canConfirmEmergencyStop(2, EMERGENCY_STOP_CONFIRM_PHRASE, false), false);
  assert.equal(canConfirmEmergencyStop(2, '', true), false);
  assert.equal(canConfirmEmergencyStop(2, 'tat toan bo lab', true), false);
  assert.equal(canConfirmEmergencyStop(2, EMERGENCY_STOP_CONFIRM_PHRASE, true), true);
  assert.equal(canConfirmEmergencyStop(2, ` ${EMERGENCY_STOP_CONFIRM_PHRASE} `, true), true);
});

test('ADM-041: createInitialEmergencyStopState đưa hộp thoại về trạng thái đóng ở bước một', () => {
  assert.deepEqual(createInitialEmergencyStopState(), {
    open: false,
    step: 1,
    acknowledged: false,
    phrase: '',
    reason: '',
  });
});

test('ADM-041: buildEmergencyStopPayload bỏ qua lý do rỗng và cắt gọn lý do hợp lệ', () => {
  assert.deepEqual(buildEmergencyStopPayload('   '), {
    confirmation: EMERGENCY_STOP_CONFIRM_PHRASE,
  });
  assert.deepEqual(buildEmergencyStopPayload('  Bảo trì khẩn cấp  '), {
    confirmation: EMERGENCY_STOP_CONFIRM_PHRASE,
    reason: 'Bảo trì khẩn cấp',
  });

  const longReason = 'a'.repeat(EMERGENCY_STOP_REASON_MAX_LENGTH + 50);
  const payload = buildEmergencyStopPayload(longReason);
  assert.equal(payload.reason?.length, EMERGENCY_STOP_REASON_MAX_LENGTH);
});

test('ADM-041: formatEmergencyStopSuccess hiển thị số instance đã dừng và không dùng dấu chấm than', () => {
  const zeroMsg = formatEmergencyStopSuccess({ ok: true, stoppedCount: 0 });
  assert.match(zeroMsg, /không có instance lab nào đang chạy/i);
  assert.equal(zeroMsg.includes('!'), false);

  const someMsg = formatEmergencyStopSuccess({
    ok: true,
    stoppedCount: 12,
    stoppedAt: Date.UTC(2026, 11, 16, 10, 0, 0),
  });
  assert.match(someMsg, /12 instance lab/);
  assert.match(someMsg, /Thời điểm ghi nhận:/);
  assert.equal(someMsg.includes('!'), false);
});

test('ADM-041: formatEmergencyStopError chuẩn ba phần trung tính và không có dấu chấm than', () => {
  const cases: unknown[] = [
    new ApiError(0, 'Không kết nối được tới máy chủ.'),
    new ApiError(401, 'unauthenticated'),
    new ApiError(403, 'forbidden'),
    new ApiError(404, 'not found'),
    new ApiError(429, 'rate limited'),
    new ApiError(500, 'internal error'),
    new ApiError(400, 'Thiếu xác nhận!'),
    new Error('unexpected failure!'),
    'unknown error',
  ];

  for (const err of cases) {
    const msg = formatEmergencyStopError(err);
    assert.equal(msg.includes('!'), false, `Không được chứa dấu chấm than: ${msg}`);
    assert.equal(msg.toLowerCase().includes('chúng tôi'), false, `Không xưng chúng tôi: ${msg}`);
    const sentences = msg
      .split('.')
      .map((s) => s.trim())
      .filter(Boolean);
    assert.ok(sentences.length >= 3, `Cần đủ 3 phần thông báo lỗi: ${msg}`);
  }
});
