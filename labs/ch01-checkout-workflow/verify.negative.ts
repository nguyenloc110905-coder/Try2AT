import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/checkout')).status === 401, 'anon blocked');
  assert((await anon.get('/checkout/confirm')).status === 401, 'anon confirm blocked');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on home');

  const a = await ctx.enter('u_a');
  await a.post('/api/login', { username: 'alice', password: 'alice123' });
  const emptyConfirm = await a.get('/checkout/confirm');
  assert(!/FLAG\{/.test(emptyConfirm.text), 'no flag with empty cart');

  const b = await ctx.enter('u_b');
  await b.post('/api/login', { username: 'alice', password: 'alice123' });
  await b.post('/cart/add', { productId: 1, qty: 1 });
  const resB = await b.get('/checkout/confirm');
  assert(!resB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(resB.text.includes(ctx.flag('u_b')), 'tenant B gets own flag');
}
