import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};
const codeFrom = async (c: Awaited<ReturnType<Ctx['enter']>>) => {
  const res = await c.req('/site/authorize', { headers: { 'x-lab-host': 'id.sso.example' } });
  return /code=([0-9a-f]+)/.exec(res.headers.get('x-lab-location') ?? '')![1]!;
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
  clean(await c.get('/site/oauth/login?code=' + (await codeFrom(c))), 'sign-in before linking');
  await c.get('/site/oauth/callback?code=' + (await codeFrom(c)));
  clean(await c.get('/site/oauth/login?code=' + (await codeFrom(c))), 'linking your own account');
  await deliver(c, "<script>location.href='https://id.sso.example/authorize'</script>");
  clean(
    await c.get('/site/oauth/login?code=' + (await codeFrom(c))),
    'victim linking their own identity',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
