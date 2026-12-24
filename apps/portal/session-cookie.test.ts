import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sessionCookieName } from './http.ts';

describe('tên cookie phiên portal', () => {
  it('dùng __Host- trên HTTPS để tên miền phụ không ghi đè được', () => {
    assert.equal(sessionCookieName({ secureCookies: true }), '__Host-psess');
    assert.equal(sessionCookieName({ secureCookies: false }), 'psess');
  });
});
