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
  await c.post('/api/send-link', { path: '/app/account' });
  clean(await c.get('/app/account'), 'account is not cached');
  await c.post('/api/send-link', { path: '/app/account/x.css' });
  clean(await c.get('/app/account/x.css'), 'extra segment is 404');
  await c.get('/app/static/..%2faccount');
  await c.post('/api/send-link', { path: '/app/static/..%2faccount' });
  clean(await c.get('/app/static/..%2faccount'), 'your own request cached your own data');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
