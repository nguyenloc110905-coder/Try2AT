import assert from 'node:assert/strict';
import test from 'node:test';
import nextConfig from './next.config.mjs';

test('SEC-001/002/003: next.config.mjs đặt đủ header chống nhúng khung, nosniff và referrer-policy', async () => {
  assert.ok(nextConfig.headers, 'thiếu cấu hình headers');
  const rules = await nextConfig.headers();
  const rootRule = rules.find((r) => r.source === '/:path*');
  assert.ok(rootRule, 'thiếu rule /:path*');
  const map = new Map(rootRule.headers.map((h) => [h.key, h.value]));
  assert.equal(map.get('X-Frame-Options'), 'DENY');
  assert.equal(map.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(map.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.equal(map.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=()');
  assert.ok(map.get('Strict-Transport-Security')?.includes('max-age=31536000'));
  assert.ok(map.get('Content-Security-Policy')?.includes("default-src 'self'"));
});
