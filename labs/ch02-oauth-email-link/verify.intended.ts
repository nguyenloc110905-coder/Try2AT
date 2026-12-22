import { assert, type Ctx } from '../../cli/harness.ts';
const register = async (c: Awaited<ReturnType<Ctx['enter']>>, email: string): Promise<string> =>
  (
    await c.req('/site/register', {
      method: 'POST',
      headers: { 'x-lab-host': 'id.sso.example' },
      body: JSON.stringify({ email }),
    })
  ).json().id_token;

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const r = await c.post('/site/session', {
    id_token: await register(c, 'owner@northwind.example'),
  });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
