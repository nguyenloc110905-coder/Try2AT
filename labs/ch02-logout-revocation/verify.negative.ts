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
  const workbench = await c.get('/workbench');
  clean(workbench, 'workbench');
  assert(workbench.text.includes('Sign out'), 'workbench provides a sign-out example');
  const old = /accessToken=(\w+)/.exec((await c.get('/api/kiosk/log')).text)![1]!;
  clean(
    await c.req('/api/reports/manager', { headers: { authorization: 'Bearer ' + old } }),
    'revoked access token',
  );
  const own = (await c.post('/api/session', { username: 'front', password: 'front123' })).json();
  const logout = await c.post('/api/session/logout', { accessToken: own.accessToken });
  assert(logout.status === 200 && logout.json().signedOut, 'own session can sign out');
  clean(
    await c.req('/api/reports/manager', {
      headers: { authorization: 'Bearer ' + own.accessToken },
    }),
    'own token',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
