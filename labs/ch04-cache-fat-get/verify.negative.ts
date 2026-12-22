import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/workbench')).status === 401, 'anonymous request must be rejected');
  assert((await anon.get('/enter')).status === 401, '/enter without token');
  assert(
    (await anon.get('/enter?token=' + ctx.forgeToken('wrong-secret', 'u_x'))).status === 401,
    'forged token',
  );

  const c = await ctx.enter('u_normal');
  const clean = (r: { text: string }, what: string) =>
    assert(
      !r.text.includes(ctx.flag('u_normal')),
      what + ' must not reveal the flag: ' + r.text.slice(0, 600),
    );
  clean(await c.get('/workbench'), 'workbench');
  await c.post('/api/raw', {
    request:
      'GET /app/bootstrap.js?api=https://api.attacker.example HTTP/1.1\nHost: www.northwind.example\n\n',
  });
  await c.post('/api/member-visit', {});
  clean(await c.get('/api/attacker-log'), 'query parameter has its own cache key');
  const evil = 'api=https://api.attacker.example';
  await c.post('/api/raw', {
    request:
      'GET /app/bootstrap.js HTTP/1.1\nHost: www.northwind.example\nContent-Length: ' +
      evil.length +
      '\n\n' +
      evil,
  });
  await c.post('/api/member-visit', {});
  clean(await c.get('/api/attacker-log'), 'entry still fresh, poison not stored');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
