import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EXPIRED_DEFAULT_RETURN_PATH,
  EXPIRED_HOME_PATH,
  resolveExpiredPageModel,
  sanitizeLabId,
  sanitizeReturnUrl,
} from './expired-helpers';

describe('ORC-042: expired lab instance page', () => {
  it('accepts valid internal returnUrl paths starting with /', () => {
    assert.equal(sanitizeReturnUrl('/labs'), '/labs');
    assert.equal(sanitizeReturnUrl('/labs/ch01-orders-idor'), '/labs/ch01-orders-idor');
    assert.equal(
      sanitizeReturnUrl('/labs/ch04-ssrf?from=expired#mo'),
      '/labs/ch04-ssrf?from=expired#mo',
    );
    assert.equal(sanitizeReturnUrl('  /home  '), '/home');
    assert.equal(sanitizeReturnUrl(['/labs/ch02-sqli', 'https://evil.com']), '/labs/ch02-sqli');
  });

  it('rejects any returnUrl that risks open redirect or redirect loops', () => {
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
      assert.equal(sanitizeReturnUrl(candidate), null, `must reject: ${candidate}`);
    }
  });

  it('validates safe labId slugs and rejects unsafe values', () => {
    assert.equal(sanitizeLabId('ch01-orders-idor'), 'ch01-orders-idor');
    assert.equal(sanitizeLabId('ch04-ssrf'), 'ch04-ssrf');
    assert.equal(sanitizeLabId('../admin'), null);
    assert.equal(sanitizeLabId('ch01/evil'), null);
    assert.equal(sanitizeLabId('<script>'), null);
    assert.equal(sanitizeLabId('CH01'), null);
  });

  it('creates complete 3-part copy and default actions when no query params are supplied', () => {
    const model = resolveExpiredPageModel({});

    assert.equal(model.labId, null);
    assert.equal(model.title, 'Lab session expired');
    assert.match(model.whatHappened, /expired/i);
    assert.match(model.whatHappened, /your/i);
    assert.match(model.whyItHappened, /server resources/i);
    assert.match(model.whyItHappened, /learner/i);
    assert.match(model.whatToDoNext, /reopen the lab/i);
    assert.match(model.whatToDoNext, /all labs/i);
    assert.deepEqual(model.primaryAction, {
      label: 'Back to all labs',
      href: EXPIRED_DEFAULT_RETURN_PATH,
    });
    assert.deepEqual(model.secondaryAction, {
      label: 'Back to home',
      href: EXPIRED_HOME_PATH,
    });
  });

  it('prioritizes Reopen lab when valid lab is given and ignores malicious returnUrl', () => {
    const model = resolveExpiredPageModel({
      lab: 'ch04-ssrf',
      returnUrl: 'https://evil.example/steal',
    });

    assert.equal(model.labId, 'ch04-ssrf');
    assert.match(model.whatHappened, /ch04-ssrf/);
    assert.deepEqual(model.primaryAction, {
      label: 'Reopen lab',
      href: '/labs/ch04-ssrf',
    });
    assert.deepEqual(model.secondaryAction, {
      label: 'Back to all labs',
      href: EXPIRED_DEFAULT_RETURN_PATH,
    });
  });

  it('uses valid internal returnUrl for the primary action', () => {
    const labReturn = resolveExpiredPageModel({
      lab: 'ch04-ssrf',
      returnUrl: '/labs/ch04-ssrf?reopen=1',
    });
    assert.deepEqual(labReturn.primaryAction, {
      label: 'Reopen lab',
      href: '/labs/ch04-ssrf?reopen=1',
    });

    const otherInternal = resolveExpiredPageModel({
      returnUrl: '/home',
    });
    assert.deepEqual(otherInternal.primaryAction, {
      label: 'Go back',
      href: '/home',
    });
    assert.deepEqual(otherInternal.secondaryAction, {
      label: 'Back to all labs',
      href: EXPIRED_DEFAULT_RETURN_PATH,
    });
  });
});
