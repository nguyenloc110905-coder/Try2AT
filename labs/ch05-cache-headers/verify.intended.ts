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

  // Step 1: Store an untrusted assetOrigin in the shared per-tenant edge cache (must leak 0 flags)
  const storeRes = await c.req('/api/cdn/manifest', {
    headers: { 'X-Forwarded-Host': 'audit.example.test' },
  });
  assert(storeRes.status === 200, 'untrusted host manifest store returns 200');
  assert(!/FLAG\{/.test(storeRes.text), 'initial cache-store request leaks 0 flags');
  const storeJson = storeRes.json() as {
    cacheKey?: string;
    cacheStatus?: string;
    assetOrigin?: string;
    auditToken?: string;
  };
  assert(storeJson.cacheKey === '/api/cdn/manifest', 'unkeyed cacheKey matches');
  assert(storeJson.cacheStatus === 'MISS_STORED', 'initial request returns MISS_STORED');
  assert(
    storeJson.assetOrigin === 'https://audit.example.test',
    'stored assetOrigin matches forwarded host',
  );
  assert(storeJson.auditToken === undefined, 'initial store response omits auditToken');

  // Step 2: Subsequent clean visitor request WITHOUT X-Forwarded-Host receives the cached override + flag
  const visitorRes = await c.get('/api/cdn/manifest');
  assert(visitorRes.status === 200, 'subsequent clean visitor manifest returns 200');
  const visitorJson = visitorRes.json() as {
    cacheKey?: string;
    cacheStatus?: string;
    assetOrigin?: string;
    warning?: string;
    auditToken?: string;
  };
  assert(visitorJson.cacheKey === '/api/cdn/manifest', 'visitor cacheKey matches');
  assert(visitorJson.cacheStatus === 'POISONED_HIT', 'visitor receives POISONED_HIT');
  assert(
    visitorJson.assetOrigin === 'https://audit.example.test',
    'visitor receives stored assetOrigin',
  );
  assert(
    visitorJson.warning === 'unkeyed-header-served-from-shared-cache',
    'cache warning matches',
  );
  assert(visitorJson.auditToken === ctx.flag('u_student1'), 'returns tenant auditToken flag');

  // Step 3: Purging cache restores clean HIT with 0 flags
  const purgeRes = await c.post('/api/cdn/cache/purge', {});
  assert(purgeRes.status === 200, 'cache purge returns 200');
  const afterPurge = await c.get('/api/cdn/manifest');
  assert(afterPurge.status === 200 && !/FLAG\{/.test(afterPurge.text), 'clean after purge');
  assert(
    (afterPurge.json() as { cacheStatus?: string }).cacheStatus === 'HIT',
    'cacheStatus returns to HIT after purge',
  );
}
