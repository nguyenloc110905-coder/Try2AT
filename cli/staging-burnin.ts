// Automated Staging Burn-In & 100-User Concurrent Load Verification Harness.
// Run: npm run staging:burnin
import assert from 'node:assert/strict';
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign as cryptoSign,
  X509Certificate,
  type KeyObject,
} from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { SignedXml } from 'xml-crypto';
import { BotService, MockBotRunner, createBotApp } from '../apps/bot/index.ts';
import { createServerlessLabHandler } from '../apps/lab-shop/serverless.ts';
import {
  ContainerSpecRuntimeAdapter,
  InMemoryContainerEngineDriver,
  Orchestrator,
  createOrchestratorApp,
} from '../apps/orchestrator/index.ts';
import { createPortalApp } from '../apps/portal/app.ts';
import { signStripeWebhook } from '../apps/portal/billing.ts';
import { loadConfig } from '../apps/portal/config.ts';
import { labSecret } from '../core/crypto.ts';
import { INTERNAL_KEY_HEADER } from '../core/internal-contract.ts';
import { MemoryStore } from '../core/store.ts';
import {
  OtlpTraceExporter,
  clearRecordedSpans,
  setGlobalOtlpExporter,
  type OtlpTracePayload,
} from '../core/telemetry.ts';
import { Client } from './harness.ts';

export type BurnInPillarName =
  | 'billing_lifecycle'
  | 'org_sso_privacy'
  | 'exam_cert_revocation'
  | 'runtime_bot_health'
  | 'otlp_delivery'
  | 'load_100_users';

export interface BurnInCheckResult {
  name: BurnInPillarName;
  passed: boolean;
  durationMs: number;
  details: Record<string, unknown>;
  error?: string;
}

export interface Load100Metrics {
  learners: number;
  requests: number;
  concurrency: number;
  elapsedMs: number;
  reqPerSec: number;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  errors: number;
  errorRate: number;
  p95BudgetMs: number;
}

export interface StagingBurnInReport {
  ok: boolean;
  startedAt: string;
  durationMs: number;
  passedCount: number;
  totalChecks: number;
  checks: Record<BurnInPillarName, BurnInCheckResult>;
  loadMetrics: Load100Metrics | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function listenLoopback(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return (server.address() as AddressInfo).port;
}

async function closeServer(server: Server | null | undefined): Promise<void> {
  if (!server || !server.listening) return;
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------------------
// Minimal RFC 5280 self-signed X.509 generator & Exclusive C14N SAML signer
// ---------------------------------------------------------------------------
function derLen(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content]);
}

function derSeq(...items: Buffer[]): Buffer {
  return derTag(0x30, Buffer.concat(items));
}

function derSet(...items: Buffer[]): Buffer {
  return derTag(0x31, Buffer.concat(items));
}

function derInt(val: number | Buffer): Buffer {
  let buf = typeof val === 'number' ? Buffer.from([val]) : val;
  if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0x00]), buf]);
  return derTag(0x02, buf);
}

function derBitString(content: Buffer): Buffer {
  return derTag(0x03, Buffer.concat([Buffer.from([0x00]), content]));
}

function derOid(oidStr: string): Buffer {
  const parts = oidStr.split('.').map(Number);
  const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) {
    let v = parts[i];
    const enc: number[] = [v & 0x7f];
    v >>= 7;
    while (v > 0) {
      enc.unshift((v & 0x7f) | 0x80);
      v >>= 7;
    }
    out.push(...enc);
  }
  return derTag(0x06, Buffer.from(out));
}

function derUtf8(str: string): Buffer {
  return derTag(0x0c, Buffer.from(str, 'utf8'));
}

function derUtcTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yy = String(date.getUTCFullYear()).slice(-2);
  const str = `${yy}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  return derTag(0x17, Buffer.from(str, 'ascii'));
}

function generateSelfSignedX509Keypair(cn: string): {
  privateKey: KeyObject;
  privateKeyPem: string;
  certPem: string;
  fingerprintSha256: string;
} {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const sha256WithRsaOid = derSeq(derOid('1.2.840.113549.1.1.11'), derTag(0x05, Buffer.alloc(0)));
  const subject = derSeq(derSet(derSeq(derOid('2.5.4.3'), derUtf8(cn))));
  const validity = derSeq(
    derUtcTime(new Date(Date.now() - 3600_000)),
    derUtcTime(new Date(Date.now() + 365 * 86_400_000)),
  );
  const versionV3 = derTag(0xa0, derInt(2));
  const serial = derInt(Buffer.from([0x24, 0x68, 0x13, 0x57]));
  const tbsCert = derSeq(versionV3, serial, sha256WithRsaOid, subject, validity, subject, spkiDer);
  const sig = cryptoSign('RSA-SHA256', tbsCert, privateKey);
  const certDer = derSeq(tbsCert, sha256WithRsaOid, derBitString(sig));
  const x509 = new X509Certificate(certDer);
  const fingerprintSha256 = createHash('sha256').update(x509.raw).digest('hex').toUpperCase();
  return {
    privateKey,
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    certPem: x509.toString(),
    fingerprintSha256,
  };
}

function buildSignedSamlResponse(params: {
  issuer: string;
  audience: string;
  email: string;
  displayName: string;
  notBefore: string;
  notOnOrAfter: string;
  privateKeyPem: string;
  certPem: string;
  assertionId: string;
  responseId: string;
}): string {
  const unsignedXml = [
    `<samlp:Response Version="2.0" xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="${params.responseId}" xmlns:extra="urn:example:unused">`,
    `  <saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">${params.issuer}</saml:Issuer>`,
    `  <saml:Assertion Version="2.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ID="${params.assertionId}" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" IssueInstant="${params.notBefore}">`,
    `    <saml:Issuer>${params.issuer}</saml:Issuer>`,
    '    <!-- Exclusive C14N burn-in comment -->',
    '    <saml:Subject>',
    `      <saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${params.email}</saml:NameID>`,
    '    </saml:Subject>',
    `    <saml:Conditions NotOnOrAfter="${params.notOnOrAfter}" NotBefore="${params.notBefore}">`,
    '      <saml:AudienceRestriction>',
    `        <saml:Audience>${params.audience}</saml:Audience>`,
    '      </saml:AudienceRestriction>',
    '    </saml:Conditions>',
    '    <saml:AttributeStatement>',
    '      <saml:Attribute Name="displayName">',
    `        <saml:AttributeValue>${params.displayName}</saml:AttributeValue>`,
    '      </saml:Attribute>',
    '    </saml:AttributeStatement>',
    '  </saml:Assertion>',
    '</samlp:Response>',
  ].join('\n');

  const signer = new SignedXml({
    privateKey: params.privateKeyPem,
    publicCert: params.certPem,
    canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
  });
  signer.addReference({
    xpath: "//*[local-name(.)='Assertion']",
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/2001/10/xml-exc-c14n#',
    ],
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
  });
  signer.computeSignature(unsignedXml, {
    location: {
      reference: "//*[local-name(.)='Assertion']/*[local-name(.)='Issuer']",
      action: 'after',
    },
  });
  return Buffer.from(signer.getSignedXml(), 'utf8').toString('base64');
}

async function runPillar(
  name: BurnInPillarName,
  fn: () => Promise<Record<string, unknown>>,
): Promise<BurnInCheckResult> {
  const startedAt = performance.now();
  try {
    const details = await fn();
    return {
      name,
      passed: true,
      durationMs: round2(performance.now() - startedAt),
      details,
    };
  } catch (err) {
    return {
      name,
      passed: false,
      durationMs: round2(performance.now() - startedAt),
      details: {},
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function postSignedStripeWebhook(
  portalBase: string,
  webhookSecret: string,
  payload: Record<string, unknown>,
) {
  const rawBody = JSON.stringify(payload);
  const sig = signStripeWebhook(rawBody, webhookSecret);
  const res = await fetch(`${portalBase}/api/billing/webhooks/stripe`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'stripe-signature': sig,
    },
    body: rawBody,
  });
  const text = await res.text();
  return {
    status: res.status,
    json: JSON.parse(text) as Record<string, unknown>,
  };
}

/** Pillar 1: Full Stripe HMAC billing lifecycle + duplicate replay idempotency. */
async function verifyBillingLifecycle(
  portalBase: string,
  stripeWebhookSecret: string,
): Promise<Record<string, unknown>> {
  const uid = 'u_burn_billing';
  const client = new Client(portalBase);
  const loginRes = await client.req('/api/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': '10.80.1.1' },
    body: JSON.stringify({ code: 'burn_code_billing' }),
  });
  assert.equal(loginRes.status, 200, 'Billing learner login failed');

  const checkoutPayload = {
    id: 'evt_burn_checkout_pro_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_burn_1',
        customer: 'cus_burn_01',
        subscription: 'sub_burn_01',
        amount_total: 2900,
        currency: 'usd',
        metadata: { uid, planId: 'pro' },
      },
    },
  };

  const first = await postSignedStripeWebhook(portalBase, stripeWebhookSecret, checkoutPayload);
  assert.equal(first.status, 200);
  assert.equal(first.json.duplicate, false);
  const firstEnt = first.json.entitlement as { plan: string; status: string };
  assert.equal(firstEnt.plan, 'pro');
  assert.equal(firstEnt.status, 'active');

  const meActive = await client.get('/api/billing/me');
  assert.equal(meActive.status, 200);
  assert.equal((meActive.json() as { plan: string }).plan, 'pro');

  // Replay exact same Stripe event -> must be idempotent
  const replay = await postSignedStripeWebhook(portalBase, stripeWebhookSecret, checkoutPayload);
  assert.equal(replay.status, 200);
  assert.equal(replay.json.duplicate, true);
  const meAfterReplay = await client.get('/api/billing/me');
  assert.equal((meAfterReplay.json() as { receipts: unknown[] }).receipts.length, 1);

  // Payment failure -> past_due
  const failed = await postSignedStripeWebhook(portalBase, stripeWebhookSecret, {
    id: 'evt_burn_payment_failed_1',
    type: 'invoice.payment_failed',
    data: {
      object: {
        customer: 'cus_burn_01',
        subscription: 'sub_burn_01',
        subscription_details: { metadata: { uid } },
      },
    },
  });
  assert.equal(failed.status, 200);
  assert.equal(failed.json.duplicate, false);
  assert.equal((failed.json.entitlement as { status: string }).status, 'past_due');

  // Subscription deleted -> downgraded to free / canceled
  const canceled = await postSignedStripeWebhook(portalBase, stripeWebhookSecret, {
    id: 'evt_burn_sub_deleted_1',
    type: 'customer.subscription.deleted',
    data: {
      object: {
        id: 'sub_burn_01',
        customer: 'cus_burn_01',
        metadata: { uid },
      },
    },
  });
  assert.equal(canceled.status, 200);
  assert.equal(canceled.json.duplicate, false);
  const canceledEnt = canceled.json.entitlement as { plan: string; status: string };
  assert.equal(canceledEnt.plan, 'free');
  assert.equal(canceledEnt.status, 'canceled');

  return {
    checkoutPlan: firstEnt.plan,
    idempotent: replay.json.duplicate === true,
    pastDueStatus: 'past_due',
    downgradedPlan: canceledEnt.plan,
    downgradedStatus: canceledEnt.status,
  };
}

