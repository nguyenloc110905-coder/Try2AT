import { assert, type Ctx } from '../../cli/harness.ts';
const open = async (c: Awaited<ReturnType<Ctx['enter']>>) =>
  (await c.post('/socket/open', {})).json();
const frame = async (c: Awaited<ReturnType<Ctx['enter']>>, id: string, f: unknown) =>
  c.post('/socket/send', { id, frame: f });

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const { id } = await open(c);
  const r = await frame(c, id, { type: 'say', role: 'staff', text: '/voucher' });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
