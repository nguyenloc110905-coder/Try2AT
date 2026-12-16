import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterVerifyRows,
  formatFailingDuration,
  summarizeVerifyRows,
  type VerifyLabRow,
} from './lib/verify-status';

const SAMPLE: VerifyLabRow[] = [
  {
    labId: 'ch01-orders-idor',
    title: 'Đơn hàng của người khác',
    chapter: 1,
    status: 'pass',
    intendedOk: true,
    negativeOk: true,
    lastCheckedAt: '2026-12-16T08:00:00Z',
    failingSince: null,
  },
  {
    labId: 'ch02-login-sqli',
    title: 'Đăng nhập bỏ qua mật khẩu',
    chapter: 2,
    status: 'fail',
    intendedOk: false,
    negativeOk: true,
    lastCheckedAt: '2026-12-16T09:00:00Z',
    failingSince: '2026-12-16T07:00:00Z',
    lastError: 'intended: không thu được flag',
  },
  {
    labId: 'ch03-stored-xss',
    title: 'Bình luận chèn kịch bản',
    chapter: 3,
    status: 'unknown',
    intendedOk: null,
    negativeOk: null,
    lastCheckedAt: null,
    failingSince: null,
  },
];

test('summarizeVerifyRows: đếm đúng xanh/đỏ/chưa kiểm và lần chạy gần nhất', () => {
  const s = summarizeVerifyRows(SAMPLE);
  assert.deepEqual(s, {
    total: 3,
    passed: 1,
    failed: 1,
    unknown: 1,
    latestRunAt: '2026-12-16T09:00:00Z',
  });
});

test('filterVerifyRows: luôn đẩy lab đỏ lên đầu và lọc chính xác theo trạng thái/từ khoá', () => {
  const all = filterVerifyRows(SAMPLE, 'all', '');
  assert.deepEqual(
    all.map((r) => r.labId),
    ['ch02-login-sqli', 'ch03-stored-xss', 'ch01-orders-idor'],
  );

  const onlyFail = filterVerifyRows(SAMPLE, 'fail', 'sqli');
  assert.equal(onlyFail.length, 1);
  assert.equal(onlyFail[0].labId, 'ch02-login-sqli');
});

test('formatFailingDuration: định dạng phút, giờ, ngày rõ ràng', () => {
  const now = Date.parse('2026-12-16T10:00:00Z');
  assert.equal(formatFailingDuration(null, now), '—');
  assert.equal(formatFailingDuration('2026-12-16T09:59:45Z', now), 'vừa mới');
  assert.equal(formatFailingDuration('2026-12-16T09:30:00Z', now), '30 phút');
  assert.equal(formatFailingDuration('2026-12-16T07:00:00Z', now), '3 giờ');
  assert.equal(formatFailingDuration('2026-12-14T07:00:00Z', now), '2 ngày');
});