/** Pillar 2: B2B Org invite consent privacy + SAML 2.0 Exclusive C14N & assertion replay guard. */
async function verifyOrgSsoPrivacy(
  portalBase: string,
  stripeWebhookSecret: string,
  webOrigin: string,
): Promise<Record<string, unknown>> {
  const ownerUid = 'u_burn_owner';
  const ownerClient = new Client(portalBase);
  const ownerLogin = await ownerClient.req('/api/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': '10.80.2.1' },
    body: JSON.stringify({ code: 'burn_code_owner' }),
  });
  assert.equal(ownerLogin.status, 200);

  const inviteeClient = new Client(portalBase);
  const inviteeLogin = await inviteeClient.req('/api/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': '10.80.2.2' },
    body: JSON.stringify({ code: 'burn_code_invitee' }),
  });
  assert.equal(inviteeLogin.status, 200);

  // Upgrade owner to enterprise via signed Stripe webhook
  const upgrade = await postSignedStripeWebhook(portalBase, stripeWebhookSecret, {
    id: 'evt_burn_enterprise_owner',
    type: 'checkout.session.completed',
    data: {
      object: {
        customer: 'cus_burn_ent',
        subscription: 'sub_burn_ent',
        amount_total: 9900,
        currency: 'usd',
        metadata: { uid: ownerUid, planId: 'enterprise' },
      },
    },
  });
  assert.equal(upgrade.status, 200);
  assert.equal((upgrade.json.entitlement as { plan: string }).plan, 'enterprise');

  const orgSlug = 'burnin-corp';
  const createOrgRes = await ownerClient.post('/api/orgs', {
    name: 'BurnIn Security Corp',
    slug: orgSlug,
    ssoDomain: 'burnin-corp.test',
  });
  assert.equal(createOrgRes.status, 201);
  const orgId = (createOrgRes.json() as { organization: { id: string } }).organization.id;

  const inviteeEmail = 'invitee@burnin-corp.test';
  const inviteRes = await ownerClient.post(`/api/orgs/${orgId}/members`, {
    email: inviteeEmail,
    displayName: 'BurnIn Invitee',
    role: 'member',
  });
  assert.equal(inviteRes.status, 202);
  const inviteId = (inviteRes.json() as { invite: { id: string } }).invite.id;

  // Before consent: invitee MUST NOT appear in /leaderboard or /report.csv
  const lbBefore = await ownerClient.get(`/api/orgs/${orgId}/leaderboard`);
  assert.equal(lbBefore.status, 200);
  const lbBeforeList = (lbBefore.json() as { leaderboard: Array<{ uid: string }> }).leaderboard;
  assert.equal(
    lbBeforeList.some((m) => m.uid === 'u_burn_invitee'),
    false,
    'Pending invitee leaked into org leaderboard before consent',
  );

  const csvBefore = await ownerClient.get(`/api/orgs/${orgId}/report.csv`);
  assert.equal(csvBefore.status, 200);
  assert.equal(
    csvBefore.text.includes(inviteeEmail) || csvBefore.text.includes('u_burn_invitee'),
    false,
    'Pending invitee leaked into CISO report CSV before consent',
  );

  // Accept invite -> member now appears
  const acceptRes = await inviteeClient.post(`/api/orgs/${orgId}/invites/${inviteId}/accept`, {});
  assert.equal(acceptRes.status, 200);

  const lbAfter = await ownerClient.get(`/api/orgs/${orgId}/leaderboard`);
  assert.equal(lbAfter.status, 200);
  const lbAfterList = (lbAfter.json() as { leaderboard: Array<{ uid: string }> }).leaderboard;
  assert.equal(
    lbAfterList.some((m) => m.uid === 'u_burn_invitee'),
    true,
    'Consented member missing from org leaderboard',
  );

  const csvAfter = await ownerClient.get(`/api/orgs/${orgId}/report.csv`);
  assert.equal(csvAfter.status, 200);
  assert.equal(csvAfter.text.includes('BurnIn Invitee'), true);

  // Configure SAML 2.0 SSO with RSA X.509 certificate fingerprint
  const samlKeypair = generateSelfSignedX509Keypair('idp.burnin-corp.test');
  const ssoCfgRes = await ownerClient.req(`/api/orgs/${orgId}/sso`, {
    method: 'PUT',
    body: JSON.stringify({
      protocol: 'saml2',
      enabled: true,
      allowedDomain: 'burnin-corp.test',
      idpEntityId: 'urn:burnin:idp',
      ssoUrl: 'https://idp.burnin-corp.test/sso',
      certificateFingerprint: samlKeypair.fingerprintSha256,
    }),
  });
  assert.equal(ssoCfgRes.status, 200);

  const now = Date.now();
  const samlResponseB64 = buildSignedSamlResponse({
    issuer: 'urn:burnin:idp',
    audience: `${webOrigin}/api/auth/saml/${orgSlug}/metadata`,
    email: 'saml.sso@burnin-corp.test',
    displayName: 'SAML BurnIn Analyst',
    notBefore: new Date(now - 60_000).toISOString(),
    notOnOrAfter: new Date(now + 5 * 60_000).toISOString(),
    privateKeyPem: samlKeypair.privateKeyPem,
    certPem: samlKeypair.certPem,
    assertionId: '_burn_saml_assert_01',
    responseId: '_burn_saml_resp_01',
  });

  const postAcs = () =>
    fetch(`${portalBase}/api/auth/saml/${orgSlug}/acs`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ SAMLResponse: samlResponseB64 }).toString(),
      redirect: 'manual',
    });

  const acsOk = await postAcs();
  assert.equal(acsOk.status, 302);
  const psessMatch = /psess=[^;]+/.exec(acsOk.headers.get('set-cookie') ?? '');
  assert.ok(psessMatch, 'SAML ACS did not issue psess session cookie');

  const meSaml = await fetch(`${portalBase}/api/me`, {
    headers: { cookie: psessMatch[0] },
  });
  assert.equal(meSaml.status, 200);
  assert.equal(((await meSaml.json()) as { email: string }).email, 'saml.sso@burnin-corp.test');

  // Exact same signed SAMLResponse replay MUST be rejected with 401 assertion_replayed
  const acsReplay = await postAcs();
  assert.equal(acsReplay.status, 401);
  const replayJson = (await acsReplay.json()) as { code?: string };
  assert.equal(replayJson.code, 'assertion_replayed');

  return {
    orgId,
    nonConsentedExcluded: true,
    consentedIncluded: true,
    samlAcsIssuedPsess: true,
    samlReplayRejectedCode: replayJson.code,
  };
}

