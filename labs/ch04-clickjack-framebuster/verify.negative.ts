import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};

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
  await deliver(
    c,
    '<div style="position:absolute;left:150px;top:300px">Claim prize</div><iframe  src="https://app.northwind.example/grant" style="position:absolute;left:80px;top:-260px;width:600px;height:800px;opacity:0.01;z-index:2"></iframe>',
  );
  clean(await c.get('/objective'), 'plain frame (busted)');
  await deliver(
    c,
    '<div style="position:absolute;left:150px;top:300px">Claim prize</div><iframe sandbox="allow-forms" src="https://app.northwind.example/grant" style="position:absolute;left:80px;top:-260px;width:600px;height:800px;opacity:0.01;z-index:2"></iframe>',
  );
  clean(await c.get('/objective'), 'scripts disabled, so the form has no action');
  await deliver(
    c,
    '<div style="position:absolute;left:150px;top:300px">Claim prize</div><iframe sandbox="allow-forms allow-scripts allow-top-navigation" src="https://app.northwind.example/grant" style="position:absolute;left:80px;top:-260px;width:600px;height:800px;opacity:0.01;z-index:2"></iframe>',
  );
  clean(await c.get('/objective'), 'top navigation allowed');
  await deliver(
    c,
    '<form method="post" action="https://app.northwind.example/grant/approve"><input name="csrf" value="x"></form><script>document.forms[0].submit()</script>',
  );
  clean(await c.get('/objective'), 'forged form without the token');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
