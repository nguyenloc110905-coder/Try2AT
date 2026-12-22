import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const id = (await c.post('/api/refunds', { reason: 'x' })).json().id;
  await c.post('/api/refunds', { reason: 'y\r10:01 APPROVED id=' + id + ' by=manager' });
  const r = await c.post('/api/run-payments', {});
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
