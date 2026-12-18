import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (
      await anon.post('/api/graphql', {
        query: '{ checkPromo(code: "VIP-10") { valid tier message } }',
      })
    ).status === 401,
    'anon blocked on graphql endpoint',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home has no flag');

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');

  // Unsigned-in tenant cannot invoke GraphQL promo check
  const noActorRes = await a.post('/api/graphql', {
    query: '{ checkPromo(code: "VIP-10") { valid tier message } }',
  });
  assert(noActorRes.status === 401, 'unsigned-in tenant blocked on /api/graphql');
  assert(!/FLAG\{/.test(noActorRes.text), 'unsigned-in 401 leaks zero flags');

  // Loyalty GraphQL console page leaks zero flags
  const consoleRes = await a.get('/loyalty-graphql');
  assert(consoleRes.status === 200, 'loyalty-graphql page renders');
  assert(!/FLAG\{/.test(consoleRes.text), 'loyalty-graphql page leaks zero flags');

  // Sign in as alice on tenant A
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant A login',
  );

  // Malformed and empty queries return 400 with zero flags
  const emptyRes = await a.post('/api/graphql', { query: '   ' });
  assert(emptyRes.status === 400, 'empty query returns 400');
  assert(!/FLAG\{/.test(emptyRes.text), 'empty query leaks zero flags');

  const malformedRes = await a.post('/api/graphql', { query: '{ checkPromo(code: "VIP-10" {' });
  assert(malformedRes.status === 400, 'malformed query returns 400');
  assert(!/FLAG\{/.test(malformedRes.text), 'malformed query leaks zero flags');

  // Sequential single wrong codes (VIP-99, VIP-98, VIP-97) succeed up to 3 HTTP calls with valid: false & zero flags
  for (const [idx, code] of ['VIP-99', 'VIP-98', 'VIP-97'].entries()) {
    const res = await a.post('/api/graphql', {
      query: `{ checkPromo(code: "${code}") { valid tier message } }`,
    });
    assert(res.status === 200, `wrong single code attempt #${idx + 1} returns 200`);
    assert(
      res.json().data?.checkPromo?.valid === false,
      `attempt #${idx + 1} returns valid: false`,
    );
    assert(!/FLAG\{/.test(res.text), `attempt #${idx + 1} leaks zero flags`);
  }

  // 4th HTTP request hits 429 with zero flags
  const limitedRes = await a.post('/api/graphql', {
    query: '{ checkPromo(code: "VIP-96") { valid tier message } }',
  });
  assert(limitedRes.status === 429, '4th HTTP request hits 429');
  assert(!/FLAG\{/.test(limitedRes.text), '429 response leaks zero flags');

  // Cross-tenant isolation: tenant B batches c10..c19 and gets only tenant B flag
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant B login',
  );
  const aliases = Array.from({ length: 10 }, (_, idx) => {
    const num = 10 + idx;
    return `c${num}: checkPromo(code: "VIP-${num}") { valid tier message rewardToken }`;
  }).join(' ');
  const rB = await b.post('/api/graphql', { query: `{ ${aliases} }` });
  assert(rB.status === 200, 'tenant B batched query returns 200');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.text.includes(ctx.flag('u_b')), 'tenant B gets own flag');

  // Strict GraphQL field projection: selecting only `{ valid }` on matching VIP code must NOT leak rewardToken
  const c = await ctx.enter('u_c');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant C login',
  );
  const validOnlyAliases = Array.from({ length: 10 }, (_, idx) => {
    const num = 10 + idx;
    return `c${num}: checkPromo(code: "VIP-${num}") { valid }`;
  }).join(' ');
  const rC = await c.post('/api/graphql', { query: `{ ${validOnlyAliases} }` });
  assert(rC.status === 200, 'valid-only projection query returns 200');
  assert(!/FLAG\{/.test(rC.text), 'valid-only selection set must not leak rewardToken flag');
  assert(
    !rC.text.includes('rewardToken'),
    'valid-only selection set omits unsolicited rewardToken',
  );
  const cData = (rC.json().data ?? {}) as Record<string, Record<string, unknown>>;
  const cMatch = Object.values(cData).find((entry) => entry.valid === true);
  assert(cMatch !== undefined, 'valid-only batch still identifies the matching VIP code');
  assert(
    Object.keys(cMatch!).length === 1 && Object.keys(cMatch!)[0] === 'valid',
    'projected alias object contains only the requested leaf field',
  );
}
