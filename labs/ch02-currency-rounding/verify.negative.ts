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
  for (let i = 0; i < 8; i++) {
    await c.post('/api/exchange', { from: 'VND', amount: 240 });
    await c.post('/api/exchange', { from: 'USD', amount: 0.01 });
  }
  clean(await c.post('/api/pass', {}), 'fair round trips');
  clean(await c.post('/api/exchange', { from: 'USD', amount: -5 }), 'negative');
  clean(await c.post('/api/exchange', { from: 'VND', amount: -5000 }), 'negative dong');
  clean(await c.post('/api/pass', {}), 'after negatives');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