/** Pillar 3: Exam-only isolation (141 public labs, 0 ch90-exam-*) & certificate revocation lifecycle. */
async function verifyExamCertRevocation(
  portalBase: string,
  store: MemoryStore,
): Promise<Record<string, unknown>> {
  const certClient = new Client(portalBase);
  const certLogin = await certClient.req('/api/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': '10.80.3.1' },
    body: JSON.stringify({ code: 'burn_code_cert' }),
  });
  assert.equal(certLogin.status, 200);

  const staffClient = new Client(portalBase);
  const staffLogin = await staffClient.req('/api/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': '10.80.3.2' },
    body: JSON.stringify({ code: 'burn_code_staff' }),
  });
  assert.equal(staffLogin.status, 200);

  // Verify public catalog has strictly 141 practice labs and 0 ch90-exam-* targets
  const labsRes = await certClient.get('/api/labs');
  assert.equal(labsRes.status, 200);
  const labs = labsRes.json() as Array<{ id: string; examOnly?: boolean }>;
  assert.equal(labs.length, 141, `Expected 141 public practice labs, got ${labs.length}`);
  const examLeak = labs.filter((l) => l.id.startsWith('ch90-exam-') || l.examOnly);
  assert.equal(examLeak.length, 0, 'Exam-only targets leaked into /api/labs');

  // Complete owasp-core path labs in store to issue an official certificate via GET /api/paths/owasp-core
  const now = Date.now();
  for (const labId of ['ch01-orders-idor', 'ch01-info-errors', 'ch01-admin-access']) {
    await store.putProgress('u_burn_cert', labId, {
      firstOpenAt: now - 120_000,
      lastActivityAt: now - 30_000,
      activeMinutes: 5,
      wrongSubmits: 0,
      solvedAt: now - 10_000,
    });
  }

  const pathRes = await certClient.get('/api/paths/owasp-core');
  assert.equal(pathRes.status, 200);
  const pathJson = pathRes.json() as { certificateId?: string | null };
  const certId = pathJson.certificateId;
  assert.ok(certId, 'Expected certificate to be issued on path completion');

  const verifyOk = await fetch(`${portalBase}/api/verify/${encodeURIComponent(certId)}`);
  assert.equal(verifyOk.status, 200);
  const verifyOkJson = (await verifyOk.json()) as { valid: boolean; revoked: boolean };
  assert.equal(verifyOkJson.valid, true);
  assert.equal(verifyOkJson.revoked, false);

  const pdfOk = await fetch(`${portalBase}/api/certificates/${encodeURIComponent(certId)}/pdf`);
  assert.equal(pdfOk.status, 200);
  assert.match(pdfOk.headers.get('content-type') ?? '', /application\/pdf/i);
  await pdfOk.arrayBuffer();

  // Revoke certificate as staff
  const revokeRes = await staffClient.post(
    `/api/admin/certificates/${encodeURIComponent(certId)}/revoke`,
    { reason: 'Staging burn-in revocation verification' },
  );
  assert.equal(revokeRes.status, 200);
  const revokeJson = revokeRes.json() as { revoked: boolean; valid: boolean };
  assert.equal(revokeJson.revoked, true);
  assert.equal(revokeJson.valid, false);

  const verifyRevoked = await fetch(`${portalBase}/api/verify/${encodeURIComponent(certId)}`);
  assert.equal(verifyRevoked.status, 200);
  const verifyRevokedJson = (await verifyRevoked.json()) as { valid: boolean; revoked: boolean };
  assert.equal(verifyRevokedJson.revoked, true);
  assert.equal(verifyRevokedJson.valid, false);

  const pdfRevoked = await fetch(
    `${portalBase}/api/certificates/${encodeURIComponent(certId)}/pdf`,
  );
  assert.equal(pdfRevoked.status, 410);
  await pdfRevoked.text();

  return {
    publicLabsCount: labs.length,
    examLabsInCatalog: examLeak.length,
    certId,
    verifiedValidBeforeRevoke: true,
    revokedPdfStatus: pdfRevoked.status,
  };
}

