import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHealthReportUrl,
  filterFailingLabs,
  formatFailedDuration,
  formatFailedStep,
  formatRelativeDuration,
  isExternalUrl,
  normalizeHealthResponse,
  summarizeHealthError,
  type LabHealthRecord,
} from './admin-health';

const SAMPLE: readonly LabHealthRecord[] = [
  {
    labId: 'ch01-orders-idor',
    title: 'Đơn hàng của người khác',
    ok: true,
    failedSince: null,
    checkedAt: '2026-12-16T09:00:00Z',
    reportUrl: '/admin/labs/health#ch01-orders-idor',
  },
  {
    labId: 'ch03-stored-xss',
    title: 'Bình luận chèn kịch bản',
    ok: false,
    failedStep: 'negative',
    error: 'negative: vẫn lấy được flag khi bỏ qua bước khai thác',
    failedSince: '2026-12-16T08:00:00Z',
    checkedAt: '2026-12-16T09:00:00Z',
    reportUrl: '/admin/labs/health#ch03-stored-xss',
  },
  {
    labId: 'ch02-login-sqli',
    title: 'Đăng nhập bỏ qua mật khẩu',
    ok: false,
    failedStep: 'intended',
    error: 'intended: không thu được flag từ phản hồi',
    failedSince: '2026-12-16T06:00:00Z',
    checkedAt: '2026-12-16T09:00:00Z',
    reportUrl: 'https://ci.example.test/runs/42',
  },
  {
    labId: 'ch04-ssrf-meta',
    ok: false,
    failedStep: 'intended',
    failedSince: null,
    checkedAt: null,
  },
];

test('filterFailingLabs: chỉ giữ lab hỏng và sắp xếp lab hỏng lâu nhất lên đầu', () => {
  const failing = filterFailingLabs(SAMPLE);
  assert.deepEqual(
    failing.map((item) => item.labId),
    ['ch02-login-sqli', 'ch03-stored-xss', 'ch04-ssrf-meta'],
  );
  // Không thay đổi mảng đầu vào.
  assert.equal(SAMPLE.length, 4);
});

test('formatRelativeDuration & formatFailedDuration: hiển thị giờ địa phương và thời lượng tiếng Việt', () => {
  const now = Date.parse('2026-12-16T10:00:00Z');

  assert.equal(formatRelativeDuration(null, now), 'chưa rõ thời lượng');
  assert.equal(formatRelativeDuration('not-a-date', now), 'chưa rõ thời lượng');
  assert.equal(formatRelativeDuration('2026-12-16T09:59:40Z', now), 'vừa mới');
  assert.equal(formatRelativeDuration('2026-12-16T10:05:00Z', now), 'vừa mới');
  assert.equal(formatRelativeDuration('2026-12-16T09:15:00Z', now), '45 phút trước');
  assert.equal(formatRelativeDuration('2026-12-16T07:00:00Z', now), '3 giờ trước');
  assert.equal(formatRelativeDuration('2026-12-14T07:00:00Z', now), '2 ngày trước');

  assert.equal(formatFailedDuration(null, now), 'Chưa rõ thời điểm');
  assert.equal(formatFailedDuration('invalid', now), 'Chưa rõ thời điểm');

  const formatted = formatFailedDuration('2026-12-16T07:00:00Z', now);
  assert.ok(
    formatted.includes('(3 giờ trước)'),
    `mong đợi có khoảng thời gian tương đối: ${formatted}`,
  );
  assert.ok(formatted.includes('2026'), `mong đợi có thời điểm địa phương: ${formatted}`);
});

test('buildHealthReportUrl: chấp nhận đường dẫn nội bộ / https hợp lệ và chặn javascript: hay open redirect', () => {
  assert.equal(buildHealthReportUrl('ch01-orders-idor'), '/admin/labs/health#ch01-orders-idor');
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', '/admin/verify#ch01-orders-idor'),
    '/admin/verify#ch01-orders-idor',
  );
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', 'https://ci.example.test/reports/123'),
    'https://ci.example.test/reports/123',
  );

  // Chặn các URL nguy hiểm hoặc không an toàn.
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', 'javascript:alert(1)'),
    '/admin/labs/health#ch01-orders-idor',
  );
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', '  JaVaScRiPt:void(0) '),
    '/admin/labs/health#ch01-orders-idor',
  );
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', 'data:text/html,<script>alert(1)</script>'),
    '/admin/labs/health#ch01-orders-idor',
  );
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', 'http://insecure.example.test/report'),
    '/admin/labs/health#ch01-orders-idor',
  );
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', '//evil.example.test/phish'),
    '/admin/labs/health#ch01-orders-idor',
  );
  assert.equal(
    buildHealthReportUrl('ch01-orders-idor', '/admin/labs\n/evil'),
    '/admin/labs/health#ch01-orders-idor',
  );

  assert.equal(isExternalUrl('https://ci.example.test/run/1'), true);
  assert.equal(isExternalUrl('/admin/labs/health#ch01'), false);
});

test('normalizeHealthResponse: hỗ trợ mảng chuẩn và định dạng map data/health.json', () => {
  const fromHealthMap = normalizeHealthResponse({
    'ch01-orders-idor': {
      ok: true,
      ms: 420,
      at: '2026-12-16T09:00:00Z',
    },
    'ch02-login-sqli': {
      ok: false,
      ms: 910,
      failed: 'intended',
      error: 'AssertionError: thiếu flag',
      at: '2026-12-16T09:05:00Z',
    },
  });

  assert.equal(fromHealthMap.length, 2);
  const failing = filterFailingLabs(fromHealthMap);
  assert.equal(failing.length, 1);
  assert.equal(failing[0]?.labId, 'ch02-login-sqli');
  assert.equal(failing[0]?.failedStep, 'intended');
  assert.equal(failing[0]?.failedSince, '2026-12-16T09:05:00Z');
  assert.equal(failing[0]?.error, 'AssertionError: thiếu flag');

  const fromWrapped = normalizeHealthResponse({ labs: SAMPLE });
  assert.equal(fromWrapped.length, 4);

  assert.deepEqual(normalizeHealthResponse(null), []);
  assert.deepEqual(normalizeHealthResponse('invalid'), []);
});

test('formatFailedStep & summarizeHealthError: định dạng bước lỗi và rút gọn thông báo dài', () => {
  assert.equal(formatFailedStep('intended'), 'Bước intended');
  assert.equal(formatFailedStep('negative'), 'Bước negative');
  assert.equal(formatFailedStep('seed'), 'Bước seed');
  assert.equal(formatFailedStep('   '), null);

  assert.equal(summarizeHealthError('  lỗi   nhiều\ndòng  '), 'lỗi nhiều dòng');
  assert.equal(summarizeHealthError('   '), null);
  const longText = 'a'.repeat(200);
  const summarized = summarizeHealthError(longText, 20);
  assert.ok(summarized !== null);
  assert.equal(summarized.length, 20);
  assert.ok(summarized.endsWith('…'));
});
