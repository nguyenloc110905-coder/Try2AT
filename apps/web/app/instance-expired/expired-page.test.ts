import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EXPIRED_DEFAULT_RETURN_PATH,
  EXPIRED_HOME_PATH,
  resolveExpiredPageModel,
  sanitizeLabId,
  sanitizeReturnUrl,
} from './expired-helpers';

describe('ORC-042: trang báo instance đã hết hạn', () => {
  it('chấp nhận returnUrl nội bộ hợp lệ bắt đầu bằng /', () => {
    assert.equal(sanitizeReturnUrl('/labs'), '/labs');
    assert.equal(sanitizeReturnUrl('/labs/ch01-orders-idor'), '/labs/ch01-orders-idor');
    assert.equal(
      sanitizeReturnUrl('/labs/ch04-ssrf?from=expired#mo'),
      '/labs/ch04-ssrf?from=expired#mo',
    );
    assert.equal(sanitizeReturnUrl('  /home  '), '/home');
    assert.equal(sanitizeReturnUrl(['/labs/ch02-sqli', 'https://evil.com']), '/labs/ch02-sqli');
  });

  it('từ chối mọi returnUrl có nguy cơ open redirect hoặc vòng lặp', () => {
    const unsafeInputs = [
      '',
      '   ',
      'https://evil.example/phish',
      'http://evil.example/labs',
      '//evil.example/labs',
      '///evil.example/labs',
      '/\\evil.example/labs',
      '\\/evil.example/labs',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'labs/ch01-orders-idor',
      '/labs\r\nLocation: https://evil.example',
      '/labs\u0000evil',
      '/instance-expired',
      '/instance-expired?lab=ch01-orders-idor',
      `/${'a'.repeat(600)}`,
    ];

    for (const candidate of unsafeInputs) {
      assert.equal(sanitizeReturnUrl(candidate), null, `phải từ chối: ${candidate}`);
    }
  });

  it('kiểm tra labId hợp lệ và loại bỏ ký tự không an toàn', () => {
    assert.equal(sanitizeLabId('ch01-orders-idor'), 'ch01-orders-idor');
    assert.equal(sanitizeLabId('ch04-ssrf'), 'ch04-ssrf');
    assert.equal(sanitizeLabId('../admin'), null);
    assert.equal(sanitizeLabId('ch01/evil'), null);
    assert.equal(sanitizeLabId('<script>'), null);
    assert.equal(sanitizeLabId('CH01'), null);
  });

  it('tạo đầy đủ thông báo 3 phần và nút mặc định khi không có query', () => {
    const model = resolveExpiredPageModel({});

    assert.equal(model.labId, null);
    assert.equal(model.title, 'Phiên lab đã hết hạn');
    assert.match(model.whatHappened, /hết hạn/i);
    assert.match(model.whatHappened, /bạn/i);
    assert.match(model.whyItHappened, /bảo vệ tài nguyên/i);
    assert.match(model.whyItHappened, /người học/i);
    assert.match(model.whatToDoNext, /mở lại lab/i);
    assert.match(model.whatToDoNext, /danh sách lab/i);
    assert.deepEqual(model.primaryAction, {
      label: 'Quay lại danh sách lab',
      href: EXPIRED_DEFAULT_RETURN_PATH,
    });
    assert.deepEqual(model.secondaryAction, {
      label: 'Về trang chủ',
      href: EXPIRED_HOME_PATH,
    });
  });

  it('ưu tiên nút Mở lại lab khi có lab hợp lệ và bỏ qua returnUrl độc hại', () => {
    const model = resolveExpiredPageModel({
      lab: 'ch04-ssrf',
      returnUrl: 'https://evil.example/steal',
    });

    assert.equal(model.labId, 'ch04-ssrf');
    assert.match(model.whatHappened, /ch04-ssrf/);
    assert.deepEqual(model.primaryAction, {
      label: 'Mở lại lab',
      href: '/labs/ch04-ssrf',
    });
    assert.deepEqual(model.secondaryAction, {
      label: 'Quay lại danh sách lab',
      href: EXPIRED_DEFAULT_RETURN_PATH,
    });
  });

  it('dùng returnUrl nội bộ hợp lệ cho nút hành động chính', () => {
    const labReturn = resolveExpiredPageModel({
      lab: 'ch04-ssrf',
      returnUrl: '/labs/ch04-ssrf?reopen=1',
    });
    assert.deepEqual(labReturn.primaryAction, {
      label: 'Mở lại lab',
      href: '/labs/ch04-ssrf?reopen=1',
    });

    const otherInternal = resolveExpiredPageModel({
      returnUrl: '/home',
    });
    assert.deepEqual(otherInternal.primaryAction, {
      label: 'Quay lại trang trước',
      href: '/home',
    });
    assert.deepEqual(otherInternal.secondaryAction, {
      label: 'Quay lại danh sách lab',
      href: EXPIRED_DEFAULT_RETURN_PATH,
    });
  });
});
