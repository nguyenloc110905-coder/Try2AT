import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/api/openapi.json')).status === 401, 'anon blocked');
  assert(
    (await anon.get('/api/v2/internal/settlement-key')).status === 401,
    'anon blocked internal',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home has no flag');

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'alice', password: 'alice123' });
  await b.post('/api/login', { username: 'alice', password: 'alice123' });
  const rB = await b.get('/api/v2/internal/settlement-key');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.json().exportToken === ctx.flag('u_b'), 'tenant B gets own flag');
}
