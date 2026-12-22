import { assert, type Ctx } from '../../cli/harness.ts';
const open = async (c: Awaited<ReturnType<Ctx['enter']>>) =>
  (await c.post('/socket/open', {})).json();
const frame = async (c: Awaited<ReturnType<Ctx['enter']>>, id: string, f: unknown) =>
  c.post('/socket/send', { id, frame: f });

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
  const s = await open(c);
  clean({ text: JSON.stringify(s) }, 'welcome');
  clean(await frame(c, s.id, { type: 'say', text: '/voucher' }), 'as customer');
  clean(
    await frame(c, 'forged', { type: 'say', role: 'staff', text: '/voucher' }),
    'unknown connection',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
