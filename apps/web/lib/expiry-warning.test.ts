import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LAB_SESSION_MS,
  EXPIRY_EXPIRED_MESSAGE,
  EXPIRY_WARNING_MESSAGE,
  EXPIRY_WARNING_THRESHOLD_SEC,
  evaluateExpiryWarning,
  formatRemainingTime,
  getRemainingSeconds,
  resolveSessionExpiryMs,
} from './expiry-warning.ts';

test('UXP-014: ngưỡng cảnh báo đúng 300 giây (năm phút)', () => {
  assert.equal(EXPIRY_WARNING_THRESHOLD_SEC, 300);

  const above = evaluateExpiryWarning(301, false);
  assert.deepEqual(above, {
    shouldWarn: false,
    phase: 'ok',
    message: null,
  });

  const atThreshold = evaluateExpiryWarning(300, false);
  assert.deepEqual(atThreshold, {
    shouldWarn: true,
    phase: 'warning',
    message: EXPIRY_WARNING_MESSAGE,
  });
});

test('UXP-014: chỉ kích hoạt cảnh báo nhẹ nhàng đúng một lần khi còn <= 300 giây', () => {
  const first = evaluateExpiryWarning(300, false);
  assert.equal(first.shouldWarn, true);
  assert.equal(first.phase, 'warning');

  const second = evaluateExpiryWarning(299, true);
  assert.equal(second.shouldWarn, false);
  assert.equal(second.phase, 'warning');
  assert.equal(second.message, EXPIRY_WARNING_MESSAGE);

  const nearEnd = evaluateExpiryWarning(1, true);
  assert.equal(nearEnd.shouldWarn, false);
  assert.equal(nearEnd.phase, 'warning');
});

test('UXP-014: nội dung thông báo giữ giọng bình tĩnh, không có dấu chấm than', () => {
  assert.equal(
    EXPIRY_WARNING_MESSAGE,
    'Phiên lab còn dưới năm phút. Bạn có thể gia hạn hoặc lưu lại ghi chú đang làm.',
  );
  assert.equal(EXPIRY_WARNING_MESSAGE.includes('!'), false);
  assert.equal(EXPIRY_EXPIRED_MESSAGE.includes('!'), false);
});

test('UXP-014: chuyển trạng thái tuần tự ok -> warning -> expired và chỉ báo một lần', () => {
  const samples = [600, 301, 300, 180, 30, 1, 0, -5];
  const phases: string[] = [];
  let alreadyWarned = false;
  let warnTriggerCount = 0;

  for (const remainingSec of samples) {
    const state = evaluateExpiryWarning(remainingSec, alreadyWarned);
    phases.push(state.phase);
    if (state.shouldWarn) {
      warnTriggerCount += 1;
      alreadyWarned = true;
    }
  }

  assert.deepEqual(phases, [
    'ok',
    'ok',
    'warning',
    'warning',
    'warning',
    'warning',
    'expired',
    'expired',
  ]);
  assert.equal(warnTriggerCount, 1);

  const expired = evaluateExpiryWarning(0, alreadyWarned);
  assert.deepEqual(expired, {
    shouldWarn: false,
    phase: 'expired',
    message: EXPIRY_EXPIRED_MESSAGE,
  });
});

test('UXP-014: hàm phụ trợ xử lý thời gian còn lại và mốc expiresAt an toàn', () => {
  const now = 1_700_000_000_000;
  assert.equal(getRemainingSeconds(now + 300_000, now), 300);
  assert.equal(getRemainingSeconds(now - 5_000, now), 0);
  assert.equal(formatRemainingTime(300), '05:00');
  assert.equal(formatRemainingTime(65), '01:05');
  assert.equal(formatRemainingTime(-10), '00:00');

  assert.equal(resolveSessionExpiryMs(now + 60_000, now), now + 60_000);
  assert.equal(
    resolveSessionExpiryMs('2026-12-17T00:00:00.000Z', now),
    Date.parse('2026-12-17T00:00:00.000Z'),
  );
  assert.equal(resolveSessionExpiryMs(undefined, now), now + DEFAULT_LAB_SESSION_MS);

  const invalid = evaluateExpiryWarning(Number.NaN, false);
  assert.deepEqual(invalid, { shouldWarn: false, phase: 'ok', message: null });
});
