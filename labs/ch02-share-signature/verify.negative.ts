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
  clean(
    await c.post('/api/share', { name: 'vault7', expires: '2000000000' }),
    'sharing admin file',
  );
  clean(await c.post('/api/files', { name: 'vault7' }), 'name reuse');
  await c.post('/api/files', { name: 'mine', content: 'x' });
  const link = (await c.post('/api/share', { name: 'mine', expires: '2000000000' })).json();
  clean(
    await c.get('/api/download?name=vault7&expires=2000000000&sig=' + link.sig),
    'reused signature',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
