import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  for (let i = 0; i < 8; i++) {
    await c.post('/api/exchange', { from: 'VND', amount: 120 });
    await c.post('/api/exchange', { from: 'USD', amount: 0.01 });
  }
  const r = await c.post('/api/pass', {});
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
