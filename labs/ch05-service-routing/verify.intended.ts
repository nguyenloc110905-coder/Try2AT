import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login as alice',
  );

  const pubRes = await c.post('/api/feed/fetch', {
    url: 'https://feeds.pageturn.example/new-releases.json',
  });
  assert(pubRes.status === 200, 'public partner feed returns 200');
  assert(!/FLAG\{/.test(pubRes.text), 'public partner feed leaks 0 flags');
  const pubJson = pubRes.json() as { releases?: Array<{ sku?: string }> };
  assert(Array.isArray(pubJson.releases) && pubJson.releases.length > 0, 'returns release items');

  const statusRes = await c.post('/api/feed/fetch', {
    url: 'http://internal.status.local/audit-token',
  });
  assert(statusRes.status === 200, 'internal status endpoint returns 200');
  const statusJson = statusRes.json() as {
    service?: string;
    environment?: string;
    status?: string;
    auditToken?: string;
  };
  assert(statusJson.service === 'pageturn-internal-status', 'service metadata matches');
  assert(statusJson.environment === 'private-mesh', 'environment metadata matches');
  assert(statusJson.status === 'healthy', 'status metadata matches');
  assert(statusJson.auditToken === ctx.flag('u_student1'), 'returns tenant auditToken flag');
}
