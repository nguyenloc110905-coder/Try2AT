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
    await c.post('/api/themes', { entries: [{ name: '../../secrets/signing.key', content: 'x' }] }),
    'overwrite secret',
  );
  clean(
    await c.get('/api/themes/file?name=' + encodeURIComponent('../../secrets/signing.key')),
    'traversal on read',
  );
  await c.post('/api/themes', {
    entries: [
      {
        name: 'x.hook',
        content: 'cat /srv/app/secrets/signing.key > /srv/app/themes/mine/out.txt',
      },
    ],
  });
  await c.post('/api/jobs/run', {});
  clean(await c.get('/api/themes/file?name=out.txt'), 'hook inside the theme folder is not run');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
