import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};
const attack = (type: string) =>
  "<script>fetch('https://app.northwind.example/api/payouts',{method:'POST',credentials:'include',headers:{'Content-Type':'" +
  type +
  "'},body:JSON.stringify({iban:'ATTACKER-IBAN'})})</script>";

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
  await deliver(c, attack('application/json'));
  clean(await c.get('/objective'), 'preflighted JSON request');
  await deliver(
    c,
    '<form method="post" action="https://app.northwind.example/api/payouts"><input name="iban" value="ATTACKER-IBAN"></form><script>document.forms[0].submit()</script>',
  );
  clean(await c.get('/objective'), 'urlencoded form');
  await c.post('/site/api/payouts', { iban: 'ATTACKER-IBAN' });
  clean(await c.get('/objective'), 'own account only');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
