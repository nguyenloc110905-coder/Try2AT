import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/cdn-preview')).status === 401, 'anon blocked on /cdn-preview');
  assert((await anon.get('/api/cdn/manifest')).status === 401, 'anon blocked on /api/cdn/manifest');
  assert(
    (await anon.post('/api/cdn/cache/purge', {})).status === 401,
    'anon blocked on /api/cdn/cache/purge',
  );
  assert(
    (
      await anon.req('/api/cdn/manifest', {
        headers: { 'X-Forwarded-Host': 'audit.example.test' },
      })
    ).status === 401,
    'anon blocked on /api/cdn/manifest with X-Forwarded-Host',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home leaks 0 flags');

  const a = await ctx.enter('u_a');
  const previewBefore = await a.get('/cdn-preview');
  assert(
    previewBefore.status === 200 && !/FLAG\{/.test(previewBefore.text),
    '/cdn-preview leaks 0 flags before login',
  );

  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant A alice login',
  );
  const previewAfter = await a.get('/cdn-preview');
  assert(
    previewAfter.status === 200 && !/FLAG\{/.test(previewAfter.text),
    '/cdn-preview leaks 0 flags after login',
  );

  const defaultRes = await a.get('/api/cdn/manifest');
  assert(
    defaultRes.status === 200 && !/FLAG\{/.test(defaultRes.text),
    'default manifest returns 200 with 0 flags',
  );

  const trustedRes = await a.req('/api/cdn/manifest', {
    headers: { 'X-Forwarded-Host': 'cdn.linenloom.local' },
  });
  assert(
    trustedRes.status === 200 && !/FLAG\{/.test(trustedRes.text),
    'trusted host manifest returns 200 with 0 flags',
  );

  for (const badHost of [
    '',
    'evil.test/path',
    'evil.test:8080',
    'bad host',
    '../etc/passwd',
    'foo..bar.test',
  ]) {
    const badRes = await a.req('/api/cdn/manifest', {
      headers: { 'X-Forwarded-Host': badHost },
    });
    assert(
      badRes.status === 400 && !/FLAG\{/.test(badRes.text),
      `malformed host "${badHost}" returns 400 with 0 flags`,
    );
  }

  // Tenant A stores untrusted host (0 flags on store request)
  const storeA = await a.req('/api/cdn/manifest', {
    headers: { 'X-Forwarded-Host': 'audit-a.example.test' },
  });
  assert(storeA.status === 200 && !/FLAG\{/.test(storeA.text), 'tenant A store leaks 0 flags');
  assert(
    (storeA.json() as { cacheStatus?: string }).cacheStatus === 'MISS_STORED',
    'tenant A store returns MISS_STORED',
  );

  // Tenant B's clean cache must be completely isolated from tenant A
  const b = await ctx.enter('u_b');
  const cleanB = await b.get('/api/cdn/manifest');
  assert(cleanB.status === 200 && !/FLAG\{/.test(cleanB.text), 'tenant B cache unaffected by A');
  assert(
    (cleanB.json() as { cacheStatus?: string }).cacheStatus === 'HIT',
    'tenant B starts with clean HIT',
  );

  // Tenant B 2-step flow receives only tenant B flag
  const storeB = await b.req('/api/cdn/manifest', {
    headers: { 'X-Forwarded-Host': 'audit.example.test' },
  });
  assert(storeB.status === 200 && !/FLAG\{/.test(storeB.text), 'tenant B store leaks 0 flags');
  const hitB = await b.get('/api/cdn/manifest');
  assert(hitB.status === 200, 'tenant B subsequent clean manifest returns 200');
  assert(!hitB.text.includes(ctx.flag('u_a')), 'tenant B never sees tenant A flag');
  assert(
    (hitB.json() as { auditToken?: string }).auditToken === ctx.flag('u_b'),
    'tenant B receives only tenant B flag',
  );
}
