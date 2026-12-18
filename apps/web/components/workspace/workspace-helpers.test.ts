import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cookieListToRecord,
  deduplicateCookieList,
  sanitizeTargetNavigationPath,
} from './types.ts';

describe('Workspace target address bar sanitization & cookie deduplication helpers', () => {
  it('sanitizeTargetNavigationPath accepts safe relative paths and rejects external/script URLs and traversal', () => {
    assert.equal(sanitizeTargetNavigationPath(''), '/');
    assert.equal(sanitizeTargetNavigationPath('   '), '/');
    assert.equal(sanitizeTargetNavigationPath('/'), '/');
    assert.equal(sanitizeTargetNavigationPath('/account'), '/account');
    assert.equal(sanitizeTargetNavigationPath('account'), '/account');
    assert.equal(sanitizeTargetNavigationPath('/orders/1002?view=json'), '/orders/1002?view=json');
    assert.equal(
      sanitizeTargetNavigationPath('/api/brochure?name=../../home/demo/secret.txt'),
      '/api/brochure?name=../../home/demo/secret.txt',
    );

    // Reject absolute schemes, protocol-relative, javascript:, data:, backslashes, and pathname traversal
    for (const bad of [
      'http://evil.example/steal',
      'https://evil.example/steal',
      'HTTP://127.0.0.1:4000/',
      '//evil.example/path',
      '///evil.example/path',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '/../../etc/passwd',
      '/%2e%2e/other-lab',
      '/foo\\bar',
      '/path\r\nInjected: 1',
      '/path with spaces',
    ]) {
      assert.equal(
        sanitizeTargetNavigationPath(bad),
        null,
        `Expected "${bad}" to be rejected by sanitizeTargetNavigationPath`,
      );
    }
  });

  it('deduplicateCookieList and cookieListToRecord collapse duplicate cookie names keeping latest value', () => {
    const deduped = deduplicateCookieList([
      { name: 'sess_lab', value: 'old_unauth' },
      { name: 'theme', value: 'dark' },
      { name: 'sess_lab', value: 'new_authed' },
      { name: 'ignored', value: '[REDACTED]' },
      { name: '', value: 'empty' },
    ]);
    assert.deepEqual(deduped, [
      { name: 'sess_lab', value: 'new_authed' },
      { name: 'theme', value: 'dark' },
    ]);
    assert.deepEqual(cookieListToRecord(deduped), {
      sess_lab: 'new_authed',
      theme: 'dark',
    });
  });
});
