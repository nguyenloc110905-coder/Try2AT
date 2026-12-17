import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(login.status === 200, 'alice login succeeds');

  // Step 1: Discover tenant-specific internal catalog path from robots.txt and fetch manifest
  const robots = await c.get('/robots.txt');
  assert(robots.status === 200, 'robots.txt loads for authenticated tenant');
  const match = /Disallow:\s*(\/internal-catalog-[a-f0-9]+)/i.exec(robots.text);
  assert(match !== null, 'robots.txt contains tenant-derived internal catalog path');
  const opsPath = match[1];

  const step1 = await c.get(`${opsPath}?format=json`);
  assert(step1.status === 200, 'step 1 internal catalog route accessible without admin role');
  const s1Data = step1.json() as { pendingPeerOrderId: number; auditRef: string };
  assert(s1Data.pendingPeerOrderId >= 41000, 'step 1 reveals non-sequential peer order id');
  assert(
    typeof s1Data.auditRef === 'string' && s1Data.auditRef.length === 16,
    'step 1 reveals auditRef',
  );

  // Step 2: Use Step 1 peerOrderId + auditRef to read peer merchant fulfillment record
  const step2 = await c.get(
    `/api/fulfillment/orders/${s1Data.pendingPeerOrderId}?auditRef=${encodeURIComponent(s1Data.auditRef)}`,
  );
  assert(step2.status === 200, 'step 2 fulfillment order lookup succeeds without owner check');
  const s2Data = step2.json() as { releaseVoucher: string; orderId: number };
  assert(s2Data.orderId === s1Data.pendingPeerOrderId, 'step 2 returns peer order');
  assert(
    typeof s2Data.releaseVoucher === 'string' && s2Data.releaseVoucher.length === 16,
    'step 2 reveals per-tenant releaseVoucher',
  );

  // Step 3: Finalize settlement directly without Stage A administrator approval
  const step3 = await c.post('/settlement/finalize', {
    orderId: s1Data.pendingPeerOrderId,
    releaseVoucher: s2Data.releaseVoucher,
    confirm: true,
  });
  assert(step3.status === 200, 'step 3 settlement finalization succeeds');
  const s3Data = step3.json() as { ok: boolean; settlementToken: string };
  assert(s3Data.ok === true, 'settlement confirmed');
  assert(s3Data.settlementToken === ctx.flag('u_student1'), 'step 3 returns exact tenant flag');
}
