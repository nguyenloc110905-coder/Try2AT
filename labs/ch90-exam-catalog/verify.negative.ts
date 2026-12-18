import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/api/v1/schema')).status === 401, 'anon blocked on schema');
  assert(
    (await anon.get('/api/v1/partner/settlement-audit')).status === 401,
    'anon blocked on settlement audit',
  );
  const home = await anon.get('/');
  assert(!/FLAG\{/.test(home.text), 'home page leaks no flag');
  assert(!home.text.includes('ch90-exam-'), 'home page leaks no exam slug prefix');
  assert(!home.text.includes(ctx.labId), 'home page leaks no labId');

  const unauthPage = await anon.get('/partner-schema');
  assert(!unauthPage.text.includes('ch90-exam-'), '401 page leaks no exam slug prefix');
  assert(!unauthPage.text.includes(ctx.labId), '401 page leaks no labId');

  const noActor = await ctx.enter('u_noactor');
  const page = await noActor.get('/partner-schema');
  assert(page.status === 200 && !/FLAG\{/.test(page.text), 'partner-schema page leaks 0 flags');
  assert(!page.text.includes('ch90-exam-'), 'partner-schema page leaks no exam slug prefix');
  assert(!page.text.includes(ctx.labId), 'partner-schema page leaks no labId');
  assert(
    (await noActor.get('/api/v1/partner/settlement-audit')).status === 401,
    'unauthenticated tenant session blocked on settlement audit',
  );

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'candidate', password: 'candidate123' });
  await b.post('/api/login', { username: 'candidate', password: 'candidate123' });
  const rB = await b.get('/api/v1/partner/settlement-audit');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.json().auditAttestation === ctx.flag('u_b'), 'tenant B gets own flag');
}
