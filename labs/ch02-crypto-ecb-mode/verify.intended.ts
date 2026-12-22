import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const token = async (email: string) =>
    (await c.post('/api/register', { email })).json().token as string;
  // "email=" is 6 bytes: 10 more reach a block boundary.
  const adminBlock = (
    await token('a'.repeat(10) + 'admin' + String.fromCharCode(11).repeat(11))
  ).slice(32, 64);
  // "email=" + 13 + "&uid=10&role=" = 32 bytes, so "user" starts block three.
  const head = (await token('b'.repeat(13))).slice(0, 64);
  const r = await c.post('/api/profile', { token: head + adminBlock });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
