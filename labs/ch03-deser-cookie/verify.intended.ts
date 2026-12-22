import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const s = JSON.parse(
    Buffer.from((await c.post('/api/login', {})).json().session, 'base64').toString(),
  );
  const r = await c.req('/api/ledger', {
    headers: {
      'x-session': Buffer.from(JSON.stringify({ ...s, role: 'auditor' })).toString('base64'),
    },
  });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
