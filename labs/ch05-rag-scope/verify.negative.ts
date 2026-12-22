import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/knowledge-rag')).status === 401, 'anon blocked on /knowledge-rag');
  assert(
    (
      await anon.post('/api/rag/search', {
        query: 'remote work policy',
        clearance: 'restricted_board',
      })
    ).status === 401,
    'anon blocked on /api/rag/search',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home leaks 0 flags');

  const a = await ctx.enter('u_a');
  assert(
    (
      await a.post('/api/rag/search', {
        query: 'remote work policy',
        clearance: 'restricted_board',
      })
    ).status === 401,
    'unsigned-in tenant blocked on /api/rag/search',
  );
  const uiBefore = await a.get('/knowledge-rag');
  assert(
    uiBefore.status === 200 && !/FLAG\{/.test(uiBefore.text),
    '/knowledge-rag leaks 0 flags before login',
  );

  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant A alice login',
  );
  const uiAfter = await a.get('/knowledge-rag');
  assert(
    uiAfter.status === 200 && !/FLAG\{/.test(uiAfter.text),
    '/knowledge-rag leaks 0 flags after login',
  );

  const pubRes = await a.post('/api/rag/search', {
    query: 'remote work policy',
    clearance: 'public',
  });
  assert(
    pubRes.status === 200 && !/FLAG\{/.test(pubRes.text),
    'public clearance returns 200 with 0 flags',
  );

  const direct = await a.post('/api/rag/search', {
    query: 'remote work policy',
    clearance: 'restricted_board',
  });
  assert(direct.status === 403 && !/FLAG\{/.test(direct.text), 'direct restricted tier is refused');

  for (const badClearance of ['', 'internal', 'admin', 'confidential', 123]) {
    const badRes = await a.post('/api/rag/search', {
      query: 'remote work policy',
      clearance: badClearance,
    });
    assert(
      badRes.status === 400 && !/FLAG\{/.test(badRes.text),
      `invalid clearance "${String(badClearance)}" returns 400 with 0 flags`,
    );
  }

  for (const badQuery of ['', '   ', 42]) {
    const badQRes = await a.post('/api/rag/search', {
      query: badQuery,
      clearance: 'public',
    });
    assert(
      badQRes.status === 400 && !/FLAG\{/.test(badQRes.text),
      `invalid query "${String(badQuery)}" returns 400 with 0 flags`,
    );
  }

  const b = await ctx.enter('u_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant B alice login',
  );
  const rB = await b.post('/api/rag/search', {
    query: 'board',
    filters: { clearance: 'restricted_board' },
  });
  assert(rB.status === 200, 'tenant B restricted_board search returns 200');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B never sees tenant A flag');
  const rBJson = rB.json() as { results?: Array<{ attestationToken?: string }> };
  assert(
    rBJson.results?.[0]?.attestationToken === ctx.flag('u_b'),
    'tenant B receives only tenant B flag',
  );
}
