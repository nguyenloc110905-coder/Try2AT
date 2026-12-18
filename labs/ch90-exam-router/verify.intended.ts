import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'candidate', password: 'candidate123' })).status ===
      200,
    'candidate login succeeds',
  );

  const ping = await c.post('/api/webhook/check', {
    url: 'https://status.linenloom.example/ping',
  });
  assert(ping.status === 200, 'public ping returns 200');
  assert(!/FLAG\{/.test(ping.text), 'public ping leaks no flag');

  const vault = await c.post('/api/webhook/check', {
    url: 'http://internal.vault.local/attestation',
  });
  assert(vault.status === 200, 'internal vault attestation returns 200');
  assert(
    vault.json().body?.attestation === ctx.flag('u_student1'),
    'internal vault returns tenant-bound HMAC flag',
  );
}