/** Pillar 4: Orchestrator Class B sandbox lifecycle + Bot service health & queue metrics. */
async function verifyRuntimeBotHealth(
  portalBase: string,
  labBase: string,
  internalApiKey: string,
): Promise<Record<string, unknown>> {
  const driver = new InMemoryContainerEngineDriver();
  const containerAdapter = new ContainerSpecRuntimeAdapter({
    driver,
    protocol: 'https',
  });
  const orchestrator = new Orchestrator({
    adapter: containerAdapter,
    internalApiKey,
    portalOrigin: portalBase,
    labDomain: 'labs.try2at.local',
    quietLogs: true,
  });
  const orcServer = createServer(
    createOrchestratorApp(orchestrator, { internalApiKey, portalOrigin: portalBase }),
  );
  const orcPort = await listenLoopback(orcServer);
  const orcBase = `http://127.0.0.1:${orcPort}`;

  const labUrlObj = new URL(labBase);
  const botService = new BotService({
    runner: new MockBotRunner(),
    guardrails: {
      allowedOrigins: [labBase],
      portalOrigins: [portalBase],
      allowedLocalTestHosts: [labUrlObj.host],
      denyPublicInternet: true,
      maxRedirects: 3,
    },
    timeoutMs: 5000,
    maxConcurrency: 2,
    maxQueueDepth: 20,
  });
  const botServer = createServer(createBotApp(botService, { internalKey: internalApiKey }));
  const botPort = await listenLoopback(botServer);
  const botBase = `http://127.0.0.1:${botPort}`;

  try {
    // 1. Orchestrator health & Class B container launch / terminate lifecycle
    const orcHealth = await fetch(`${orcBase}/healthz`);
    assert.equal(orcHealth.status, 200);
    const orcHealthJson = (await orcHealth.json()) as { ok: boolean; mode: string };
    assert.equal(orcHealthJson.ok, true);
    assert.equal(orcHealthJson.mode, 'container');

    const launchRes = await fetch(`${orcBase}/instances`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: internalApiKey,
      },
      body: JSON.stringify({
        uid: 'u_burn_owner',
        labId: 'ch05-service-routing',
        resources: {
          runtime: 'runc-hardened',
          cpus: 0.5,
          memoryMb: 256,
          image: 'try2at/lab-class-b:1.0.0',
        },
      }),
    });
    const launchBody = await launchRes.text();
    assert.equal(
      launchRes.status,
      201,
      `Orchestrator launch failed (${launchRes.status}): ${launchBody}`,
    );
    const launchJson = JSON.parse(launchBody) as {
      state: string;
      instance: { id: string; handle?: { mode: string } };
    };
    assert.equal(launchJson.state, 'running');
    assert.equal(launchJson.instance.handle?.mode, 'container');
    assert.equal(driver.containers.size, 1);

    const terminateRes = await fetch(`${orcBase}/instances/${launchJson.instance.id}`, {
      method: 'DELETE',
      headers: { [INTERNAL_KEY_HEADER]: internalApiKey },
    });
    assert.equal(terminateRes.status, 200);
    const terminateJson = (await terminateRes.json()) as {
      ok: boolean;
      instance: { state: string };
    };
    assert.equal(terminateJson.ok, true);
    assert.equal(terminateJson.instance.state, 'stopped');
    assert.equal(driver.containers.size, 0);
    assert.equal(driver.networks.size, 0);

    // 2. Bot health, visit execution, & queue metrics
    const botHealth = await fetch(`${botBase}/healthz`);
    assert.equal(botHealth.status, 200);
    const botHealthJson = (await botHealth.json()) as { ok: boolean };
    assert.equal(botHealthJson.ok, true);

    const visitRes = await fetch(`${botBase}/visit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: internalApiKey,
      },
      body: JSON.stringify({
        url: `${labBase}/lab/ch01-orders-idor/`,
        labId: 'ch01-orders-idor',
        tenantId: 'u_burn_owner',
      }),
    });
    assert.equal(visitRes.status, 200);
    const visitJson = (await visitRes.json()) as { ok: boolean; status: string };
    assert.equal(visitJson.ok, true);
    assert.equal(visitJson.status, 'completed');

    const botMetricsRes = await fetch(`${botBase}/metrics`, {
      headers: { [INTERNAL_KEY_HEADER]: internalApiKey },
    });
    assert.equal(botMetricsRes.status, 200);
    const botMetricsJson = (await botMetricsRes.json()) as {
      metrics: { totalRuns: number; succeeded: number; queueDepth: number; activeBrowsers: number };
    };
    assert.ok(botMetricsJson.metrics.totalRuns >= 1);
    assert.equal(botMetricsJson.metrics.succeeded, 1);
    assert.equal(botMetricsJson.metrics.queueDepth, 0);
    assert.equal(botMetricsJson.metrics.activeBrowsers, 0);

    return {
      orchestratorMode: orcHealthJson.mode,
      classBInstanceId: launchJson.instance.id,
      classBTerminated: true,
      botRuns: botMetricsJson.metrics.totalRuns,
      botQueueDepth: botMetricsJson.metrics.queueDepth,
    };
  } finally {
    await orchestrator.shutdown();
    await botService.reapOrphans(0);
    await Promise.all([closeServer(orcServer), closeServer(botServer)]);
  }
}

/** Pillar 5: Ephemeral OTLP/HTTP collector receiver + real Portal W3C trace span flush. */
async function verifyOtlpDelivery(portalBase: string): Promise<Record<string, unknown>> {
  const receivedPayloads: OtlpTracePayload[] = [];
  const collectorServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method === 'POST' && req.url === '/v1/traces') {
      const raw = await readRequestBody(req);
      receivedPayloads.push(JSON.parse(raw) as OtlpTracePayload);
      res.statusCode = 200;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ partialSuccess: {} }));
      return;
    }
    res.statusCode = 404;
    res.end();
  });

  const collectorPort = await listenLoopback(collectorServer);
  const collectorEndpoint = `http://127.0.0.1:${collectorPort}`;

  clearRecordedSpans();
  const exporter = new OtlpTraceExporter({
    endpoint: collectorEndpoint,
    serviceName: 'try2at-staging-burnin',
    serviceVersion: '1.0.0',
    environment: 'staging',
    autoFlush: false,
  });
  setGlobalOtlpExporter(exporter);

  try {
    const client = new Client(portalBase);
    const loginRes = await client.req('/api/login', {
      method: 'POST',
      headers: { 'x-forwarded-for': '10.80.5.1' },
      body: JSON.stringify({ code: 'burn_code_otlp' }),
    });
    assert.equal(loginRes.status, 200);

    // Execute a real Portal Repeater request that emits a W3C child span (`portal.lab.proxy`)
    const proxyRes = await client.post('/api/labs/ch01-orders-idor/proxy', {
      method: 'GET',
      path: '/api/status',
    });
    assert.equal(proxyRes.status, 200);

    const flushResult = await exporter.shutdown();
    assert.equal(flushResult.ok, true, `OTLP flush failed: ${flushResult.error ?? 'unknown'}`);
    assert.ok(flushResult.exported >= 1, 'Expected at least 1 exported OTLP span');
    assert.ok(receivedPayloads.length >= 1, 'OTLP collector did not receive any POST /v1/traces');

    const allSpans = receivedPayloads.flatMap((p) =>
      p.resourceSpans.flatMap((rs) => rs.scopeSpans.flatMap((ss) => ss.spans)),
    );
    assert.ok(allSpans.length >= 1, 'Expected spans.length >= 1 in OTLP resourceSpans payload');
    const proxySpan = allSpans.find((s) => s.name === 'portal.lab.proxy');
    assert.ok(proxySpan, 'Expected real Portal W3C span "portal.lab.proxy" in OTLP payload');
    assert.match(proxySpan.traceId, /^[0-9a-f]{32}$/);
    assert.match(proxySpan.spanId, /^[0-9a-f]{16}$/);

    return {
      collectorEndpoint,
      payloadsReceived: receivedPayloads.length,
      spansDelivered: allSpans.length,
      verifiedSpanName: proxySpan.name,
    };
  } finally {
    setGlobalOtlpExporter(null);
    await exporter.shutdown();
    await closeServer(collectorServer);
  }
}

