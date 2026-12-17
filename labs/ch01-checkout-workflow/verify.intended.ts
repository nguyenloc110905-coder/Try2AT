import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login',
  );
  await c.post('/cart/add', { productId: 1, qty: 1 });
  const confirm = await c.get('/checkout/confirm');
  assert(confirm.status === 200, 'confirm loads');
  assert(confirm.text.includes(ctx.flag('u_student1')), 'contains tenant flag');
}
