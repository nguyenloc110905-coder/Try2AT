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
  clean(await c.post('/api/images', { content: 'cat ../.env', suffix: 'cgi' }), 'no signature');
  clean(await c.post('/api/images', { content: 'GIF89a\ncat ../.env', suffix: 'sh' }), 'sh suffix');
  const url = (
    await c.post('/api/images', { content: 'GIF89a\ncat ../.env', suffix: 'gif' })
  ).json().url;
  clean(await c.get('/' + url), 'served as image');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
