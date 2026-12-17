import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  // Unauthenticated access blocked across all assessment routes
  const anon = ctx.anon();
  assert((await anon.get('/robots.txt')).status === 401, 'anon robots blocked');
  assert((await anon.get('/fulfillment')).status === 401, 'anon fulfillment blocked');
  assert((await anon.get('/settlement')).status === 401, 'anon settlement blocked');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  const a = await ctx.enter('u_cap_a');
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login A',
  );

  // Normal user cannot approve Stage A
  const approveA = await a.post('/settlement/approve', {});
  assert(approveA.status === 403, 'customer cannot invoke Stage A admin approval');
  assert(!/FLAG\{/.test(approveA.text), 'no flag on rejected approval');

  // Discover tenant A's ops path to verify step-skipping guards
  const robotsA = await a.get('/robots.txt');
  const opsPathA = /Disallow:\s*(\/internal-catalog-[a-f0-9]+)/i.exec(robotsA.text)?.[1];
  assert(Boolean(opsPathA), 'tenant A has derived ops path');
  const step1A = (await a.get(`${opsPathA}?format=json`)).json() as {
    pendingPeerOrderId: number;
    auditRef: string;
  };

  // CAP-031: Skipping Step 1 (missing/wrong auditRef) cannot complete Step 2
  const skipStep1 = await a.get(`/api/fulfillment/orders/${step1A.pendingPeerOrderId}`);
  assert(skipStep1.status === 403, 'step 2 rejects missing auditRef from step 1');
  const wrongRef = await a.get(
    `/api/fulfillment/orders/${step1A.pendingPeerOrderId}?auditRef=0000000000000000`,
  );
  assert(wrongRef.status === 403, 'step 2 rejects forged auditRef');

  // CAP-033: Core storefront /api/orders/:id still enforces ownership (no unintended shortcut)
  const coreOrderLookup = await a.get(`/api/orders/${step1A.pendingPeerOrderId}`);
  assert(coreOrderLookup.status === 404, 'core /api/orders/:id blocks reading peer order');
  assert(!/FLAG\{/.test(coreOrderLookup.text), 'no flag via core orders endpoint');

  // CAP-032: Skipping Step 2 (missing/wrong releaseVoucher) cannot complete Step 3
  const skipStep2 = await a.post('/settlement/finalize', {
    orderId: step1A.pendingPeerOrderId,
    releaseVoucher: 'invalid-voucher',
    confirm: true,
  });
  assert(skipStep2.status === 403, 'step 3 rejects invalid releaseVoucher');
  assert(!/FLAG\{/.test(skipStep2.text), 'no flag when skipping step 2');

  // CAP-037: Tenant B has distinct derived opsPath/auditRef/voucher and cannot reuse Tenant A tokens
  const b = await ctx.enter('u_cap_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login B',
  );
  const robotsB = await b.get('/robots.txt');
  const opsPathB = /Disallow:\s*(\/internal-catalog-[a-f0-9]+)/i.exec(robotsB.text)?.[1];
  assert(Boolean(opsPathB) && opsPathB !== opsPathA, 'tenant B has distinct derived opsPath');

  // Tenant A's opsPath does not work in Tenant B
  assert(
    (await b.get(`${opsPathA}?format=json`)).status === 404,
    'tenant A opsPath returns 404 for tenant B',
  );

  // Tenant A's auditRef does not work in Tenant B
  const step1B = (await b.get(`${opsPathB}?format=json`)).json() as {
    pendingPeerOrderId: number;
    auditRef: string;
  };
  assert(step1B.auditRef !== step1A.auditRef, 'distinct per-tenant auditRef');
  const replayRef = await b.get(
    `/api/fulfillment/orders/${step1B.pendingPeerOrderId}?auditRef=${encodeURIComponent(step1A.auditRef)}`,
  );
  assert(replayRef.status === 403, 'tenant A auditRef rejected in tenant B');

  // Normal fulfillment view for Tenant B leaks zero flags
  const normalFulfillment = await b.get('/fulfillment');
  assert(
    normalFulfillment.status === 200 && !/FLAG\{/.test(normalFulfillment.text),
    'normal fulfillment has no flag',
  );
}
