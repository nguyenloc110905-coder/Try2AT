import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login as alice',
  );

  const defaultRes = await c.get('/api/cdn/manifest');
  assert(defaultRes.status === 200, 'default manifest returns 200');
  assert(!/FLAG\{/.test(defaultRes.text), 'default manifest leaks 0 flags');
  const defaultJson = defaultRes.json() as {
    cacheKey?: string;
    cacheStatus?: string;
    assetOrigin?: string;
    items?: unknown[];
  };
  assert(defaultJson.cacheKey === '/api/cdn/manifest', 'default cacheKey matches');
  assert(defaultJson.cacheStatus === 'HIT', 'default cacheStatus is HIT');
  assert(defaultJson.assetOrigin === 'https://cdn.linenloom.local', 'default assetOrigin matches');
  assert(
    Array.isArray(defaultJson.items) && defaultJson.items.length === 4,
    'returns 4 catalog items',
  );

  const trustedRes = await c.req('/api/cdn/manifest', {
    headers: { 'X-Forwarded-Host': 'cdn.linenloom.local' },
  });
  assert(trustedRes.status === 200, 'trusted host manifest returns 200');
  assert(!/FLAG\{/.test(trustedRes.text), 'trusted host manifest leaks 0 flags');
  const trustedJson = trustedRes.json() as { cacheStatus?: string; assetOrigin?: string };
  assert(trustedJson.cacheStatus === 'HIT', 'trusted host cacheStatus is HIT');
  assert(
    trustedJson.assetOrigin === 'https://cdn.linenloom.local',
    'trusted host assetOrigin matches',
  );

  const poisonedRes = await c.req('/api/cdn/manifest', {
    headers: { 'X-Forwarded-Host': 'audit.example.test' },
  });
  assert(poisonedRes.status === 200, 'untrusted host manifest returns 200');
  const poisonedJson = poisonedRes.json() as {
    cacheKey?: string;
    cacheStatus?: string;
    assetOrigin?: string;
    warning?: string;
    auditToken?: string;
  };
  assert(poisonedJson.cacheKey === '/api/cdn/manifest', 'unkeyed cacheKey matches');
  assert(poisonedJson.cacheStatus === 'STORED_UNKEYED', 'cacheStatus is STORED_UNKEYED');
  assert(
    poisonedJson.assetOrigin === 'https://audit.example.test',
    'reflected assetOrigin matches',
  );
  assert(
    poisonedJson.warning === 'unkeyed-header-reflected-in-cache',
    'unkeyed reflection warning matches',
  );
  assert(poisonedJson.auditToken === ctx.flag('u_student1'), 'returns tenant auditToken flag');
}
