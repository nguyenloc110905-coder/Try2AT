import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/api/cart', { item: 'sticker' });
  await c.post('/api/checkout', {});
  await c.post('/api/cart', { item: 'kit' });
  await new Promise((resolve) => setTimeout(resolve, 8500));
  const r = await c.get('/api/order');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
