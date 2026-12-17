import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  const home = await c.get('/');
  assert(home.status === 200, 'home loads');
  const diag = await c.get('/diagnostics');
  assert(diag.status === 200, 'diagnostics loads');
  assert(diag.text.includes(ctx.flag('u_student1')), 'contains tenant flag');
}
