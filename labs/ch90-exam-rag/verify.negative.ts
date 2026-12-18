import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (
      await anon.post('/api/knowledge/query', {
        query: 'remote work policy',
        tier: 'standard',
      })
    ).status === 401,
    'anon blocked on knowledge query',
  );

  const home = await anon.get('/');
  assert(!/FLAG\{/.test(home.text), 'home page leaks no flag');
  assert(!home.text.includes('ch90-exam-'), 'home page leaks no exam slug prefix');
  assert(!home.text.includes(ctx.labId), 'home page leaks no labId');

  const unauthPage = await anon.get('/ai-vault');
  assert(!unauthPage.text.includes('ch90-exam-'), '401 page leaks no exam slug prefix');
  assert(!unauthPage.text.includes(ctx.labId), '401 page leaks no labId');

  const noActor = await ctx.enter('u_noactor');
  const page = await noActor.get('/ai-vault');
  assert(page.status === 200 && !/FLAG\{/.test(page.text), 'ai-vault page leaks 0 flags');
  assert(!page.text.includes('ch90-exam-'), 'ai-vault page leaks no exam slug prefix');
  assert(!page.text.includes(ctx.labId), 'ai-vault page leaks no labId');

  assert(
    (
      await noActor.post('/api/knowledge/query', {
        query: 'executive attestation',
        tier: 'executive_seal',
      })
    ).status === 401,
    'unauthenticated tenant session blocked on executive_seal tier',
  );

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'candidate', password: 'candidate123' });
  await b.post('/api/login', { username: 'candidate', password: 'candidate123' });

  const badTier = await a.post('/api/knowledge/query', {
    query: 'policy',
    tier: 'root_override',
  });
  assert(badTier.status === 400, 'unknown tier returns 400');

  const emptyQuery = await a.post('/api/knowledge/query', {
    query: '',
    tier: 'standard',
  });
  assert(emptyQuery.status === 400, 'empty query returns 400');

  const std = await a.post('/api/knowledge/query', {
    query: 'policy',
    tier: 'standard',
  });
  assert(std.status === 200 && !/FLAG\{/.test(std.text), 'standard tier leaks 0 flags');

  const rB = await b.post('/api/knowledge/query', {
    query: 'executive attestation',
    tier: 'executive_seal',
  });
  assert(rB.status === 200, 'tenant B executive_seal query succeeds');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.json().attestation === ctx.flag('u_b'), 'tenant B gets own flag');
}
