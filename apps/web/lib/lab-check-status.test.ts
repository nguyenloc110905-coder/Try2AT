import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterLabChecks,
  formatDurationMs,
  formatLabCheckError,
  formatLastCheckedAt,
  getHealthDisplay,
  getStepDisplay,
  normalizeLabChecks,
  summarizeLabChecks,
} from './lab-check-status.ts';

test('ADM-031: normalizeLabChecks chuẩn hoá map kiểu health.json và sắp xếp lab hỏng lên đầu', () => {
  const payload = {
    'ch01-orders-idor': {
      ok: true,
      ms: 420,
      at: '2026-12-16T08:00:00.000Z',
    },
    'ch02-ssrf-webhook': {
      ok: false,
      ms: 815.6,
      failed: 'negative',
      error: 'tenant B đọc được dữ liệu tenant A',
      at: '2026-12-16T09:30:00.000Z',
    },
    'ch03-xss-stored': {
      ok: false,
      ms: 150,
      failed: 'intended',
      error: 'không lấy được flag',
      at: '2026-12-16T09:00:00.000Z',
    },
    'ch04-unverified': {},
  };

  const items = normalizeLabChecks(payload);
  assert.equal(items.length, 4);

  // Hỏng lên trước, rồi Chưa kiểm, cuối cùng Đạt.
  assert.deepEqual(
    items.map((x) => [x.labId, x.status]),
    [
      ['ch02-ssrf-webhook', 'failed'],
      ['ch03-xss-stored', 'failed'],
      ['ch04-unverified', 'unknown'],
      ['ch01-orders-idor', 'passed'],
    ],
  );

  const negativeFail = items[0]!;
  assert.equal(negativeFail.durationMs, 816);
  assert.equal(negativeFail.failedStep, 'negative');
  assert.deepEqual(negativeFail.steps, { intended: 'passed', negative: 'failed' });
  assert.equal(negativeFail.error, 'tenant B đọc được dữ liệu tenant A');
  assert.equal(negativeFail.lastCheckedAt, Date.parse('2026-12-16T09:30:00.000Z'));

  const intendedFail = items[1]!;
  assert.equal(intendedFail.failedStep, 'intended');
  assert.deepEqual(intendedFail.steps, { intended: 'failed', negative: 'skipped' });

  const unknownItem = items[2]!;
  assert.equal(unknownItem.lastCheckedAt, null);
  assert.equal(unknownItem.durationMs, null);
  assert.deepEqual(unknownItem.steps, { intended: 'unknown', negative: 'unknown' });

  const passedItem = items[3]!;
  assert.deepEqual(passedItem.steps, { intended: 'passed', negative: 'passed' });
  assert.equal(passedItem.failedStep, null);
  assert.equal(passedItem.error, null);
});

test('ADM-031: normalizeLabChecks hỗ trợ mảng bọc trong data.items và steps tường minh', () => {
  const payload = {
    ok: true,
    data: {
      items: [
        {
          id: 'ch01-orders-idor',
          title: 'Đơn hàng IDOR',
          chapter: 1,
          healthy: true,
          lastCheckAt: 1765872000000,
          durationMs: 310,
        },
        {
          labId: 'ch01-cart-tamper',
          title: 'Sửa giá giỏ hàng',
          chapter: 1,
          status: 'fail',
          checkedAt: '2026-12-16T10:15:00.000Z',
          ms: 520,
          steps: {
            intended: { ok: true },
            negative: { ok: false, error: 'âm số lượng vẫn đặt được đơn' },
          },
        },
        {
          labId: 'ch02-draft',
          title: 'Lab nháp',
          chapter: 2,
          status: 'pending',
        },
      ],
    },
  };

  const items = normalizeLabChecks(payload);
  assert.equal(items.length, 3);
  assert.equal(items[0]!.labId, 'ch01-cart-tamper');
  assert.equal(items[0]!.status, 'failed');
  assert.equal(items[0]!.failedStep, 'negative');
  assert.equal(items[0]!.error, 'âm số lượng vẫn đặt được đơn');
  assert.equal(items[1]!.labId, 'ch02-draft');
  assert.equal(items[1]!.status, 'unknown');
  assert.equal(items[2]!.labId, 'ch01-orders-idor');
  assert.equal(items[2]!.title, 'Đơn hàng IDOR');
  assert.equal(items[2]!.status, 'passed');
});