/** Pillar 6: 100 distinct concurrent learners executing >= 500 parallel HTTP requests. */
async function verifyLoad100Users(
  portalBase: string,
  labBase: string,
  learnerCount = 100,
  p95BudgetMs = 1500,
): Promise<{ details: Record<string, unknown>; metrics: Load100Metrics }> {
  const learners = await Promise.all(
    Array.from({ length: learnerCount }, async (_, idx) => {
      const num = String(idx + 1).padStart(3, '0');
      const uid = `u_burn_${num}`;
      const portalClient = new Client(portalBase);
      const thirdOctet = Math.floor(idx / 200);
      const fourthOctet = (idx % 200) + 1;
      const loginRes = await portalClient.req('/api/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': `10.88.${thirdOctet}.${fourthOctet}` },
        body: JSON.stringify({ code: `burn_code_${num}` }),
      });
      if (loginRes.status !== 200) {
        throw new Error(`100-user load login failed for ${uid} (HTTP ${loginRes.status})`);
      }
      return { uid, portalClient, labClient: new Client(labBase) };
    }),
  );

  const latencies: number[] = [];
  let errors = 0;
  let totalRequests = 0;

  const timed = async (op: () => Promise<void>) => {
    totalRequests += 1;
    const t0 = performance.now();
    try {
      await op();
    } catch {
      errors += 1;
    } finally {
      latencies.push(performance.now() - t0);
    }
  };

  const startedAt = performance.now();
  await Promise.all(
    learners.map(async ({ portalClient, labClient }) => {
      let launchPath = '';

      await timed(async () => {
        const labs = await portalClient.get('/api/labs');
        if (labs.status !== 200) throw new Error(`labs status ${labs.status}`);
      });

      await timed(async () => {
        const launch = await portalClient.post('/api/labs/ch01-orders-idor/launch', {});
        if (launch.status !== 200) throw new Error(`launch status ${launch.status}`);
        const data = launch.json() as { url?: string };
        if (!data.url) throw new Error('missing launch url');
        const u = new URL(data.url);
        launchPath = `${u.pathname}${u.search}`;
      });

      await timed(async () => {
        if (!launchPath) throw new Error('missing launchPath');
        const enter = await labClient.get(launchPath);
        if (enter.status !== 302) throw new Error(`enter status ${enter.status}`);
      });

      await timed(async () => {
        const status = await labClient.get('/lab/ch01-orders-idor/api/status');
        if (status.status !== 200) throw new Error(`lab status ${status.status}`);
      });

      await timed(async () => {
        const traffic = await portalClient.get('/api/labs/ch01-orders-idor/traffic?after=0');
        if (traffic.status !== 200) throw new Error(`traffic status ${traffic.status}`);
      });
    }),
  );
  const elapsedMs = performance.now() - startedAt;

  latencies.sort((a, b) => a - b);
  const reqPerSec = elapsedMs > 0 ? (totalRequests / elapsedMs) * 1000 : 0;
  const minMs = latencies[0] ?? 0;
  const p50Ms = percentile(latencies, 50);
  const p95Ms = percentile(latencies, 95);
  const p99Ms = percentile(latencies, 99);
  const maxMs = latencies[latencies.length - 1] ?? 0;
  const errorRate = totalRequests > 0 ? errors / totalRequests : 1;

  const metrics: Load100Metrics = {
    learners: learnerCount,
    requests: totalRequests,
    concurrency: learnerCount,
    elapsedMs: round2(elapsedMs),
    reqPerSec: round2(reqPerSec),
    minMs: round2(minMs),
    p50Ms: round2(p50Ms),
    p95Ms: round2(p95Ms),
    p99Ms: round2(p99Ms),
    maxMs: round2(maxMs),
    errors,
    errorRate: round2(errorRate * 100),
    p95BudgetMs,
  };

  assert.ok(totalRequests >= 500, `Expected >= 500 HTTP requests, executed ${totalRequests}`);
  assert.equal(
    errorRate,
    0,
    `Expected 0% error rate, got ${metrics.errorRate}% (${errors} errors)`,
  );
  assert.ok(p95Ms < p95BudgetMs, `Expected p95 < ${p95BudgetMs}ms, got ${metrics.p95Ms}ms`);

  return {
    details: { ...metrics },
    metrics,
  };
}

