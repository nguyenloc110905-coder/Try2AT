import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/diagnostics')).status === 401, 'anon blocked');
  assert((await anon.get('/api/diagnostics')).status === 401, 'anon api blocked');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home page has no flag');

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  const resB = await b.get('/api/diagnostics');
  assert(!resB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(resB.json().releaseToken === ctx.flag('u_b'), 'tenant B gets own flag');
}
