import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  // Unauthenticated callers without tenant session are rejected
  const anon = ctx.anon();
  assert((await anon.get('/api/account/export-key')).status === 401, 'anon export-key rejected');
  assert(
    (
      await anon.req('/api/account/export-key', {
        headers: { origin: 'https://partner-preview.example' },
      })
    ).status === 401,
    'anon cross-origin export-key rejected',
  );
  assert((await anon.get('/partner-access')).status === 401, 'anon partner-access rejected');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  // Tenant session without signed-in actor cannot access /api/account/export-key
  const a = await ctx.enter('u_cors_a');
  const noActor = await a.req('/api/account/export-key', {
    headers: { origin: 'https://partner-preview.example' },
  });
  assert(noActor.status === 401, 'tenant without actor login rejected on export-key');
  assert(!/FLAG\{/.test(noActor.text), 'no flag when actor not logged in');

  // Sign in as alice and verify normal storefront routes never expose the flag
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'alice login',
  );

  const home = await a.get('/');
  assert(home.status === 200, 'storefront homepage loads');
  assert(!/FLAG\{/.test(home.text), 'homepage never leaks flag');

  const partnerPage = await a.get('/partner-access');
  assert(partnerPage.status === 200, 'partner-access page loads');
  assert(!/FLAG\{/.test(partnerPage.text), 'partner-access page never leaks flag');

  const products = await a.get('/api/products');
  assert(products.status === 200, 'products API loads');
  assert(!/FLAG\{/.test(products.text), 'products API never leaks flag');

  // Same-origin request without Origin header does not reflect CORS headers or expose flag
  const sameOrigin = await a.get('/api/account/export-key');
  assert(sameOrigin.status === 200, 'same-origin export-key returns 200');
  assert(
    sameOrigin.headers.get('access-control-allow-origin') === null,
    'no ACAO header without Origin',
  );
  assert(!/FLAG\{/.test(sameOrigin.text), 'same-origin preview leaks no flag');

  // Trusted partner origin is expected to be permitted and must NOT issue the completion token
  const trustedPartner = await a.req('/api/account/export-key', {
    headers: { origin: 'https://partners.tradehub.local' },
  });
  assert(trustedPartner.status === 200, 'trusted partner origin export-key returns 200');
  assert(
    trustedPartner.headers.get('access-control-allow-origin') === 'https://partners.tradehub.local',
    'trusted partner origin receives expected ACAO header',
  );
  assert(
    trustedPartner.json().policyStatus === 'trusted-partner-origin',
    'trusted partner origin reports trusted-partner-origin policy status',
  );
  assert(!/FLAG\{/.test(trustedPartner.text), 'trusted partner origin must NOT return flag token');
  assert(
    trustedPartner.json().auditKey === undefined,
    'trusted partner origin must NOT include auditKey token',
  );

  // Non-HTTP Origin values are not reflected
  const invalidOrigin = await a.req('/api/account/export-key', {
    headers: { origin: 'ftp://invalid.example' },
  });
  assert(invalidOrigin.status === 200, 'invalid origin handled safely');
  assert(
    invalidOrigin.headers.get('access-control-allow-origin') === null,
    'invalid origin scheme not reflected',
  );
  assert(!/FLAG\{/.test(invalidOrigin.text), 'invalid origin leaks no flag');

  // Tenant isolation check
  const b = await ctx.enter('u_cors_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant B login',
  );
  const resB = await b.req('/api/account/export-key', {
    headers: { origin: 'https://partner-preview.example' },
  });
  assert(resB.status === 200, 'tenant B cross-origin export-key succeeds');
  assert(!resB.text.includes(ctx.flag('u_cors_a')), 'tenant B cannot see tenant A flag');
  assert(resB.text.includes(ctx.flag('u_cors_b')), 'tenant B receives own flag');
}
