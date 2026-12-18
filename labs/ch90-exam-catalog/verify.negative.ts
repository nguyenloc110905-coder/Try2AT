import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/api/v1/schema')).status === 401, 'anon blocked on schema');
  assert(
    (await anon.get('/api/v1/partner/settlement-audit')).status === 401,
    'anon blocked on settlement audit',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home page leaks no flag');

  const noActor = await ctx.enter('u_noactor');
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
