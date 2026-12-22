import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const patch = (body: unknown) =>
    c.req('/api/prefs', { method: 'PATCH', body: JSON.stringify(body) });
  await patch({ tier: 'enterprise' });
  await patch({ $rename: { 'prefs.tier': 'plan' } });
  const r = await c.get('/api/export');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
