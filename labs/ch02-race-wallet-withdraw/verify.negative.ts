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
  await Promise.all(
    [1, 2, 3].map(() =>
      c.req('/api/withdraw', {
        method: 'POST',
        headers: { 'x-device-id': 'same' },
        body: JSON.stringify({ amount: 100 }),
      }),
    ),
  );
  clean(await c.post('/api/voucher', {}), 'same device in parallel');
  await c.post('/api/reset', {});
  for (const d of ['a', 'b'])
    await c.req('/api/withdraw', {
      method: 'POST',
      headers: { 'x-device-id': d },
      body: JSON.stringify({ amount: 100 }),
    });
  clean(await c.post('/api/voucher', {}), 'sequential devices');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