export async function runStagingBurnIn(): Promise<StagingBurnInReport> {
  const startedAtIso = new Date().toISOString();
  const startedPerf = performance.now();

  // Ephemeral runtime secrets generated per burn-in run (zero hardcoded secrets)
  const masterSecret = randomBytes(32).toString('hex');
  const stripeWebhookSecret = `whsec_burn_${randomBytes(16).toString('hex')}`;
  const internalApiKey = `ik_burn_${randomBytes(16).toString('hex')}`;
  const webOrigin = 'http://127.0.0.1:3001';

  const store = new MemoryStore();
  const now = Date.now();
  const invites: string[] = [];

  const seedBurnInUser = async (params: {
    code: string;
    uid: string;
    name: string;
    email?: string;
    role?: 'student' | 'staff';
  }) => {
    invites.push(
      `${params.code}:${params.uid}:${params.name}${params.role === 'staff' ? ':staff' : ''}`,
    );
    await store.putUser({
      id: params.uid,
      name: params.name,
      ...(params.email ? { email: params.email } : {}),
      handle: params.uid,
      role: params.role ?? 'student',
      showOnLeaderboard: true,
      rulesAcceptedAt: now - 86_400_000,
      rulesVersion: '2026-01',
      createdAt: now - 86_400_000,
    });
  };

  await seedBurnInUser({
    code: 'burn_code_billing',
    uid: 'u_burn_billing',
    name: 'Billing BurnIn Learner',
    email: 'billing@burnin.test',
  });
  await seedBurnInUser({
    code: 'burn_code_owner',
    uid: 'u_burn_owner',
    name: 'BurnIn Org Owner',
    email: 'owner@burnin-corp.test',
  });
  await seedBurnInUser({
    code: 'burn_code_invitee',
    uid: 'u_burn_invitee',
    name: 'BurnIn Invitee',
    email: 'invitee@burnin-corp.test',
  });
  await seedBurnInUser({
    code: 'burn_code_cert',
    uid: 'u_burn_cert',
    name: 'Cert BurnIn Learner',
    email: 'cert@burnin.test',
  });
  await seedBurnInUser({
    code: 'burn_code_staff',
    uid: 'u_burn_staff',
    name: 'BurnIn Staff Reviewer',
    email: 'staff@burnin.test',
    role: 'staff',
  });
  await seedBurnInUser({
    code: 'burn_code_otlp',
    uid: 'u_burn_otlp',
    name: 'OTLP Trace Learner',
    email: 'otlp@burnin.test',
  });

  // Seed 100 distinct concurrent load learners: u_burn_001..u_burn_100
  for (let i = 1; i <= 100; i++) {
    const num = String(i).padStart(3, '0');
    await seedBurnInUser({
      code: `burn_code_${num}`,
      uid: `u_burn_${num}`,
      name: `Burn Learner ${num}`,
      email: `learner_${num}@burnin.test`,
    });
  }

  const labIds = ['ch01-orders-idor', 'ch01-admin-access'];
  const labHandler = createServerlessLabHandler({
    secrets: Object.fromEntries(labIds.map((id) => [id, labSecret(masterSecret, id)])),
    dataDir: ':memory:',
    portalOrigin: webOrigin,
    labIds,
  });
  const labServer = createServer((req, res) => {
    void labHandler(req, res);
  });
  const labPort = await listenLoopback(labServer);
  const labBase = `http://127.0.0.1:${labPort}`;

  const cfg = loadConfig({
    MASTER_SECRET: masterSecret,
    ALLOW_UNVERIFIED: '1',
    TRUST_PROXY: '1',
    LAB_URL_TEMPLATE: `${labBase}/lab/{lab}`,
    WEB_ORIGIN: webOrigin,
    STRIPE_WEBHOOK_SECRET: stripeWebhookSecret,
    INTERNAL_API_KEY: internalApiKey,
    INVITES: invites.join(','),
  });

  const portalServer = createServer(createPortalApp(cfg, store));
  const portalPort = await listenLoopback(portalServer);
  const portalBase = `http://127.0.0.1:${portalPort}`;

  try {
    const billingCheck = await runPillar('billing_lifecycle', () =>
      verifyBillingLifecycle(portalBase, stripeWebhookSecret),
    );
    const orgSsoCheck = await runPillar('org_sso_privacy', () =>
      verifyOrgSsoPrivacy(portalBase, stripeWebhookSecret, webOrigin),
    );
    const examCertCheck = await runPillar('exam_cert_revocation', () =>
      verifyExamCertRevocation(portalBase, store),
    );
    const runtimeBotCheck = await runPillar('runtime_bot_health', () =>
      verifyRuntimeBotHealth(portalBase, labBase, internalApiKey),
    );
    const otlpCheck = await runPillar('otlp_delivery', () => verifyOtlpDelivery(portalBase));

    let loadMetrics: Load100Metrics | null = null;
    const loadCheck = await runPillar('load_100_users', async () => {
      const res = await verifyLoad100Users(portalBase, labBase);
      loadMetrics = res.metrics;
      return res.details;
    });

    const checks: Record<BurnInPillarName, BurnInCheckResult> = {
      billing_lifecycle: billingCheck,
      org_sso_privacy: orgSsoCheck,
      exam_cert_revocation: examCertCheck,
      runtime_bot_health: runtimeBotCheck,
      otlp_delivery: otlpCheck,
      load_100_users: loadCheck,
    };

    const allChecks = Object.values(checks);
    const passedCount = allChecks.filter((c) => c.passed).length;

    return {
      ok: passedCount === allChecks.length,
      startedAt: startedAtIso,
      durationMs: round2(performance.now() - startedPerf),
      passedCount,
      totalChecks: allChecks.length,
      checks,
      loadMetrics,
    };
  } finally {
    setGlobalOtlpExporter(null);
    await Promise.all([closeServer(portalServer), closeServer(labServer)]);
    await labHandler.close();
  }
}

async function main() {
  const report = await runStagingBurnIn();
  console.log('\n=== Try2AT Staging Burn-In Report ===');
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    console.error(
      `\nStaging Burn-In FAILED (${report.passedCount}/${report.totalChecks} pillars passed).`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `\nStaging Burn-In PASSED (${report.passedCount}/${report.totalChecks} pillars passed in ${report.durationMs}ms).`,
    );
  }
}

const isEntrypoint = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isEntrypoint) {
  main().catch((err) => {
    console.error('Staging Burn-In FAILED:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
