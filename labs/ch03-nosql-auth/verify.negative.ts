import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (await anon.post('/api/members/login', {})).status === 401,
    'anonymous request must be rejected',
  );
  assert((await anon.get('/enter')).status === 401, '/enter without token');
  assert(
    (await anon.get('/enter?token=' + ctx.forgeToken('wrong-secret', 'u_x'))).status === 401,
    'forged token',
  );

  const c = await ctx.enter('u_normal');
  for (const r of [
    await c.post('/api/members/login', { username: 'alice', password: 'alice123' }),
    await c.post('/api/members/login', { username: 'root_admin', password: 'guess' }),
    await c.post('/api/members/login', { username: {}, password: {} }),
  ])
    assert(!r.text.includes('FLAG{'), 'normal use must not reveal a flag: ' + r.text.slice(0, 200));

  assert(!(await c.get('/workbench')).text.includes('FLAG{'), 'workbench must not contain a flag');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
