import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};
const page = (second: string) =>
  '<iframe id="f" src="https://app.northwind.example/transfer?to=you" style="position:absolute;left:80px;top:-120px;width:600px;height:900px;opacity:0.01;z-index:2"></iframe><script>var n=0;document.getElementById("f").addEventListener("load",function(){n++;if(n===2){' +
  second +
  '}});</script>';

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
  await deliver(c, page(''));
  clean(await c.get('/objective'), 'frame never moves');
  await deliver(
    c,
    '<form method="post" action="https://app.northwind.example/transfer/start"><input name="csrf" value="x"></form><script>document.forms[0].submit()</script>',
  );
  clean(await c.get('/objective'), 'forged form without the token');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
