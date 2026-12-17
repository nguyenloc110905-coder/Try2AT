import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login as alice succeeds',
  );

  const checkout = await c.post('/express-checkout/confirm', {
    productId: 1,
    qty: 1,
    unitPrice: 100,
  });
  assert(checkout.status === 200, 'express checkout accepts modified positive unitPrice');
  assert(checkout.text.includes(ctx.flag('u_student1')), 'confirmation contains tenant flag');
}
