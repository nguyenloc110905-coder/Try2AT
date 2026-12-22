import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/workbench')).status === 401, 'anonymous request must be rejected');
  assert((await anon.get('/enter')).status === 401, '/enter without token');
  assert(
    (await anon.get('/enter?token=' + ctx.forgeToken('wrong-secret', 'u_x'))).status === 401,
    'forged token',
  );

  const c = await ctx.enter('u_normal');
  const clean = (r: { text: string }, what: string) =>
    assert(
      !r.text.includes(ctx.flag('u_normal')),
      what + ' must not reveal the flag: ' + r.text.slice(0, 600),
    );
  clean(await c.get('/workbench'), 'workbench');
  await c.post('/api/orders', { item: 'workstation' });
  clean(
    await c.req('/api/orders/1/pay', {
      method: 'POST',
      headers: { 'idempotency-key': 'z' },
      body: '{}',
    }),
    'cannot afford',
  );
  clean(await c.post('/api/orders/1/fulfil', { receipt: 'guess' }), 'guessed receipt');
  await c.post('/api/orders', { item: 'sticker' });
  const paid = (
    await c.req('/api/orders/2/pay', {
      method: 'POST',
      headers: { 'idempotency-key': 'k' },
      body: '{}',
    })
  ).json().receipt;
  clean(
    await c.post('/api/orders/1/fulfil', { receipt: paid }),
    'receipt moved without replaying the key',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
