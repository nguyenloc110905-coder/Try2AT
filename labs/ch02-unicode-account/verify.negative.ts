import { assert, type Ctx } from '../../cli/harness.ts';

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
  clean(await c.post('/api/register', { username: 'ADMIN', password: 'secret1' }), 'case variant');
  await c.post('/api/register', { username: 'bob', password: 'secret1' });
  const session = (await c.post('/api/login', { username: 'bob', password: 'secret1' })).json()
    .session;
  await c.req('/api/password', {
    method: 'POST',
    headers: { 'x-session': session },
    body: JSON.stringify({ password: 'owned123' }),
  });
  clean(
    await c.post('/api/login', { username: 'admin', password: 'owned123' }),
    'unrelated account',
  );
  clean(await c.post('/api/login', { username: 'admin', password: '' }), 'empty password');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
