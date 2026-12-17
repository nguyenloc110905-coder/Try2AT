import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/admin-console')).status === 401, 'anon blocked from admin console');
  assert((await anon.get('/api/admin-console')).status === 401, 'anon blocked from admin api');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home page has no flag');

  const a = await ctx.enter('u_tenant_a');
  const b = await ctx.enter('u_tenant_b');
  await a.post('/api/login', { username: 'alice', password: 'alice123' });
  await b.post('/api/login', { username: 'alice', password: 'alice123' });
  const resB = await b.get('/api/admin-console');
  assert(!resB.text.includes(ctx.flag('u_tenant_a')), 'tenant B cannot see tenant A flag');
  assert(resB.json().auditToken === ctx.flag('u_tenant_b'), 'tenant B gets own flag');
}
