import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/feed-preview')).status === 401, 'anon blocked on /feed-preview');
  assert(
    (
      await anon.post('/api/feed/fetch', {
        url: 'http://internal.status.local/audit-token',
      })
    ).status === 401,
    'anon blocked on /api/feed/fetch',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home leaks 0 flags');

  const a = await ctx.enter('u_a');
  assert(
    (
      await a.post('/api/feed/fetch', {
        url: 'http://internal.status.local/audit-token',
      })
    ).status === 401,
    'unsigned-in tenant blocked on /api/feed/fetch',
  );
  const previewAnon = await a.get('/feed-preview');
  assert(
    previewAnon.status === 200 && !/FLAG\{/.test(previewAnon.text),
    '/feed-preview leaks 0 flags before login',
  );

  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant A alice login',
  );
  const previewSigned = await a.get('/feed-preview');
  assert(
    previewSigned.status === 200 && !/FLAG\{/.test(previewSigned.text),
    '/feed-preview leaks 0 flags after login',
  );

  const pubRes = await a.post('/api/feed/fetch', {
    url: 'https://feeds.pageturn.example/new-releases.json',
  });
  assert(
    pubRes.status === 200 && !/FLAG\{/.test(pubRes.text),
    'public feed returns 200 with 0 flags',
  );

  const unknownRes = await a.post('/api/feed/fetch', {
    url: 'https://unknown.example/feed.json',
  });
  assert(
    unknownRes.status === 400 && !/FLAG\{/.test(unknownRes.text),
    'unknown URL returns 400 with 0 flags',
  );

  const invalidRes = await a.post('/api/feed/fetch', {
    url: 'not-a-valid-url',
  });
  assert(
    invalidRes.status === 400 && !/FLAG\{/.test(invalidRes.text),
    'malformed URL returns 400 with 0 flags',
  );

  const missingRes = await a.post('/api/feed/fetch', {});
  assert(
    missingRes.status === 400 && !/FLAG\{/.test(missingRes.text),
    'missing URL returns 400 with 0 flags',
  );

  const b = await ctx.enter('u_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant B alice login',
  );
  const rB = await b.post('/api/feed/fetch', {
    url: 'http://internal.status.local/audit-token',
  });
  assert(rB.status === 200, 'tenant B internal fetch returns 200');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B never sees tenant A flag');
  assert(
    (rB.json() as { auditToken?: string }).auditToken === ctx.flag('u_b'),
    'tenant B receives only tenant B flag',
  );
}
