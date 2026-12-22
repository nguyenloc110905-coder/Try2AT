import { assert, type Ctx } from '../../cli/harness.ts';
const register = async (c: Awaited<ReturnType<Ctx['enter']>>, email: string): Promise<string> =>
  (
    await c.req('/site/register', {
      method: 'POST',
      headers: { 'x-lab-host': 'id.sso.example' },
      body: JSON.stringify({ email }),
    })
  ).json().id_token;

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
    await c.post('/site/session', { id_token: await register(c, 'you@mail.example') }),
    'own identity',
  );
  clean(await c.post('/site/session', { id_token: 'owner@northwind.example' }), 'made-up token');
  clean(await c.get('/site/team'), 'team page');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
