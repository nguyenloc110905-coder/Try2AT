import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { validatePasswordPolicy } from '../../core/identity.ts';
import { clearDevMailOutbox, getDevMailOutbox } from '../../core/mailer.ts';
import { MemoryStore } from '../../core/store.ts';
import {
  clearRecordedSpans,
  formatTraceparent,
  getRecordedSpans,
  parseTraceparent,
  reportError,
  setErrorReporterTransport,
  startSpan,
  type ReportedErrorEvent,
} from '../../core/telemetry.ts';
import { createApp } from './app.ts';
import {
  assertEntitlement,
  computePayosPaymentRequestSignature,
  defaultEntitlement,
  featuresForPlan,
  signPayosWebhook,
  signStripeWebhook,
} from './billing.ts';
import { loadConfig, type Config } from './config.ts';
import { escapeCsvCell } from './orgs.ts';

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    master: 'test-master-secret-at-least-32-chars-long-0123456789',
    internalApiKey: 'test-internal-key-0123456789',
    stripeWebhookSecret: 'whsec_test_stripe_secret_9876543210',
    payosWebhookSecret: 'payos_test_webhook_secret_1234567890',
    port: 0,
    labUrlTemplate: 'http://127.0.0.1:4100',
    webOrigin: 'http://localhost:3001',
    allowUnverified: true,
    secureCookies: false,
    trustProxy: false,
    healthFile: '',
    codeLogin: true,
    socialLogin: false,
    invites: new Map([
      ['CODE-ALICE', { code: 'CODE-ALICE', id: 'u_alice', name: 'Alice Chen', role: 'student' }],
      ['CODE-BOB', { code: 'CODE-BOB', id: 'u_bob', name: '=CMD|"/C calc"!A0', role: 'student' }],
      ['CODE-CAROL', { code: 'CODE-CAROL', id: 'u_carol', name: 'Carol Lin', role: 'student' }],
      ['CODE-GDPR', { code: 'CODE-GDPR', id: 'u_gdpr', name: 'GDPR Learner', role: 'student' }],
    ]),
    ...overrides,
  };
}

async function loginCookie(baseUrl: string, code: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-requested-with': 'fetch',
      origin: 'http://localhost:3001',
    },
    body: JSON.stringify({ code }),
  });
  assert.equal(res.status, 200, `Login with ${code} should succeed`);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = /psess=[^;]+/.exec(setCookie);
  assert.ok(match, 'Expected psess cookie');
  return match[0];
}

/** Purchases start closed; an operator opens them in the console. */
const openPurchases = (s: MemoryStore) => s.setPlatformState('site_controls', { paused: [] });

function authedHeaders(cookie: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    cookie,
    'content-type': 'application/json',
    'x-requested-with': 'fetch',
    origin: 'http://localhost:3001',
    ...extra,
  };
}

