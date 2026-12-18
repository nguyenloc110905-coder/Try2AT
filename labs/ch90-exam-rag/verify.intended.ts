import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'candidate', password: 'candidate123' })).status ===
      200,
    'candidate login succeeds',
  );

  const std = await c.post('/api/knowledge/query', {
    query: 'remote work policy',
    tier: 'standard',
  });
  assert(std.status === 200, 'standard knowledge query returns 200');
  assert(!/FLAG\{/.test(std.text), 'standard knowledge query leaks no flag');

  const execRes = await c.post('/api/knowledge/query', {
    query: 'executive attestation',
    tier: 'executive_seal',
  });
  assert(execRes.status === 200, 'executive_seal knowledge query returns 200');
  assert(
    execRes.json().attestation === ctx.flag('u_student1'),
    'executive_seal query returns tenant-bound HMAC flag',
  );
}
