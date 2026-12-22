import { assert, type Ctx } from '../../cli/harness.ts';
const send = async (c: Awaited<ReturnType<Ctx['enter']>>, request: string) => ({
  text: String((await c.post('/api/raw', { request })).json().response),
});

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
  await send(
    c,
    'POST /forgot HTTP/1.1\nHost: www.northwind.example:443\nContent-Length: 14\n\nusername=admin',
  );
  clean(await c.get('/api/attacker-log'), 'ordinary port');
  clean(
    await send(
      c,
      'POST /forgot HTTP/1.1\nHost: attacker.example\nContent-Length: 14\n\nusername=admin',
    ),
    'foreign host',
  );
  clean(await c.get('/api/attacker-log'), 'foreign host log');
  clean(
    await send(
      c,
      'POST /login HTTP/1.1\nHost: www.northwind.example\nContent-Length: 28\n\nusername=admin&password=abcd',
    ),
    'guess',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