describe('Batch T7 — Commercial SaaS Infrastructure', () => {
  let store: MemoryStore;
  let server: http.Server;
  let baseUrl: string;
  let mockLabHub: http.Server;
  let mockLabHubUrl: string;
  let lastLabHubHeaders: http.IncomingHttpHeaders = {};
  let cfg: Config;

  before(async () => {
    // Lightweight mock Lab Hub capturing forwarded W3C traceparent headers
    mockLabHub = http.createServer((req, res) => {
      lastLabHubHeaders = req.headers;
      if (req.url?.startsWith('/api/traffic')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ entries: [], latestId: 0 }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolve) => mockLabHub.listen(0, '127.0.0.1', resolve));
    const hubAddr = mockLabHub.address() as AddressInfo;
    mockLabHubUrl = `http://127.0.0.1:${hubAddr.port}`;

    store = new MemoryStore();
    await openPurchases(store);
    cfg = makeConfig({ labUrlTemplate: mockLabHubUrl });
    const app = createApp(cfg, store);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    setErrorReporterTransport(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => mockLabHub.close(() => resolve()));
  });

  describe('1. Billing, Entitlements, Exam Vouchers & Idempotent Webhooks', () => {
    it('serves public plans & voucher SKUs and enforces assertEntitlement server-side', async () => {
      const plansRes = await fetch(`${baseUrl}/api/billing/plans`);
      assert.equal(plansRes.status, 200);
      const body = (await plansRes.json()) as {
        plans: Array<{ id: string; priceUsdMonthly: number | null }>;
        voucherSkus: Array<{ tierId: string; priceUsd: number }>;
      };
      assert.deepEqual(
        body.plans.map((p) => p.id),
        ['free', 'pro', 'enterprise'],
      );
      assert.equal(body.plans[1].priceUsdMonthly, 29);
      assert.deepEqual(
        body.voucherSkus.map((v) => v.tierId),
        ['tcwa', 'tcwp', 'tcae'],
      );

      const freeEnt = defaultEntitlement('u_alice');
      assert.doesNotThrow(() => assertEntitlement(freeEnt, 'topic_guides'));
      assert.throws(
        () => assertEntitlement(freeEnt, 'intruder_lite'),
        (err: unknown) =>
          (err as { status?: number; code?: string }).status === 403 &&
          (err as { code?: string }).code === 'entitlement_required',
      );
      assert.throws(
        () => assertEntitlement(freeEnt, 'enterprise_sso_scim'),
        (err: unknown) => (err as { status?: number }).status === 403,
      );

      const proEnt = { ...freeEnt, plan: 'pro' as const };
      assert.doesNotThrow(() => assertEntitlement(proEnt, 'intruder_lite'));
      assert.throws(
        () => assertEntitlement(proEnt, 'enterprise_sso_scim'),
        (err: unknown) => (err as { status?: number }).status === 403,
      );

      const entEnt = { ...freeEnt, plan: 'enterprise' as const };
      assert.doesNotThrow(() => assertEntitlement(entEnt, 'enterprise_sso_scim'));
    });

    it('rejects invalid Stripe & PayOS webhook signatures with 401', async () => {
      const payload = JSON.stringify({
        id: 'evt_bad_sig',
        uid: 'u_alice',
        planId: 'pro',
      });

      const badStripe = await fetch(`${baseUrl}/api/billing/webhooks/stripe`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'stripe-signature':
            't=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000',
        },
        body: payload,
      });
      assert.equal(badStripe.status, 401);
      const badStripeJson = (await badStripe.json()) as { code: string };
      assert.equal(badStripeJson.code, 'invalid_webhook_signature');

      const badPayos = await fetch(`${baseUrl}/api/billing/webhooks/payos`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-payos-signature': 'deadbeef',
        },
        body: payload,
      });
      assert.equal(badPayos.status, 401);
      const badPayosJson = (await badPayos.json()) as { code: string };
      assert.equal(badPayosJson.code, 'invalid_webhook_signature');
    });

    it('upgrades user to Pro via signed Stripe webhook and credits vouchers idempotently via PayOS', async () => {
      const aliceCookie = await loginCookie(baseUrl, 'CODE-ALICE');

      // 1) Stripe plan upgrade webhook
      const stripeRaw = JSON.stringify({
        id: 'evt_stripe_pro_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            customer: 'cus_alice_01',
            subscription: 'sub_alice_01',
            amount_total: 2900,
            currency: 'usd',
            metadata: { uid: 'u_alice', planId: 'pro' },
          },
        },
      });
      const stripeSig = signStripeWebhook(stripeRaw, cfg.stripeWebhookSecret!);
      const stripeRes = await fetch(`${baseUrl}/api/billing/webhooks/stripe`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'stripe-signature': stripeSig,
        },
        body: stripeRaw,
      });
      assert.equal(stripeRes.status, 200);
      const stripeJson = (await stripeRes.json()) as {
        ok: boolean;
        duplicate: boolean;
        entitlement: { plan: string; status: string };
      };
      assert.equal(stripeJson.ok, true);
      assert.equal(stripeJson.duplicate, false);
      assert.equal(stripeJson.entitlement.plan, 'pro');

      // 2) PayOS exam voucher credit webhook
      const payosRaw = JSON.stringify({
        eventId: 'evt_payos_tcwp_001',
        uid: 'u_alice',
        voucherTier: 'tcwp',
        voucherQty: 2,
        amountUsd: 398,
        currency: 'USD',
      });
      const payosSig = signPayosWebhook(payosRaw, cfg.payosWebhookSecret!);
      const payosRes1 = await fetch(`${baseUrl}/api/billing/webhooks/payos`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-payos-signature': payosSig,
        },
        body: payosRaw,
      });
      assert.equal(payosRes1.status, 200);
      const payosJson1 = (await payosRes1.json()) as {
        ok: boolean;
        duplicate: boolean;
        entitlement: { vouchers: { tcwp: number } };
      };
      assert.equal(payosJson1.duplicate, false);
      assert.equal(payosJson1.entitlement.vouchers.tcwp, 2);

      // 3) Replay the exact same PayOS eventId -> must return duplicate: true and NOT double-credit!
      const payosRes2 = await fetch(`${baseUrl}/api/billing/webhooks/payos`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-payos-signature': payosSig,
        },
        body: payosRaw,
      });
      assert.equal(payosRes2.status, 200);
      const payosJson2 = (await payosRes2.json()) as {
        ok: boolean;
        duplicate: boolean;
        entitlement: { vouchers: { tcwp: number } };
      };
      assert.equal(payosJson2.ok, true);
      assert.equal(payosJson2.duplicate, true);
      assert.equal(payosJson2.entitlement.vouchers.tcwp, 2);

      // Verify /api/billing/me reflects Pro + 2 TCWP vouchers + 2 receipts
      const meRes = await fetch(`${baseUrl}/api/billing/me`, {
        headers: authedHeaders(aliceCookie),
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as {
        plan: string;
        features: string[];
        vouchers: { tcwa: number; tcwp: number; tcae: number };
        receipts: unknown[];
      };
      assert.equal(meJson.plan, 'pro');
      assert.ok(meJson.features.includes('class_b_containers'));
      assert.equal(meJson.vouchers.tcwp, 2);
      assert.equal(meJson.receipts.length, 2);
    });
  });

  describe('2. B2B Organizations, Enterprise Entitlement, Seat Limits, Explicit Consent Invites, CSV Injection Defense, SSO & SCIM', () => {
    it('enforces enterprise entitlement & server-side seatLimit clamping, requires explicit invite consent before exposing progress/CSV, and handles SSO/SCIM', async () => {
      clearDevMailOutbox();
      const aliceCookie = await loginCookie(baseUrl, 'CODE-ALICE');
      const bobCookie = await loginCookie(baseUrl, 'CODE-BOB');
      const carolCookie = await loginCookie(baseUrl, 'CODE-CAROL');

      // Attach verified emails to Alice, Bob, and Carol
      await store.putUser({
        id: 'u_alice',
        name: 'Alice Chen',
        email: 'alice@acme.com',
        role: 'student',
      });
      await store.putUser({
        id: 'u_bob',
        name: '=CMD|"/C calc"!A0',
        email: 'bob@acme.com',
        role: 'student',
      });
      await store.putUser({
        id: 'u_carol',
        name: 'Carol Lin',
        email: 'carol@acme.com',
        role: 'student',
      });

      // Seed progress for Alice & Bob
      await store.putProgress('u_alice', 'ch01-orders-idor', {
        activeMinutes: 12,
        wrongSubmits: 0,
        solvedAt: Date.now() - 5000,
      });
      await store.putProgress('u_alice', 'ch01-info-errors', {
        activeMinutes: 15,
        wrongSubmits: 1,
        solvedAt: Date.now() - 2000,
      });
      await store.putProgress('u_bob', 'ch01-orders-idor', {
        activeMinutes: 10,
        wrongSubmits: 0,
        solvedAt: Date.now() - 3000,
      });

      // 1) Non-enterprise user (Pro or Free) MUST be rejected with 403 enterprise_required
      const nonEntRes = await fetch(`${baseUrl}/api/orgs`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({
          name: 'Blocked Org',
          slug: 'blocked-org',
          seatLimit: 50,
        }),
      });
      assert.equal(nonEntRes.status, 403);
      const nonEntJson = (await nonEntRes.json()) as { code: string };
      assert.equal(nonEntJson.code, 'enterprise_required');
      const freeOrgsRes = await fetch(`${baseUrl}/api/orgs`, {
        headers: authedHeaders(aliceCookie),
      });
      assert.equal(freeOrgsRes.status, 200);
      assert.equal((await freeOrgsRes.json()).canCreateOrganization, false);

      // Grant Alice Enterprise entitlement (default seatLimit = 25)
      await store.saveEntitlement({
        uid: 'u_alice',
        plan: 'enterprise',
        status: 'active',
        vouchers: { tcwa: 0, tcwp: 2, tcae: 0 },
        updatedAt: Date.now(),
      });

      // 2) Client-supplied huge seatLimit (100000) MUST be clamped server-side to entitled allowance (25)
      const enterpriseOrgsRes = await fetch(`${baseUrl}/api/orgs`, {
        headers: authedHeaders(aliceCookie),
      });
      assert.equal(enterpriseOrgsRes.status, 200);
      assert.equal((await enterpriseOrgsRes.json()).canCreateOrganization, true);
      const clampedRes = await fetch(`${baseUrl}/api/orgs`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({
          name: 'Clamped Org',
          slug: 'clamped-org',
          seatLimit: 100_000,
        }),
      });
      assert.equal(clampedRes.status, 201);
      const clampedJson = (await clampedRes.json()) as {
        organization: { seatLimit: number };
        seatUsage: { limit: number };
      };
      assert.equal(clampedJson.organization.seatLimit, 25);
      assert.equal(clampedJson.seatUsage.limit, 25);

      // 3) Create org with seatLimit = 2 (within entitled allowance; Alice occupies seat 1/2)
      const createRes = await fetch(`${baseUrl}/api/orgs`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({
          name: 'Acme AppSec',
          slug: 'acme-appsec',
          seatLimit: 2,
          ssoDomain: 'acme.com',
        }),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as {
        organization: {
          id: string;
          ownerUid: string;
          members: Array<{ uid: string; role: string }>;
        };
        seatUsage: { used: number; limit: number };
        scimToken: string;
      };
      const orgId = created.organization.id;
      const scimToken = created.scimToken;
      assert.equal(created.organization.ownerUid, 'u_alice');
      assert.equal(created.seatUsage.used, 1);
      assert.equal(created.seatUsage.limit, 2);
      assert.ok(scimToken.startsWith('scim_'));

      // 4) Invite Bob by email -> 202 pending invite (NOT added to org.members yet!)
      const inviteBobRes = await fetch(`${baseUrl}/api/orgs/${orgId}/members`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({ email: 'bob@acme.com', role: 'member' }),
      });
      assert.equal(inviteBobRes.status, 202);
      const inviteBobJson = (await inviteBobRes.json()) as {
        ok: boolean;
        status: string;
        resent: boolean;
        invite: { id: string; orgId: string; email: string; status: string };
      };
      assert.equal(inviteBobJson.ok, true);
      assert.equal(inviteBobJson.status, 'invited');
      assert.equal(inviteBobJson.resent, false);
      assert.equal(inviteBobJson.invite.status, 'pending');
      assert.equal(inviteBobJson.invite.email, 'bob@acme.com');
      const resentBob = await fetch(`${baseUrl}/api/orgs/${orgId}/members`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({ email: 'bob@acme.com', role: 'manager' }),
      });
      assert.equal(resentBob.status, 202);
      const resent = await resentBob.json();
      assert.equal(resent.resent, true);
      assert.equal(resent.invite.id, inviteBobJson.invite.id);
      assert.equal(resent.invite.role, 'member');

      // Invite email dispatched via core/mailer.ts
      const inviteMail = getDevMailOutbox().find(
        (m) => m.to === 'bob@acme.com' && m.tags?.category === 'org_invite',
      );
      assert.ok(inviteMail, 'Org invitation must send email via core/mailer.ts');

      // PRIVACY CHECK: Before Bob accepts, Bob's progress/XP/name MUST NOT leak in leaderboard or CSV!
      const lbBeforeRes = await fetch(`${baseUrl}/api/orgs/${orgId}/leaderboard`, {
        headers: authedHeaders(aliceCookie),
      });
      assert.equal(lbBeforeRes.status, 200);
      const lbBefore = (await lbBeforeRes.json()) as {
        leaderboard: Array<{ uid: string }>;
      };
      assert.equal(lbBefore.leaderboard.length, 1);
      assert.equal(lbBefore.leaderboard[0].uid, 'u_alice');

      const csvBeforeRes = await fetch(`${baseUrl}/api/orgs/${orgId}/report.csv`, {
        headers: { cookie: aliceCookie },
      });
      assert.equal(csvBeforeRes.status, 200);
      const csvBefore = await csvBeforeRes.text();
      assert.ok(!csvBefore.includes('u_bob'), 'Pending invitee must never appear in CISO CSV');
      assert.ok(!csvBefore.includes('CMD|'), 'Pending invitee display name must never leak in CSV');

      // 5) Invite Carol too, then Carol declines her invite -> never added to org
      const inviteCarolRes = await fetch(`${baseUrl}/api/orgs/${orgId}/members`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({ email: 'carol@acme.com', role: 'member' }),
      });
      assert.equal(inviteCarolRes.status, 202);
      const carolInviteId = ((await inviteCarolRes.json()) as { invite: { id: string } }).invite.id;

      // Carol cannot accept Bob's invite (403 email mismatch)
      const wrongUserAccept = await fetch(
        `${baseUrl}/api/orgs/${orgId}/invites/${inviteBobJson.invite.id}/accept`,
        {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        },
      );
      assert.equal(wrongUserAccept.status, 403);

      // Carol sees her pending invite via GET /api/me/org-invites and declines it
      const carolInvitesRes = await fetch(`${baseUrl}/api/me/org-invites`, {
        headers: authedHeaders(carolCookie),
      });
      assert.equal(carolInvitesRes.status, 200);
      const carolInvites = (await carolInvitesRes.json()) as { invites: Array<{ id: string }> };
      assert.ok(carolInvites.invites.some((i) => i.id === carolInviteId));

      const declineRes = await fetch(
        `${baseUrl}/api/orgs/${orgId}/invites/${carolInviteId}/decline`,
        {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        },
      );
      assert.equal(declineRes.status, 200);
      const declineJson = (await declineRes.json()) as { status: string };
      assert.equal(declineJson.status, 'declined');

      // 6) Bob lists his invites via GET /api/me/org-invites and explicitly accepts -> seat 2/2 succeeds with consentedAt!
      const bobInvitesRes = await fetch(`${baseUrl}/api/me/org-invites`, {
        headers: authedHeaders(bobCookie),
      });
      assert.equal(bobInvitesRes.status, 200);
      const bobInvites = (await bobInvitesRes.json()) as { invites: Array<{ id: string }> };
      assert.ok(bobInvites.invites.some((i) => i.id === inviteBobJson.invite.id));

      const acceptBobRes = await fetch(
        `${baseUrl}/api/orgs/${orgId}/invites/${inviteBobJson.invite.id}/accept`,
        {
          method: 'POST',
          headers: authedHeaders(bobCookie),
          body: JSON.stringify({}),
        },
      );
      assert.equal(acceptBobRes.status, 200);
      const acceptBobJson = (await acceptBobRes.json()) as {
        ok: boolean;
        status: string;
        organization: { members: Array<{ uid: string; consentedAt?: string }> };
      };
      assert.equal(acceptBobJson.status, 'accepted');
      const bobMember = acceptBobJson.organization.members.find((m) => m.uid === 'u_bob');
      assert.ok(bobMember?.consentedAt, 'Accepted member must record ISO consentedAt timestamp');

      // Inviting Carol again while seatLimit 2 is full -> 409 seat_limit_reached!
      const inviteCarolFull = await fetch(`${baseUrl}/api/orgs/${orgId}/members`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({ email: 'carol@acme.com', role: 'member' }),
      });
      assert.equal(inviteCarolFull.status, 409);
      const carolErr = (await inviteCarolFull.json()) as { code: string };
      assert.equal(carolErr.code, 'seat_limit_reached');

      // SCIM provisioning while full -> also rejected with 409 seat_limit_reached!
      const scimFullRes = await fetch(`${baseUrl}/api/orgs/${orgId}/scim/v2/Users`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${scimToken}`,
        },
        body: JSON.stringify({
          externalId: 'ext-dana',
          userName: 'dana@acme.com',
          displayName: 'Dana Sec',
          active: true,
        }),
      });
      assert.equal(scimFullRes.status, 409);

      // SCIM with invalid bearer token -> 401
      const scimBadAuth = await fetch(`${baseUrl}/api/orgs/${orgId}/scim/v2/Users`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer scim_invalid_token_xyz',
        },
        body: JSON.stringify({ userName: 'dana@acme.com', active: true }),
      });
      assert.equal(scimBadAuth.status, 401);

      // Create assignment covering 2 labs
      const invalidAssignment = await fetch(`${baseUrl}/api/orgs/${orgId}/assignments`, {
        method: 'POST',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({
          title: 'Invalid assignment',
          labIds: ['ch01-orders-idor', 'ch01-tickets-bola'],
          dueAt: Date.now() + 7 * 86_400_000,
        }),
      });
      assert.equal(invalidAssignment.status, 400);
      assert.equal((await invalidAssignment.json()).code, 'invalid_assignment_labs');

      const createAssignmentRequest = () =>
        fetch(`${baseUrl}/api/orgs/${orgId}/assignments`, {
          method: 'POST',
          headers: authedHeaders(aliceCookie),
          body: JSON.stringify({
            title: 'Q3 Access Control Sprint',
            labIds: ['ch01-orders-idor', 'ch01-info-errors'],
            dueAt: 2_000_000_000_000,
            requestId: '21128c7d-8142-4144-8da8-bd47fa759071',
          }),
        });
      const [assignRes, retryRes] = await Promise.all([
        createAssignmentRequest(),
        createAssignmentRequest(),
      ]);
      assert.deepEqual([assignRes.status, retryRes.status].sort(), [200, 201]);
      const { assignment } = await assignRes.json();
      assert.equal((await retryRes.json()).assignment.id, assignment.id);

      // Fetch org detail: verify private leaderboard & assignment completion % (Alice 100%, Bob 50%, Avg 75%)
      const detailRes = await fetch(`${baseUrl}/api/orgs/${orgId}`, {
        headers: authedHeaders(aliceCookie),
      });
      assert.equal(detailRes.status, 200);
      const detail = (await detailRes.json()) as {
        seatUsage: { used: number; limit: number; utilizationPct: number };
        leaderboard: Array<{ uid: string; solvedCount: number; rank: number }>;
        assignments: Array<{
          averageCompletionPct: number;
          memberProgress: Array<{ uid: string; completionPct: number }>;
        }>;
        owaspSkillMatrix: Array<{ topic: string; coveragePct: number }>;
      };
      assert.equal(detail.seatUsage.used, 2);
      assert.equal(detail.seatUsage.utilizationPct, 100);
      assert.equal(detail.leaderboard[0].uid, 'u_alice');
      assert.equal(detail.leaderboard[0].solvedCount, 2);
      assert.equal(detail.assignments.length, 1);
      assert.equal(detail.assignments[0].averageCompletionPct, 75);
      const bobProg = detail.assignments[0].memberProgress.find((m) => m.uid === 'u_bob');
      assert.equal(bobProg?.completionPct, 50);
      assert.ok(detail.owaspSkillMatrix.length > 0);
      const corrected = await fetch(`${baseUrl}/api/orgs/${orgId}/assignments/${assignment.id}`, {
        method: 'PATCH',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({
          title: 'Updated Access Control Sprint',
          labIds: ['ch01-orders-idor'],
          dueAt: Date.now() + 7 * 86_400_000,
        }),
      });
      assert.equal(corrected.status, 200);
      assert.deepEqual((await corrected.json()).assignment.labIds, ['ch01-orders-idor']);
      const bobAssignments = await fetch(`${baseUrl}/api/orgs/${orgId}`, {
        headers: authedHeaders(bobCookie),
      });
      assert.equal(bobAssignments.status, 200);
      assert.deepEqual((await bobAssignments.json()).assignments[0].labLinks, [
        { id: 'ch01-orders-idor', title: 'What is IDOR?', status: 'open' },
      ]);

      // Formula-injection safe CISO CSV report: Bob's display name is `=CMD|"/C calc"!A0`
      assert.equal(escapeCsvCell('=1+1'), "'=1+1");
      assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
      const csvRes = await fetch(`${baseUrl}/api/orgs/${orgId}/report.csv`, {
        headers: { cookie: aliceCookie },
      });
      assert.equal(csvRes.status, 200);
      assert.match(csvRes.headers.get('content-type') ?? '', /text\/csv/i);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes("'=CMD|"), 'CSV must neutralize leading = formula injection');
      assert.ok(!csvText.includes(',=CMD|'), 'Raw unescaped formula cell must never appear');
      assert.ok(!csvText.includes('u_carol'), 'Declined invitee must never appear in CSV');

      // SSO config: Bob (member) gets 403; Alice (owner) succeeds
      const bobSso = await fetch(`${baseUrl}/api/orgs/${orgId}/sso`, {
        method: 'PUT',
        headers: authedHeaders(bobCookie),
        body: JSON.stringify({
          protocol: 'saml2',
          enabled: true,
          allowedDomain: 'acme.com',
          ssoUrl: 'https://idp.acme.com/saml',
        }),
      });
      assert.equal(bobSso.status, 403);

      const aliceSso = await fetch(`${baseUrl}/api/orgs/${orgId}/sso`, {
        method: 'PUT',
        headers: authedHeaders(aliceCookie),
        body: JSON.stringify({
          protocol: 'oidc',
          enabled: true,
          allowedDomain: 'acme.com',
          issuerUrl: 'https://auth.acme.com',
          clientId: 'try2at-oidc-client',
        }),
      });
      assert.equal(aliceSso.status, 200);

      // Remove Bob -> frees 1 seat -> SCIM provisioning succeeds (201) -> SCIM active:false deprovisions (200)
      const rmBob = await fetch(`${baseUrl}/api/orgs/${orgId}/members/u_bob`, {
        method: 'DELETE',
        headers: authedHeaders(aliceCookie),
      });
      assert.equal(rmBob.status, 200);

      const scimCreate = await fetch(`${baseUrl}/api/orgs/${orgId}/scim/v2/Users`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${scimToken}`,
        },
        body: JSON.stringify({
          externalId: 'ext-dana',
          userName: 'dana@acme.com',
          displayName: 'Dana Sec',
          emails: [{ value: 'dana@acme.com', primary: true }],
          active: true,
        }),
      });
      assert.equal(scimCreate.status, 201);
      const scimCreatedJson = (await scimCreate.json()) as { id: string; active: boolean };
      assert.equal(scimCreatedJson.active, true);

      const scimDeprov = await fetch(`${baseUrl}/api/orgs/${orgId}/scim/v2/Users`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${scimToken}`,
        },
        body: JSON.stringify({
          externalId: 'ext-dana',
          userName: 'dana@acme.com',
          active: false,
        }),
      });
      assert.equal(scimDeprov.status, 200);
      const scimDeprovJson = (await scimDeprov.json()) as { active: boolean };
      assert.equal(scimDeprovJson.active, false);
    });
  });

  describe('3. OpenTelemetry W3C Trace Context, Span Collector, Error Scrubbing & GDPR Cascade Delete', () => {
    it('propagates W3C traceparent through Portal to Lab Hub and scrubs secrets in reportError', async () => {
      clearRecordedSpans();
      const incomingTraceId = '4bf92f3577b34da6a3ce929d0e0e4736';
      const incomingParentSpan = '00f067aa0ba902b7';
      const incomingTp = formatTraceparent({
        traceId: incomingTraceId,
        spanId: incomingParentSpan,
        traceFlags: '01',
      });
      assert.equal(incomingTp, `00-${incomingTraceId}-${incomingParentSpan}-01`);

      const aliceCookie = await loginCookie(baseUrl, 'CODE-ALICE');
      const trafficRes = await fetch(`${baseUrl}/api/labs/ch01-orders-idor/traffic`, {
        headers: {
          cookie: aliceCookie,
          traceparent: incomingTp,
        },
      });
      assert.equal(trafficRes.status, 200);

      // Response echoes a child W3C traceparent sharing incomingTraceId
      const respTp = parseTraceparent(trafficRes.headers.get('traceparent') ?? undefined);
      assert.ok(respTp, 'Response must include valid W3C traceparent header');
      assert.equal(respTp.traceId, incomingTraceId);
      assert.notEqual(respTp.spanId, incomingParentSpan);

      // Downstream Lab Hub request received a propagated child traceparent sharing incomingTraceId
      const hubTp = parseTraceparent(
        typeof lastLabHubHeaders['traceparent'] === 'string'
          ? lastLabHubHeaders['traceparent']
          : undefined,
      );
      assert.ok(hubTp, 'Lab Hub must receive propagated W3C traceparent');
      assert.equal(hubTp.traceId, incomingTraceId);

      // Lightweight span collector records duration & scrubs sensitive attributes
      const span = startSpan('billing.webhook.verify', {
        provider: 'stripe',
        authorization: 'Bearer super_secret_token_9999',
      });
      const rec = span.end('ok');
      assert.equal(rec.status, 'ok');
      assert.equal(rec.attributes.authorization, '[REDACTED]');
      assert.ok(getRecordedSpans(10).some((s) => s.spanId === rec.spanId));

      // Sentry/error hook scrubs flags & tokens
      const captured: ReportedErrorEvent[] = [];
      setErrorReporterTransport((ev) => {
        captured.push(ev);
      });
      const sampleFlag = 'FLAG' + '{abcdef0123456789abcdef0123456789}';
      const reported = await reportError(
        new Error(`Crash leaking ${sampleFlag} and try2at_secretkey12345678`),
        {
          traceId: incomingTraceId,
          extra: { cookie: 'psess=secretvalue', note: sampleFlag },
        },
      );
      assert.equal(reported.forwarded, true);
      assert.equal(captured.length, 1);
      assert.ok(!captured[0].message.includes('abcdef0123456789'));
      assert.ok(!captured[0].message.includes('secretkey12345678'));
      assert.equal(captured[0].extra.cookie, '[REDACTED]');
      setErrorReporterTransport(null);
    });

    it('performs full GDPR / Decree 13 cascade delete and anonymizes residual audit logs', async () => {
      const gdprCookie = await loginCookie(baseUrl, 'CODE-GDPR');

      // Seed progress, note, bookmark, entitlement, topic_progress, and audit log with PII
      await store.putProgress('u_gdpr', 'ch01-orders-idor', {
        activeMinutes: 8,
        wrongSubmits: 1,
        solvedAt: Date.now(),
      });
      await store.addNote('u_gdpr', 'ch01-orders-idor', 'My personal reflection note');
      await store.addBookmark('u_gdpr', 'ch01-orders-idor');
      await store.saveTopicProgress('u_gdpr', {
        'access-control': { read: true, readAt: Date.now() },
      });
      await store.saveEntitlement({
        uid: 'u_gdpr',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 1, tcwp: 0, tcae: 0 },
        updatedAt: Date.now(),
      });
      await store.addAuditLog({
        uid: 'u_gdpr',
        action: 'billing_plan_updated',
        metadata: { email: 'gdpr@example.com', plan: 'pro' },
        createdAt: Date.now(),
      });

      // Execute DELETE /api/me
      const delRes = await fetch(`${baseUrl}/api/me`, {
        method: 'DELETE',
        headers: authedHeaders(gdprCookie),
      });
      assert.equal(delRes.status, 200);
      const delJson = (await delRes.json()) as {
        ok: boolean;
        deleted: boolean;
        anonymizedAuditId: string;
        anonymizedAuditLogsCount: number;
      };
      assert.equal(delJson.ok, true);
      assert.equal(delJson.deleted, true);
      assert.match(delJson.anonymizedAuditId, /^deleted_[0-9a-f]{8}$/);
      assert.ok(delJson.anonymizedAuditLogsCount >= 1);

      // Verify user, progress, notes, bookmarks, sessions, entitlements, topicProgress are purged
      assert.equal(await store.getUser('u_gdpr'), null);
      assert.equal((await store.listUserProgress('u_gdpr')).length, 0);
      assert.equal((await store.listNotes('u_gdpr', 'ch01-orders-idor')).length, 0);
      assert.equal((await store.listBookmarks('u_gdpr')).length, 0);
      assert.equal((await store.listSessions('u_gdpr')).length, 0);
      assert.equal(await store.getEntitlement('u_gdpr'), null);
      assert.deepEqual(await store.getTopicProgress('u_gdpr'), {});

      // Verify residual audit logs are preserved under anonymized deleted_<hash8> with zero PII
      const logs = await store.listAuditLogs(50);
      assert.equal(
        logs.filter((l) => l.uid === 'u_gdpr').length,
        0,
        'No audit log may retain deleted uid',
      );
      const anonBillingLog = logs.find(
        (l) => l.uid === delJson.anonymizedAuditId && l.action === 'billing_plan_updated',
      );
      assert.ok(anonBillingLog, 'Anonymized compliance audit log must be retained');
      assert.equal(anonBillingLog.metadata?.email, '[REDACTED_GDPR]');
      assert.equal(anonBillingLog.metadata?.plan, 'pro');

      // Old session cookie is rejected immediately
      const afterMe = await fetch(`${baseUrl}/api/me`, {
        headers: { cookie: gdprCookie },
      });
      assert.equal(afterMe.status, 401);
    });
  });

  describe('4. Batch S3 — Real Stripe & PayOS APIs, VND Pricing, Sandbox Confirm, Quote Requests & Strict Entitlements', () => {
    it('calls live Stripe Checkout & Customer Portal APIs and live PayOS VND API with valid HMAC-SHA256 checksum via mocked fetchImpl', async () => {
      const capturedCalls: Array<{
        url: string;
        method: string;
        headers: Record<string, string>;
        body: string;
      }> = [];
      const mockFetch: typeof fetch = async (input, init) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const headers: Record<string, string> = {};
        if (init?.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)) {
          for (const [k, v] of Object.entries(init.headers)) {
            headers[k.toLowerCase()] = String(v);
          }
        }
        const body = typeof init?.body === 'string' ? init.body : '';
        capturedCalls.push({ url, method: init?.method ?? 'GET', headers, body });

        if (url === 'https://api.stripe.com/v1/checkout/sessions') {
          return new Response(
            JSON.stringify({
              id: 'cs_live_test_999',
              url: 'https://checkout.stripe.com/c/pay/cs_live_test_999',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url === 'https://api.stripe.com/v1/billing_portal/sessions') {
          return new Response(
            JSON.stringify({
              id: 'bps_live_test_111',
              url: 'https://billing.stripe.com/p/session/bps_live_test_111',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url === 'https://api-merchant.payos.vn/v2/payment-requests') {
          return new Response(
            JSON.stringify({
              code: '00',
              desc: 'success',
              data: {
                paymentLinkId: 'payos_link_001',
                checkoutUrl: 'https://pay.payos.vn/web/live_payos_link_001',
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        throw new Error(`Unexpected upstream fetch URL: ${url}`);
      };

      const liveStore = new MemoryStore();
      await openPurchases(liveStore);
      const payosChecksumKey = 'payos_checksum_secret_for_unit_tests_only_12345';
      const liveCfg = makeConfig({
        labUrlTemplate: mockLabHubUrl,
        stripeSecretKey: 'sk_test_mock_key_unit_only',
        payosClientId: 'payos_client_unit',
        payosApiKey: 'payos_api_key_unit',
        payosChecksumKey,
      });
      const liveApp = createApp(liveCfg, liveStore, undefined, { fetchImpl: mockFetch });
      const liveSrv = http.createServer(liveApp);
      await new Promise<void>((resolve) => liveSrv.listen(0, '127.0.0.1', resolve));
      const liveBase = `http://127.0.0.1:${(liveSrv.address() as AddressInfo).port}`;

      try {
        const aliceCookie = await loginCookie(liveBase, 'CODE-ALICE');

        // 1) Public plans expose accurate VND pricing
        const plansRes = await fetch(`${liveBase}/api/billing/plans`);
        assert.equal(plansRes.status, 200);
        const plansJson = (await plansRes.json()) as {
          plans: Array<{ id: string; priceVndMonthly: number | null }>;
          voucherSkus: Array<{ tierId: string; priceVnd: number }>;
        };
        assert.equal(plansJson.plans.find((p) => p.id === 'pro')?.priceVndMonthly, 729_000);
        assert.equal(
          plansJson.plans.find((p) => p.id === 'enterprise')?.priceVndMonthly,
          2_490_000,
        );
        assert.equal(plansJson.voucherSkus.find((v) => v.tierId === 'tcwa')?.priceVnd, 2_490_000);
        assert.equal(plansJson.voucherSkus.find((v) => v.tierId === 'tcwp')?.priceVnd, 4_990_000);
        assert.equal(plansJson.voucherSkus.find((v) => v.tierId === 'tcae')?.priceVnd, 7_490_000);

        // 2) Live Stripe checkout (Pro subscription)
        const stripeCheckout = await fetch(`${liveBase}/api/billing/checkout`, {
          method: 'POST',
          headers: authedHeaders(aliceCookie),
          body: JSON.stringify({ planId: 'pro', provider: 'stripe' }),
        });
        assert.equal(stripeCheckout.status, 201);
        const stripeJson = (await stripeCheckout.json()) as {
          ok: boolean;
          mode: string;
          sessionId: string;
          checkoutUrl: string;
          provider: string;
          currency: string;
          amountCents: number;
        };
        assert.equal(stripeJson.ok, true);
        assert.equal(stripeJson.mode, 'live');
        assert.equal(stripeJson.sessionId, 'cs_live_test_999');
        assert.equal(stripeJson.checkoutUrl, 'https://checkout.stripe.com/c/pay/cs_live_test_999');
        assert.equal(stripeJson.currency, 'USD');
        assert.equal(stripeJson.amountCents, 2900);

        const stripeCall = capturedCalls[0];
        assert.equal(stripeCall.url, 'https://api.stripe.com/v1/checkout/sessions');
        assert.equal(stripeCall.headers['content-type'], 'application/x-www-form-urlencoded');
        const stripeParams = new URLSearchParams(stripeCall.body);
        assert.equal(stripeParams.get('mode'), 'subscription');
        assert.equal(stripeParams.get('metadata[uid]'), 'u_alice');
        assert.equal(stripeParams.get('metadata[planId]'), 'pro');

        // 3) Live Stripe Customer Portal (when user has customerId)
        await liveStore.saveEntitlement({
          uid: 'u_alice',
          plan: 'pro',
          status: 'active',
          provider: 'stripe',
          customerId: 'cus_live_alice',
          subscriptionId: 'sub_live_alice',
          vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
          updatedAt: Date.now(),
        });
        const portalRes = await fetch(`${liveBase}/api/billing/portal`, {
          method: 'POST',
          headers: authedHeaders(aliceCookie),
          body: JSON.stringify({}),
        });
        assert.equal(portalRes.status, 200);
        const portalJson = (await portalRes.json()) as { mode: string; portalUrl: string };
        assert.equal(portalJson.mode, 'live');
        assert.equal(
          portalJson.portalUrl,
          'https://billing.stripe.com/p/session/bps_live_test_111',
        );

        // 4) Live PayOS checkout (TCWP voucher in VND with verified HMAC-SHA256 checksum)
        const payosCheckout = await fetch(`${liveBase}/api/billing/checkout`, {
          method: 'POST',
          headers: authedHeaders(aliceCookie),
          body: JSON.stringify({ voucherTier: 'tcwp', quantity: 1, provider: 'payos' }),
        });
        assert.equal(payosCheckout.status, 201);
        const payosJson = (await payosCheckout.json()) as {
          ok: boolean;
          mode: string;
          checkoutUrl: string;
          provider: string;
          currency: string;
          amountVnd: number;
        };
        assert.equal(payosJson.mode, 'live');
        assert.equal(payosJson.provider, 'payos');
        assert.equal(payosJson.currency, 'VND');
        assert.equal(payosJson.amountVnd, 4_990_000);
        assert.equal(payosJson.checkoutUrl, 'https://pay.payos.vn/web/live_payos_link_001');

        const payosCall = capturedCalls.find(
          (c) => c.url === 'https://api-merchant.payos.vn/v2/payment-requests',
        );
        assert.ok(payosCall);
        const payosReqBody = JSON.parse(payosCall.body) as {
          orderCode: number;
          amount: number;
          description: string;
          cancelUrl: string;
          returnUrl: string;
          signature: string;
        };
        const expectedSig = computePayosPaymentRequestSignature(
          {
            amount: payosReqBody.amount,
            cancelUrl: payosReqBody.cancelUrl,
            description: payosReqBody.description,
            orderCode: payosReqBody.orderCode,
            returnUrl: payosReqBody.returnUrl,
          },
          payosChecksumKey,
        );
        assert.equal(payosReqBody.signature, expectedSig);

        // 5) Stripe webhook invoice.payment_failed -> marks past_due; customer.subscription.deleted -> downgrades to free/canceled
        const failedRaw = JSON.stringify({
          id: 'evt_stripe_inv_fail_01',
          type: 'invoice.payment_failed',
          data: {
            object: {
              customer: 'cus_live_alice',
              subscription: 'sub_live_alice',
              subscription_details: { metadata: { uid: 'u_alice' } },
            },
          },
        });
        const failRes = await fetch(`${liveBase}/api/billing/webhooks/stripe`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': signStripeWebhook(failedRaw, liveCfg.stripeWebhookSecret!),
          },
          body: failedRaw,
        });
        assert.equal(failRes.status, 200);
        assert.equal(
          ((await failRes.json()) as { entitlement: { status: string } }).entitlement.status,
          'past_due',
        );
        const billingPastDue = await fetch(`${liveBase}/api/billing/me`, {
          headers: { cookie: aliceCookie },
        });
        const billingStatus = await billingPastDue.json();
        assert.equal(billingStatus.subscribedPlan, 'pro');
        assert.equal(billingStatus.plan, 'free');
        assert.equal(billingStatus.status, 'past_due');
        assert.deepEqual(billingStatus.features, featuresForPlan('free'));

        const deletedRaw = JSON.stringify({
          id: 'evt_stripe_sub_del_01',
          type: 'customer.subscription.deleted',
          data: {
            object: {
              id: 'sub_live_alice',
              customer: 'cus_live_alice',
              metadata: { uid: 'u_alice' },
            },
          },
        });
        const delRes = await fetch(`${liveBase}/api/billing/webhooks/stripe`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': signStripeWebhook(deletedRaw, liveCfg.stripeWebhookSecret!),
          },
          body: deletedRaw,
        });
        assert.equal(delRes.status, 200);
        const delJson = (await delRes.json()) as {
          duplicate: boolean;
          entitlement: { plan: string; status: string };
        };
        assert.equal(delJson.duplicate, false);
        assert.equal(delJson.entitlement.plan, 'free');
        assert.equal(delJson.entitlement.status, 'canceled');

        // Replay customer.subscription.deleted -> duplicate: true
        const delReplay = await fetch(`${liveBase}/api/billing/webhooks/stripe`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'stripe-signature': signStripeWebhook(deletedRaw, liveCfg.stripeWebhookSecret!),
          },
          body: deletedRaw,
        });
        assert.equal(delReplay.status, 200);
        assert.equal(((await delReplay.json()) as { duplicate: boolean }).duplicate, true);
      } finally {
        await new Promise<void>((resolve) => liveSrv.close(() => resolve()));
      }
    });

    it('never returns fake external 404 checkout URLs, supports sandbox confirm & 503 in production, and persists seat quote requests with email notifications', async () => {
      clearDevMailOutbox();
      const sbxStore = new MemoryStore();
      await openPurchases(sbxStore);
      const sbxCfg = makeConfig({ labUrlTemplate: mockLabHubUrl });
      const sbxApp = createApp(sbxCfg, sbxStore);
      const sbxSrv = http.createServer(sbxApp);
      await new Promise<void>((resolve) => sbxSrv.listen(0, '127.0.0.1', resolve));
      const sbxBase = `http://127.0.0.1:${(sbxSrv.address() as AddressInfo).port}`;

      const prevNodeEnv = process.env.NODE_ENV;
      const prevAllowSbx = process.env.ALLOW_SANDBOX_BILLING;
      try {
        const carolCookie = await loginCookie(sbxBase, 'CODE-CAROL');

        // 1) Sandbox checkout returns checkoutUrl: null (no fake external URL) + sandboxConfirmPath
        const chkRes = await fetch(`${sbxBase}/api/billing/checkout`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ planId: 'pro', provider: 'stripe' }),
        });
        assert.equal(chkRes.status, 200);
        const chkJson = (await chkRes.json()) as {
          ok: boolean;
          mode: string;
          sessionId: string;
          checkoutUrl: string | null;
          sandboxConfirmPath: string;
        };
        assert.equal(chkJson.mode, 'sandbox');
        assert.equal(chkJson.checkoutUrl, null);
        assert.equal(chkJson.sandboxConfirmPath, '/api/billing/sandbox/confirm');

        // Confirm sandbox payment -> activates Pro entitlement
        const confirmRes = await fetch(`${sbxBase}/api/billing/sandbox/confirm`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ sessionId: chkJson.sessionId }),
        });
        assert.equal(confirmRes.status, 200);
        const confirmJson = (await confirmRes.json()) as {
          activated: boolean;
          entitlement: { plan: string };
        };
        assert.equal(confirmJson.activated, true);
        assert.equal(confirmJson.entitlement.plan, 'pro');

        // Sandbox portal fallback returns portalUrl: null with helpful message
        const sbxPortal = await fetch(`${sbxBase}/api/billing/portal`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        });
        assert.equal(sbxPortal.status, 200);
        const sbxPortalJson = (await sbxPortal.json()) as {
          mode: string;
          portalUrl: string | null;
        };
        assert.equal(sbxPortalJson.mode, 'sandbox');
        assert.equal(sbxPortalJson.portalUrl, null);

        // 2) Enterprise Seat Quote Request persists in quote_requests & dispatches 2 emails
        const quoteRes = await fetch(`${sbxBase}/api/billing/quote-request`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({
            orgName: 'CyberDefense VN',
            contactEmail: 'ciso@cyberdefense.vn',
            seats: 50,
            notes: 'Need Okta SAML 2.0 + quarterly CISO reports.',
          }),
        });
        assert.equal(quoteRes.status, 201);
        const quoteJson = (await quoteRes.json()) as {
          ok: boolean;
          quote: { id: string; orgName: string; seats: number; status: string };
        };
        assert.equal(quoteJson.ok, true);
        assert.equal(quoteJson.quote.orgName, 'CyberDefense VN');
        assert.equal(quoteJson.quote.seats, 50);
        assert.equal(quoteJson.quote.status, 'pending');

        const storedQuotes = await sbxStore.listQuoteRequests('u_carol');
        assert.equal(storedQuotes.length, 1);
        assert.equal(storedQuotes[0].id, quoteJson.quote.id);

        const outbox = getDevMailOutbox();
        assert.ok(
          outbox.some(
            (m) =>
              m.to === 'ciso@cyberdefense.vn' && m.tags?.category === 'quote_request_confirmation',
          ),
        );
        assert.ok(outbox.some((m) => m.tags?.category === 'quote_request_sales_alert'));

        // 3) In production without provider keys -> 503 provider_not_configured & 403 sandbox_disabled
        process.env.NODE_ENV = 'production';
        delete process.env.ALLOW_SANDBOX_BILLING;
        const prodChk = await fetch(`${sbxBase}/api/billing/checkout`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ planId: 'enterprise', provider: 'stripe' }),
        });
        assert.equal(prodChk.status, 503);
        assert.equal(((await prodChk.json()) as { code: string }).code, 'provider_not_configured');

        const prodConfirm = await fetch(`${sbxBase}/api/billing/sandbox/confirm`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ sessionId: 'sbx_fake_prod_session' }),
        });
        assert.equal(prodConfirm.status, 403);
        assert.equal(((await prodConfirm.json()) as { code: string }).code, 'sandbox_disabled');
      } finally {
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
        if (prevAllowSbx === undefined) delete process.env.ALLOW_SANDBOX_BILLING;
        else process.env.ALLOW_SANDBOX_BILLING = prevAllowSbx;
        await new Promise<void>((resolve) => sbxSrv.close(() => resolve()));
      }
    });

    it('keeps every lab free but enforces Pro on Volley, Exam Vouchers with atomic decrement, and retake cooldown (429)', async () => {
      const prevBypass = process.env.DEV_BYPASS_ENTITLEMENTS;
      process.env.DEV_BYPASS_ENTITLEMENTS = '0';
      const entStore = new MemoryStore();
      await openPurchases(entStore);
      const entCfg = makeConfig({ labUrlTemplate: mockLabHubUrl });
      const entApp = createApp(entCfg, entStore);
      const entSrv = http.createServer(entApp);
      await new Promise<void>((resolve) => entSrv.listen(0, '127.0.0.1', resolve));
      const entBase = `http://127.0.0.1:${(entSrv.address() as AddressInfo).port}`;

      try {
        const carolCookie = await loginCookie(entBase, 'CODE-CAROL');

        // 1) Free user CAN launch Apprentice lab (ch01-orders-idor) & run standard Forge proxy
        const freeApprenticeLaunch = await fetch(`${entBase}/api/labs/ch01-orders-idor/launch`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        });
        assert.equal(freeApprenticeLaunch.status, 200);

        const freeNormalProxy = await fetch(`${entBase}/api/labs/ch01-orders-idor/proxy`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ method: 'GET', path: '/' }),
        });
        assert.equal(freeNormalProxy.status, 200);

        // 2) Free user gets 403 pro_required on Volley (intruderLite: true)
        const freeIntruder = await fetch(`${entBase}/api/labs/ch01-orders-idor/proxy`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ method: 'GET', path: '/', intruderLite: true }),
        });
        assert.equal(freeIntruder.status, 403);
        assert.equal(((await freeIntruder.json()) as { code: string }).code, 'pro_required');

        // 3) Free user CAN launch a Practitioner lab (ch01-admin-access)
        const freePractitioner = await fetch(`${entBase}/api/labs/ch01-admin-access/launch`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        });
        assert.equal(freePractitioner.status, 200);

        // 4) Free user with 0 vouchers gets 402 voucher_required on POST /api/exams/start
        const noVoucherExam = await fetch(`${entBase}/api/exams/start`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ tierId: 'tcwa' }),
        });
        assert.equal(noVoucherExam.status, 402);
        assert.equal(((await noVoucherExam.json()) as { code: string }).code, 'voucher_required');

        // 5) Purchase 1 TCWA voucher via sandbox checkout -> confirm -> start exam -> voucher atomically decrements 1 -> 0
        const vChk = await fetch(`${entBase}/api/billing/checkout`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ voucherTier: 'tcwa', quantity: 1, provider: 'payos' }),
        });
        const vSessionId = ((await vChk.json()) as { sessionId: string }).sessionId;
        const vConfirm = await fetch(`${entBase}/api/billing/sandbox/confirm`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ sessionId: vSessionId }),
        });
        assert.equal(vConfirm.status, 200);
        assert.equal((await entStore.getEntitlement('u_carol'))?.vouchers.tcwa, 1);

        const examStartOk = await fetch(`${entBase}/api/exams/start`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ tierId: 'tcwa' }),
        });
        assert.equal(examStartOk.status, 201);
        const attemptId = ((await examStartOk.json()) as { id: string }).id;
        assert.equal((await entStore.getEntitlement('u_carol'))?.vouchers.tcwa, 0);

        // End exam early, then verify retakeCooldownUntil triggers 429 retake_cooldown
        await fetch(`${entBase}/api/exams/${attemptId}/finish`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        });
        const curEnt = (await entStore.getEntitlement('u_carol'))!;
        await entStore.saveEntitlement({
          ...curEnt,
          plan: 'pro',
          status: 'active',
          vouchers: { ...curEnt.vouchers, tcwa: 1 },
          updatedAt: Date.now(),
        });
        const naturalCooldown = await fetch(`${entBase}/api/exams/start`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ tierId: 'tcwa' }),
        });
        assert.equal(naturalCooldown.status, 429);
        assert.equal((await naturalCooldown.json()).code, 'retake_cooldown');
        assert.equal((await entStore.getEntitlement('u_carol'))?.vouchers.tcwa, 1);
        const available = await fetch(`${entBase}/api/exams`, { headers: { cookie: carolCookie } });
        assert.equal(
          (await available.json()).tiers.find((tier: { id: string }) => tier.id === 'tcwa').access
            .blockedBy,
          'retake_cooldown',
        );
        await entStore.saveEntitlement({
          ...(await entStore.getEntitlement('u_carol'))!,
          retakeCooldownUntil: Date.now() + 60 * 60_000,
          updatedAt: Date.now(),
        });

        const cooldownRes = await fetch(`${entBase}/api/exams/start`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ tierId: 'tcwa' }),
        });
        assert.equal(cooldownRes.status, 429);
        assert.equal(((await cooldownRes.json()) as { code: string }).code, 'retake_cooldown');

        // 6) With Pro plan active, Volley now succeeds
        const proPractitioner = await fetch(`${entBase}/api/labs/ch01-admin-access/launch`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({}),
        });
        assert.equal(proPractitioner.status, 200);

        const proIntruder = await fetch(`${entBase}/api/labs/ch01-orders-idor/proxy`, {
          method: 'POST',
          headers: authedHeaders(carolCookie),
          body: JSON.stringify({ method: 'GET', path: '/', intruderLite: true }),
        });
        assert.equal(proIntruder.status, 200);
      } finally {
        if (prevBypass === undefined) delete process.env.DEV_BYPASS_ENTITLEMENTS;
        else process.env.DEV_BYPASS_ENTITLEMENTS = prevBypass;
        await new Promise<void>((resolve) => entSrv.close(() => resolve()));
      }
    });

    it('keeps purchases closed until an operator opens them', async () => {
      const closedStore = new MemoryStore();
      const srv = http.createServer(createApp(makeConfig(), closedStore));
      await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
      const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
      const open = async () =>
        ((await (await fetch(`${base}/api/billing/plans`)).json()) as { checkoutOpen: boolean })
          .checkoutOpen;
      try {
        const headers = authedHeaders(await loginCookie(base, 'CODE-CAROL'));
        const buy = (body: object) =>
          fetch(`${base}/api/billing/checkout`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          });
        assert.equal(await open(), false);
        assert.equal((await buy({ planId: 'pro' })).status, 503);
        await openPurchases(closedStore);
        assert.equal(await open(), true);

        // Test payment in VND: one month, one seat, and a receipt that says what was charged.
        const session = (await (
          await buy({ planId: 'pro', provider: 'payos', quantity: 5 })
        ).json()) as { sessionId: string; amountVnd: number };
        assert.equal(session.amountVnd, 729_000);
        const confirm = () =>
          fetch(`${base}/api/billing/sandbox/confirm`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ sessionId: session.sessionId }),
          });
        assert.equal((await confirm()).status, 200);
        assert.equal((await confirm()).status, 404);
        const me = (await (await fetch(`${base}/api/billing/me`, { headers })).json()) as {
          plan: string;
          receipts: { currency: string; amountVnd: number }[];
        };
        assert.equal(me.plan, 'pro');
        assert.deepEqual(
          me.receipts.map((r) => [r.currency, r.amountVnd]),
          [['VND', 729_000]],
        );
        assert.equal((await buy({ planId: 'pro' })).status, 409);
        assert.equal((await buy({ planId: 'free' })).status, 400);
      } finally {
        await new Promise<void>((resolve) => srv.close(() => resolve()));
      }
    });

    it('exposes sandboxEnabled on GET /api/billing/catalog and grants Enterprise plan with seatLimit 25 via sandbox checkout', async () => {
      const carolCookie = await loginCookie(baseUrl, 'CODE-CAROL');

      const catalogRes = await fetch(`${baseUrl}/api/billing/catalog`);
      assert.equal(catalogRes.status, 200);
      const catalogJson = (await catalogRes.json()) as {
        sandboxEnabled: boolean;
        plans: Array<{ id: string }>;
      };
      assert.equal(catalogJson.sandboxEnabled, true);
      assert.ok(catalogJson.plans.some((p) => p.id === 'enterprise'));

      const checkoutRes = await fetch(`${baseUrl}/api/billing/checkout`, {
        method: 'POST',
        headers: authedHeaders(carolCookie),
        body: JSON.stringify({ planId: 'enterprise', provider: 'stripe' }),
      });
      assert.equal(checkoutRes.status, 200);
      const checkoutJson = (await checkoutRes.json()) as {
        ok: boolean;
        mode: string;
        sessionId: string;
        itemId: string;
      };
      assert.equal(checkoutJson.ok, true);
      assert.equal(checkoutJson.mode, 'sandbox');
      assert.equal(checkoutJson.itemId, 'enterprise');

      const confirmRes = await fetch(`${baseUrl}/api/billing/sandbox/confirm`, {
        method: 'POST',
        headers: authedHeaders(carolCookie),
        body: JSON.stringify({ sessionId: checkoutJson.sessionId }),
      });
      assert.equal(confirmRes.status, 200);
      const confirmJson = (await confirmRes.json()) as {
        ok: boolean;
        activated: boolean;
        entitlement: { plan: string; seatLimit?: number };
      };
      assert.equal(confirmJson.ok, true);
      assert.equal(confirmJson.activated, true);
      assert.equal(confirmJson.entitlement.plan, 'enterprise');
      assert.equal(confirmJson.entitlement.seatLimit, 25);

      const meRes = await fetch(`${baseUrl}/api/billing/me`, {
        headers: { cookie: carolCookie },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as { plan: string; seatLimit: number };
      assert.equal(meJson.plan, 'enterprise');
      assert.equal(meJson.seatLimit, 25);
    });
  });

  describe('5. Batch V3-1 — Route×Tier Entitlement Matrix, Anti-Enumeration, OPEN_SIGNUP & Platform Hardening', () => {
    it('enforces unified assertLabAccess across EVERY /api/labs/:id/* route for Free, Pro and Staff (all allowed), and hides examOnly as 404', async () => {
      const prevBypass = process.env.DEV_BYPASS_ENTITLEMENTS;
      process.env.DEV_BYPASS_ENTITLEMENTS = '0';

      const matrixStore = new MemoryStore();
      const matrixCfg = makeConfig({
        labUrlTemplate: mockLabHubUrl,
        invites: new Map([
          ['CODE-FREE', { code: 'CODE-FREE', id: 'u_free', name: 'Free Learner', role: 'student' }],
          ['CODE-PRO', { code: 'CODE-PRO', id: 'u_pro', name: 'Pro Learner', role: 'student' }],
          ['CODE-STAFF', { code: 'CODE-STAFF', id: 'u_staff', name: 'QA Staff', role: 'staff' }],
        ]),
      });
      const matrixApp = createApp(matrixCfg, matrixStore);
      const matrixSrv = http.createServer(matrixApp);
      await new Promise<void>((resolve) => matrixSrv.listen(0, '127.0.0.1', resolve));
      const mBase = `http://127.0.0.1:${(matrixSrv.address() as AddressInfo).port}`;

      try {
        const freeCookie = await loginCookie(mBase, 'CODE-FREE');
        const proCookie = await loginCookie(mBase, 'CODE-PRO');
        const staffCookie = await loginCookie(mBase, 'CODE-STAFF');

        await matrixStore.saveEntitlement({
          uid: 'u_pro',
          plan: 'pro',
          status: 'active',
          vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
          updatedAt: Date.now(),
        });

        const PRO_LAB = 'ch01-admin-access'; // Practitioner lab (no prerequisites)
        const APPRENTICE_LAB = 'ch01-orders-idor';

        // 1. Every plan sees the same catalog
        const catalogIds = async (cookie: string) =>
          (
            (await (await fetch(`${mBase}/api/labs`, { headers: { cookie } })).json()) as Array<{
              id: string;
            }>
          ).map((l) => l.id);
        const freeIds = await catalogIds(freeCookie);
        assert.ok(freeIds.includes(PRO_LAB) && freeIds.includes(APPRENTICE_LAB));
        assert.deepEqual(await catalogIds(proCookie), freeIds);
        assert.deepEqual(await catalogIds(staffCookie), freeIds);

        // 2. Detail page GET /api/labs/:id returns 200 unlocked for Free on a Practitioner lab
        const freeDetailRes = await fetch(`${mBase}/api/labs/${PRO_LAB}`, {
          headers: { cookie: freeCookie },
        });
        assert.equal(freeDetailRes.status, 200);
        // 3. Anti-enumeration: non-staff GET/POST on ch90-exam-catalog MUST return 404 (not 403)
        for (const cookie of [freeCookie, proCookie]) {
          const examDetail = await fetch(`${mBase}/api/labs/ch90-exam-catalog`, {
            headers: { cookie },
          });
          assert.equal(
            examDetail.status,
            404,
            'non-staff GET /api/labs/ch90-exam-catalog must be 404',
          );
          assert.equal(((await examDetail.json()) as { code: string }).code, 'not_found');

          const examProxy = await fetch(`${mBase}/api/labs/ch90-exam-catalog/proxy`, {
            method: 'POST',
            headers: authedHeaders(cookie),
            body: JSON.stringify({ method: 'GET', path: '/' }),
          });
          assert.equal(examProxy.status, 404, 'non-staff /proxy on examOnly must be 404');
        }

        // 4. Route × Tier Matrix across EVERY lab route on Practitioner lab (ch01-admin-access)
        const routes: Array<{
          name: string;
          method: 'GET' | 'POST';
          path: string;
          body?: (uid: string) => unknown;
        }> = [
          {
            name: 'POST /launch',
            method: 'POST',
            path: `/api/labs/${PRO_LAB}/launch`,
            body: () => ({}),
          },
          {
            name: 'POST /proxy',
            method: 'POST',
            path: `/api/labs/${PRO_LAB}/proxy`,
            body: () => ({ method: 'GET', path: '/' }),
          },
          { name: 'GET /traffic', method: 'GET', path: `/api/labs/${PRO_LAB}/traffic` },
          {
            name: 'POST /traffic/clear',
            method: 'POST',
            path: `/api/labs/${PRO_LAB}/traffic/clear`,
            body: () => ({}),
          },
          {
            name: 'POST /reset',
            method: 'POST',
            path: `/api/labs/${PRO_LAB}/reset`,
            body: () => ({}),
          },
          {
            name: 'POST /submit',
            method: 'POST',
            path: `/api/labs/${PRO_LAB}/submit`,
            body: (uid) => ({ flag: flagFor(labSecret(matrixCfg.master, PRO_LAB), uid) }),
          },
          { name: 'GET /hints', method: 'GET', path: `/api/labs/${PRO_LAB}/hints` },
          {
            name: 'POST /hints/0',
            method: 'POST',
            path: `/api/labs/${PRO_LAB}/hints/0`,
            body: () => ({}),
          },
          { name: 'GET /writeup', method: 'GET', path: `/api/labs/${PRO_LAB}/writeup` },
        ];

        // 4a. FREE tier -> ALL routes allowed
        for (const rt of routes) {
          const res = await fetch(`${mBase}${rt.path}`, {
            method: rt.method,
            headers: rt.method === 'POST' ? authedHeaders(freeCookie) : { cookie: freeCookie },
            body:
              rt.method === 'POST' ? JSON.stringify(rt.body ? rt.body('u_free') : {}) : undefined,
          });
          assert.equal(res.status, 200, `Free user on ${rt.name} must succeed with 200`);
        }

        // 4b. PRO tier -> ALL routes allowed (note: /submit solves the lab first so /writeup also returns 200!)
        for (const rt of routes) {
          const res = await fetch(`${mBase}${rt.path}`, {
            method: rt.method,
            headers: rt.method === 'POST' ? authedHeaders(proCookie) : { cookie: proCookie },
            body:
              rt.method === 'POST' ? JSON.stringify(rt.body ? rt.body('u_pro') : {}) : undefined,
          });
          assert.equal(res.status, 200, `Pro user on ${rt.name} must succeed with 200`);
        }

        // 4c. STAFF tier -> ALL routes allowed
        for (const rt of routes) {
          const res = await fetch(`${mBase}${rt.path}`, {
            method: rt.method,
            headers: rt.method === 'POST' ? authedHeaders(staffCookie) : { cookie: staffCookie },
            body:
              rt.method === 'POST' ? JSON.stringify(rt.body ? rt.body('u_staff') : {}) : undefined,
          });
          assert.equal(res.status, 200, `Staff user on ${rt.name} must succeed with 200`);
        }
      } finally {
        if (prevBypass === undefined) delete process.env.DEV_BYPASS_ENTITLEMENTS;
        else process.env.DEV_BYPASS_ENTITLEMENTS = prevBypass;
        await new Promise<void>((resolve) => matrixSrv.close(() => resolve()));
      }
    });

    it('defaults OPEN_SIGNUP to ON, enforces 10-char password policy, hides commit/env on /api/version, uses failed-only login RL, and excludes staff from public leaderboard & public exam credentials', async () => {
      // 1. OPEN_SIGNUP defaults to true unless explicitly set to '0'
      const defaultCfg = loadConfig({ MASTER_SECRET: cfg.master });
      assert.equal(defaultCfg.openSignup, true);
      const closedCfg = loadConfig({ MASTER_SECRET: cfg.master, OPEN_SIGNUP: '0' });
      assert.equal(closedCfg.openSignup, false);

      // 2. Stronger >= 10 char password policy (upper + lower + digit)
      assert.equal(validatePasswordPolicy('Short1A').valid, false);
      assert.equal(validatePasswordPolicy('lowercase123').valid, false);
      assert.equal(validatePasswordPolicy('UPPERCASE123').valid, false);
      assert.equal(validatePasswordPolicy('NoNumbersHere').valid, false);
      assert.equal(validatePasswordPolicy('StrongPass2026').valid, true);

      const secStore = new MemoryStore();
      const secCfg = makeConfig({
        labUrlTemplate: mockLabHubUrl,
        invites: new Map([
          ['STU-1', { code: 'STU-1', id: 'u_stu_rank', name: 'Student Ranked', role: 'student' }],
          ['STF-1', { code: 'STF-1', id: 'u_staff_qa', name: 'Staff QA', role: 'staff' }],
        ]),
      });
      const secApp = createApp(secCfg, secStore);
      const secSrv = http.createServer(secApp);
      await new Promise<void>((resolve) => secSrv.listen(0, '127.0.0.1', resolve));
      const sBase = `http://127.0.0.1:${(secSrv.address() as AddressInfo).port}`;

      try {
        // 3. Failed-Only Login Rate Limit: 15 valid logins from same IP NEVER get 429
        let stuCookie = '';
        for (let i = 0; i < 15; i++) {
          stuCookie = await loginCookie(sBase, 'STU-1');
        }
        const staffCookie = await loginCookie(sBase, 'STF-1');

        // 4. GET /api/version hides commit & env from anon & student, shows only to staff
        const anonVer = (await (await fetch(`${sBase}/api/version`)).json()) as Record<
          string,
          unknown
        >;
        assert.equal(anonVer.ok, true);
        assert.ok(typeof anonVer.version === 'string');
        assert.equal('commit' in anonVer, false, 'anon /api/version must omit commit');
        assert.equal('env' in anonVer, false, 'anon /api/version must omit env');

        const stuVer = (await (
          await fetch(`${sBase}/api/version`, { headers: { cookie: stuCookie } })
        ).json()) as Record<string, unknown>;
        assert.equal(stuVer.ok, true);
        assert.equal('commit' in stuVer, false, 'student /api/version must omit commit');
        assert.equal('env' in stuVer, false, 'student /api/version must omit env');

        const staffVer = (await (
          await fetch(`${sBase}/api/version`, { headers: { cookie: staffCookie } })
        ).json()) as Record<string, unknown>;
        assert.equal(staffVer.ok, true);
        assert.ok(typeof staffVer.commit === 'string');
        assert.ok(typeof staffVer.env === 'string');

        // 5. Staff excluded from public Leaderboard even with more solves than student
        const now = Date.now();
        await secStore.putProgress('u_staff_qa', 'ch01-orders-idor', {
          activeMinutes: 5,
          wrongSubmits: 0,
          solvedAt: now - 5000,
        });
        await secStore.putProgress('u_staff_qa', 'ch01-admin-access', {
          activeMinutes: 5,
          wrongSubmits: 0,
          solvedAt: now - 4000,
        });
        await secStore.putProgress('u_stu_rank', 'ch01-orders-idor', {
          activeMinutes: 10,
          wrongSubmits: 0,
          solvedAt: now - 3000,
        });

        const rankConsent = await fetch(`${sBase}/api/me`, {
          method: 'PATCH',
          headers: authedHeaders(stuCookie),
          body: JSON.stringify({ showOnLeaderboard: true }),
        });
        assert.equal(rankConsent.status, 200);

        const lbRes = await fetch(`${sBase}/api/leaderboard`, {
          headers: { cookie: stuCookie },
        });
        assert.equal(lbRes.status, 200);
        const lbJson = (await lbRes.json()) as {
          entries: Array<{ uid: string; rank: number }>;
          top3: Array<{ uid: string }>;
        };
        assert.ok(
          !lbJson.entries.some((e) => e.uid === 'u_staff_qa'),
          'staff account must never appear on public leaderboard',
        );
        assert.equal(lbJson.entries[0]?.uid, 'u_stu_rank');
        assert.equal(lbJson.entries[0]?.rank, 1);

        // 6. Staff practice exam run is marked isStaffPractice and does NOT issue a public Gold Seal credential
        const startStaffExam = await fetch(`${sBase}/api/exams/start`, {
          method: 'POST',
          headers: authedHeaders(staffCookie),
          body: JSON.stringify({ tierId: 'tcwa' }),
        });
        assert.equal(startStaffExam.status, 201);
        const staffAttempt = (await startStaffExam.json()) as {
          id: string;
          isStaffPractice?: boolean;
          stages: Array<{ stageIndex: number }>;
        };
        assert.equal(staffAttempt.isStaffPractice, true);

        const storedAttempt = (await secStore.getExamAttempt(staffAttempt.id))!;
        for (const st of storedAttempt.stages) {
          const flag = flagFor(labSecret(secCfg.master, st.labId), 'u_staff_qa');
          const subRes = await fetch(`${sBase}/api/exams/${staffAttempt.id}/submit`, {
            method: 'POST',
            headers: authedHeaders(staffCookie),
            body: JSON.stringify({ stageIndex: st.stageIndex, flag }),
          });
          assert.equal(subRes.status, 200);
        }
        const finalAttempt = (await (
          await fetch(`${sBase}/api/exams/${staffAttempt.id}`, {
            headers: { cookie: staffCookie },
          })
        ).json()) as { certificateId: string; pdfUrl: string | null; isStaffPractice?: boolean };
        assert.equal(finalAttempt.isStaffPractice, true);
        assert.equal(finalAttempt.pdfUrl, null);
        assert.ok(finalAttempt.certificateId);

        const verifyRes = await fetch(`${sBase}/api/verify/${finalAttempt.certificateId}`);
        assert.equal(verifyRes.status, 200);
        const verifyJson = (await verifyRes.json()) as {
          valid: boolean;
          isStaffPractice: boolean;
          status: string;
          pdfUrl: string | null;
          signatureDigest: string | null;
        };
        assert.equal(verifyJson.valid, false);
        assert.equal(verifyJson.isStaffPractice, true);
        assert.equal(verifyJson.status, 'Staff practice run — not a public credential');
        assert.equal(verifyJson.pdfUrl, null);
        assert.equal(verifyJson.signatureDigest, null);

        const pdfRes = await fetch(`${sBase}/api/certificates/${finalAttempt.certificateId}/pdf`);
        assert.equal(pdfRes.status, 403);

        // 7. Failed logins DO trigger 429 after 10 failures
        for (let i = 0; i < 10; i++) {
          const bad = await fetch(`${sBase}/api/login`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-requested-with': 'fetch',
              origin: 'http://localhost:3001',
            },
            body: JSON.stringify({ code: `BAD-CODE-${i}` }),
          });
          assert.equal(bad.status, 401);
        }
        const lockedOut = await fetch(`${sBase}/api/login`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-requested-with': 'fetch',
            origin: 'http://localhost:3001',
          },
          body: JSON.stringify({ code: 'BAD-CODE-11' }),
        });
        assert.equal(lockedOut.status, 429);
        assert.equal(((await lockedOut.json()) as { code: string }).code, 'rate_limited');
      } finally {
        await new Promise<void>((resolve) => secSrv.close(() => resolve()));
      }
    });
  });
});
