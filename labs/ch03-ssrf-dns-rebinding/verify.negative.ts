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
  for (const answers of [
    ['10.0.0.5'],
    ['93.184.216.34'],
    ['010.0.0.5', '10.0.0.5'],
    ['127.0.0.1', '10.0.0.5'],
  ]) {
    await c.req('/api/dns', { method: 'PUT', body: JSON.stringify({ answers }) });
    if (answers.length === 1)
      clean(
        await c.post('/api/test', { url: 'http://hook.attacker.example/console' }),
        answers.join(','),
      );
  }
  clean(await c.post('/api/test', { url: 'http://10.0.0.5/console' }), 'direct address');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
