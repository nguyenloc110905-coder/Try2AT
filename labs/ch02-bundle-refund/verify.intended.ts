import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  for (let order = 1; order <= 3; order++) {
    await c.post('/api/bundle', {});
    await c.post('/api/return', { order, item: 'camera' });
    await c.post('/api/return', { order, item: 'lens' });
  }
  const r = await c.post('/api/ticket', {});
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
