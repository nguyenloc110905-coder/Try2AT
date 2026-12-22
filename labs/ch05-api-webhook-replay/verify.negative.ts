import { assert, type Ctx } from '../../cli/harness.ts';

const exponent = '{"amount":5e2}';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/workbench')).status === 401, 'anonymous request must be rejected');
  assert((await anon.get('/enter')).status === 401, '/enter without token');
  assert(
    (await anon.get('/enter?token=' + ctx.forgeToken('wrong-secret', 'u_x'))).status === 401,
    'forged token',
  );

  const c = await ctx.enter('u_normal');
  assert(
    (await c.post('/api/sandbox/sign', { payload: exponent })).status === 400,
    'exponent notation is not a small amount',
  );
  const clean = (r: { text: string }, what: string) =>
    assert(
      !r.text.includes(ctx.flag('u_normal')),
      what + ' must not reveal the flag: ' + r.text.slice(0, 600),
    );
  clean(await c.get('/workbench'), 'workbench');
  clean(await c.post('/api/sandbox/sign', { payload: '{"amount":500}' }), 'large amount');
  const ok = (await c.post('/api/sandbox/sign', { payload: '{"amount":5}' })).json();
  clean(await c.post('/api/webhooks/paid', ok), 'honest event');
  clean(
    await c.post('/api/webhooks/paid', { payload: '{"amount":500}', signature: ok.signature }),
    'edited payload',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