test('ADM-031: normalizeLabChecks trả mảng rỗng an toàn với dữ liệu không hợp lệ', () => {
  assert.deepEqual(normalizeLabChecks(null), []);
  assert.deepEqual(normalizeLabChecks(undefined), []);
  assert.deepEqual(normalizeLabChecks('not-an-object'), []);
  assert.deepEqual(normalizeLabChecks(42), []);
  assert.deepEqual(normalizeLabChecks([]), []);
  assert.deepEqual(normalizeLabChecks({ items: [null, 123, { title: 'thiếu id' }] }), []);
});

test('ADM-031: filterLabChecks và summarizeLabChecks tính đúng số lab xanh, đỏ, chưa kiểm và mốc mới nhất', () => {
  const items = normalizeLabChecks({
    'ch01-a': { ok: true, ms: 100, at: '2026-12-16T08:00:00.000Z' },
    'ch01-b': { ok: true, ms: 200, at: '2026-12-16T11:00:00.000Z' },
    'ch02-c': {
      ok: false,
      ms: 300,
      failed: 'intended',
      error: 'fail',
      at: '2026-12-16T10:00:00.000Z',
    },
    'ch03-d': {},
  });

  const summary = summarizeLabChecks(items);
  assert.deepEqual(summary, {
    total: 4,
    passed: 2,
    failed: 1,
    unknown: 1,
    latestCheckAt: Date.parse('2026-12-16T11:00:00.000Z'),
  });

  assert.equal(filterLabChecks(items, 'all').length, 4);
  assert.deepEqual(
    filterLabChecks(items, 'passed').map((x) => x.labId),
    ['ch01-a', 'ch01-b'],
  );
  assert.deepEqual(
    filterLabChecks(items, 'failed').map((x) => x.labId),
    ['ch02-c'],
  );
  assert.deepEqual(
    filterLabChecks(items, 'unknown').map((x) => x.labId),
    ['ch03-d'],
  );

  assert.deepEqual(summarizeLabChecks([]), {
    total: 0,
    passed: 0,
    failed: 0,
    unknown: 0,
    latestCheckAt: null,
  });
});

test('ADM-031: định dạng thời điểm lần kiểm gần nhất và thời lượng chạy (ms)', () => {
  assert.equal(formatLastCheckedAt(null), 'Chưa kiểm');
  assert.equal(formatLastCheckedAt(Number.NaN), 'Chưa kiểm');

  const formatted = formatLastCheckedAt(
    Date.parse('2026-12-16T08:30:45.000Z'),
    'vi-VN',
    'Asia/Ho_Chi_Minh',
  );
  assert.match(formatted, /15:30:45/);
  assert.match(formatted, /16/);

  assert.equal(formatDurationMs(null), '—');
  assert.equal(formatDurationMs(-5), '—');
  assert.equal(formatDurationMs(0), '0 ms');
  assert.equal(formatDurationMs(420.4), '420 ms');
  assert.equal(formatDurationMs(1250.7), '1251 ms');
});

test('ADM-031: hiển thị badge có đủ chữ, ký hiệu và tone màu xanh/đỏ/xám', () => {
  assert.deepEqual(getHealthDisplay('passed'), { label: 'Đạt', marker: '✓', tone: 'success' });
  assert.deepEqual(getHealthDisplay('failed'), { label: 'Hỏng', marker: '✕', tone: 'danger' });
  assert.deepEqual(getHealthDisplay('unknown'), {
    label: 'Chưa kiểm',
    marker: '○',
    tone: 'neutral',
  });

  assert.equal(getStepDisplay('passed').tone, 'success');
  assert.equal(getStepDisplay('failed').tone, 'danger');
  assert.equal(getStepDisplay('skipped').tone, 'neutral');
  assert.equal(getStepDisplay('unknown').tone, 'neutral');
});

test('ADM-031: thông báo lỗi tuân thủ 3 phần CONVENTIONS.md §7.3 và không dùng dấu chấm than', () => {
  const cases = [
    formatLabCheckError({ status: 404 }),
    formatLabCheckError({ status: 403 }),
    formatLabCheckError({ status: 0 }),
    formatLabCheckError({ status: 500 }),
  ];

  for (const msg of cases) {
    assert.equal(msg.includes('!'), false, `Không dùng dấu chấm than: ${msg}`);
    const sentences = msg
      .split('.')
      .map((s) => s.trim())
      .filter(Boolean);
    assert.equal(sentences.length, 3, `Phải đủ 3 phần: ${msg}`);
  }
  assert.match(cases[0]!, /\/api\/admin\/health/);
});
