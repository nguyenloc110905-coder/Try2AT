import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (
      await anon.post('/api/webhook/check', {
        url: 'https://status.linenloom.example/ping',
      })
    ).status === 401,
    'anon blocked on webhook check',
  );

  const home = await anon.get('/');
  assert(!/FLAG\{/.test(home.text), 'home page leaks no flag');
  assert(!home.text.includes('ch90-exam-'), 'home page leaks no exam slug prefix');
  assert(!home.text.includes(ctx.labId), 'home page leaks no labId');

  const unauthPage = await anon.get('/webhook-check');
  assert(!unauthPage.text.includes('ch90-exam-'), '401 page leaks no exam slug prefix');
  assert(!unauthPage.text.includes(ctx.labId), '401 page leaks no labId');

  const noActor = await ctx.enter('u_noactor');
  const page = await noActor.get('/webhook-check');
  assert(page.status === 200 && !/FLAG\{/.test(page.text), 'webhook-check page leaks 0 flags');
  assert(!page.text.includes('ch90-exam-'), 'webhook-check page leaks no exam slug prefix');
  assert(!page.text.includes(ctx.labId), 'webhook-check page leaks no labId');

  assert(
    (
      await noActor.post('/api/webhook/check', {
        url: 'http://internal.vault.local/attestation',
      })
    ).status === 401,
    'unauthenticated tenant session blocked on internal vault attestation',
  );

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'candidate', password: 'candidate123' });
  await b.post('/api/login', { username: 'candidate', password: 'candidate123' });

  const badUrl = await a.post('/api/webhook/check', { url: 'https://evil.example/hook' });
  assert(badUrl.status === 400, 'unsupported URL returns 400');

  const missingUrl = await a.post('/api/webhook/check', {});
  assert(missingUrl.status === 400, 'missing URL returns 400');

  const ping = await a.post('/api/webhook/check', {
    url: 'https://status.linenloom.example/ping',
  });
  assert(ping.status === 200 && !/FLAG\{/.test(ping.text), 'public ping leaks 0 flags');
  assert(
    !ping.text.includes('internal.vault.local') && !ping.text.includes('vault attestation'),
    'public ping response does not spoil internal vault hostname',
  );

  const rB = await b.post('/api/webhook/check', {
    url: 'http://internal.vault.local/attestation',
  });
  assert(rB.status === 200, 'tenant B internal vault check succeeds');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.json().body?.attestation === ctx.flag('u_b'), 'tenant B gets own flag');
}
