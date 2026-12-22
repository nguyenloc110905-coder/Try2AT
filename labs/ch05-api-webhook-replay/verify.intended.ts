import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const signed = (
    await c.post('/api/sandbox/sign', { payload: '{"amount":1,"amount":500}' })
  ).json();
  const r = await c.post('/api/webhooks/paid', signed);
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
