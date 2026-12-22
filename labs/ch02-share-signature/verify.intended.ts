import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/api/files', { name: 'vault', content: 'x' });
  const link = (await c.post('/api/share', { name: 'vault', expires: '72000000000' })).json();
  const r = await c.get('/api/download?name=vault7&expires=2000000000&sig=' + link.sig);
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
