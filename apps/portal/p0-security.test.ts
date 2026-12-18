import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import { labSecret, sign } from '../../core/crypto.ts';
import { MemoryDistributedCache, type DistributedCache } from '../../core/distributed-cache.ts';
import { clearDevMailOutbox, getDevMailOutbox, sendEmail } from '../../core/mailer.ts';
import {
  buildOtpAuthUri,
  computeTotp,
  consumeBackupCode,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotp,
} from '../../core/mfa.ts';
import { MemoryStore } from '../../core/store.ts';
import {
  TrafficStore,
  normalizeHeadersRecord,
  redactCookieHeaderValue,
  redactSetCookieValue,
  sanitizeRawHttpMessage,
} from '../lab-shop/traffic.ts';
import { createServerlessLabHandler } from '../lab-shop/serverless.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER = 'p0-security-test-master-secret-0123456789abcdef0123456789abcdef';
const ORIGIN = 'http://localhost:3001';
const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return (server.address() as AddressInfo).port;
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

async function startPortal(opts?: {
  openSignup?: boolean;
  labUrlTemplate?: string;
  invites?: string;
  cache?: DistributedCache;
  store?: MemoryStore;
}) {
  const store = opts?.store ?? new MemoryStore();
  const cfg = loadConfig({
    MASTER_SECRET: MASTER,
    WEB_ORIGIN: ORIGIN,
    ALLOW_UNVERIFIED: '1',
    HEALTH_FILE: '/nonexistent',
    OPEN_SIGNUP: opts?.openSignup ? '1' : '0',
    LAB_URL_TEMPLATE: opts?.labUrlTemplate ?? 'http://127.0.0.1:4199/lab/{lab}',
    INVITES: opts?.invites ?? 'stu_code:u_stu1:Alice Student,staff_code:u_staff1:Admin Staff:staff',
  });
  const app = createApp(cfg, store, undefined, opts?.cache ? { cache: opts.cache } : undefined);
  const server = createServer(app);
  const port = await listen(server);
  const baseUrl = `http://127.0.0.1:${port}`;

  const req = async (
    path: string,
    init: {
      method?: string;
      body?: unknown;
      cookie?: string;
      headers?: Record<string, string>;
    } = {},
  ) => {
    const headers: Record<string, string> = { ...(init.headers ?? {}) };
    if (init.cookie) headers.cookie = init.cookie;
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      redirect: 'manual',
    });
    const setCookie = res.headers.get('set-cookie') ?? '';
    const cookiePair = setCookie.split(';')[0] ?? '';
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON
    }
    return { status: res.status, headers: res.headers, setCookie, cookie: cookiePair, text, json };
  };

  return {
    store,
    cfg,
    baseUrl,
    req,
    close: () => closeServer(server),
  };
}

describe('P0-1: Registration ATO Lockdown, Transactional Mailer, Password Reset & TOTP MFA', () => {
  it('blocks POST /api/register by default and in production, and blocks existing-user/staff ATO even in dev mode', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevQuickReg = process.env.ALLOW_DEV_QUICK_REGISTER;
    const env = await startPortal({ openSignup: true });
    try {
      // 1. Default mode (ALLOW_DEV_QUICK_REGISTER unset): must reject 403 registration_disabled
      delete process.env.ALLOW_DEV_QUICK_REGISTER;
      process.env.NODE_ENV = 'development';
      const defaultRes = await env.req('/api/register', {
        headers: CSRF,
        body: { name: 'Attacker', email: 'newlearner@example.com' },
      });
      assert.equal(defaultRes.status, 403);
      assert.equal(defaultRes.json.code, 'registration_disabled');
      assert.equal(defaultRes.setCookie, '');

      // 2. Production mode even with ALLOW_DEV_QUICK_REGISTER=1: MUST STILL reject 403
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_DEV_QUICK_REGISTER = '1';
      const prodRes = await env.req('/api/register', {
        headers: CSRF,
        body: { name: 'Prod Attacker', email: 'prod@example.com' },
      });
      assert.equal(prodRes.status, 403);
      assert.equal(prodRes.json.code, 'registration_disabled');
      assert.equal(prodRes.setCookie, '');

      // 3. Local dev quick-register mode: brand-new user works, existing user/staff ATO ALWAYS fails 409
      process.env.NODE_ENV = 'development';
      process.env.ALLOW_DEV_QUICK_REGISTER = '1';

      // Seed an existing staff user whose uid matches hash(email) AND another staff user with matching email field
      const staffEmail = 'boss@try2at.dev';
      const derivedStaffUid = `u_${createHash('sha256').update(staffEmail).digest('hex').slice(0, 12)}`;
      await env.store.putUser({
        id: derivedStaffUid,
        name: 'Platform Admin',
        email: staffEmail,
        role: 'staff',
      });
      await env.store.putUser({
        id: 'u_other_staff',
        name: 'Other Instructor',
        email: 'instructor@try2at.dev',
        role: 'staff',
      });

      const ato1 = await env.req('/api/register', {
        headers: CSRF,
        body: { name: 'Hijacker', email: staffEmail },
      });
      assert.equal(ato1.status, 409);
      assert.equal(ato1.json.code, 'account_exists');
      assert.equal(ato1.setCookie, '', 'must never issue psess cookie for existing account');

      const ato2 = await env.req('/api/register', {
        headers: CSRF,
        body: { name: 'Hijacker 2', email: 'INSTRUCTOR@try2at.dev' },
      });
      assert.equal(ato2.status, 409);
      assert.equal(ato2.json.code, 'account_exists');
      assert.equal(ato2.setCookie, '');

      // Brand-new learner succeeds ONCE
      const created = await env.req('/api/register', {
        headers: CSRF,
        body: { name: 'Fresh Learner', email: 'fresh@example.com' },
      });
      assert.equal(created.status, 200);
      assert.equal(created.json.role, 'student');
      assert.ok(created.cookie.startsWith('psess='));

      // Re-registering the same fresh email MUST fail 409 (never sign into existing user)
      const duplicate = await env.req('/api/register', {
        headers: CSRF,
        body: { name: 'Impostor', email: 'fresh@example.com' },
      });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.json.code, 'account_exists');
      assert.equal(duplicate.setCookie, '');
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevQuickReg === undefined) delete process.env.ALLOW_DEV_QUICK_REGISTER;
      else process.env.ALLOW_DEV_QUICK_REGISTER = prevQuickReg;
      await env.close();
    }
  });

  it('transactional mailer fails closed in prod without provider, supports webhook delivery, and powers single-use password reset + new-device login alerts', async () => {
    clearDevMailOutbox();

    // 1. Fail closed in production when no provider configured
    await assert.rejects(
      () =>
        sendEmail(
          { to: 'a@example.com', subject: 'Test', text: 'Body' },
          { NODE_ENV: 'production' },
        ),
      /not configured in production/i,
    );

    // 2. Real HTTP webhook delivery
    let receivedWebhook: any = null;
    let receivedAuth = '';
    const webhookServer = createServer((req, res) => {
      receivedAuth = String(req.headers.authorization ?? '');
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        receivedWebhook = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ id: 'wh_msg_123' }));
      });
    });
    const whPort = await listen(webhookServer);
    try {
      const sent = await sendEmail(
        { to: 'learner@example.com', subject: 'Welcome', text: 'Hello learner' },
        {
          NODE_ENV: 'production',
          EMAIL_WEBHOOK_URL: `http://127.0.0.1:${whPort}/mail`,
          EMAIL_WEBHOOK_SECRET: 'wh_secret_abc',
        },
      );
      assert.equal(sent.ok, true);
      assert.equal(sent.provider, 'webhook');
      assert.equal(sent.id, 'wh_msg_123');
      assert.equal(receivedAuth, 'Bearer wh_secret_abc');
      assert.equal(receivedWebhook.to, 'learner@example.com');
    } finally {
      await closeServer(webhookServer);
    }

    // 3. Password reset end-to-end: request -> outbox token -> confirm -> single-use replay rejected
    const env = await startPortal();
    try {
      clearDevMailOutbox();
      const login1 = await env.req('/api/login', {
        headers: { ...CSRF, 'user-agent': 'Device-Alpha/1.0' },
        body: { code: 'stu_code' },
      });
      assert.equal(login1.status, 200);
      await env.store.putUser({
        id: 'u_stu1',
        name: 'Alice Student',
        email: 'alice.reset@example.com',
        role: 'student',
      });

      // Logging in from a brand-new device triggers a new-device security alert email
      const login2 = await env.req('/api/login', {
        headers: { ...CSRF, 'user-agent': 'Device-Beta/2.0' },
        body: { code: 'stu_code' },
      });
      assert.equal(login2.status, 200);
      const alertMail = getDevMailOutbox().find(
        (m) => m.to === 'alice.reset@example.com' && m.tags?.category === 'new_device_login_alert',
      );
      assert.ok(alertMail, 'new-device login must send security alert email');
      assert.ok(alertMail.text.includes('Device-Beta/2.0'));

      clearDevMailOutbox();
      const reqReset = await env.req('/api/auth/password-reset', {
        headers: CSRF,
        body: { email: 'alice.reset@example.com' },
      });
      assert.equal(reqReset.status, 200);
      assert.equal(reqReset.json.ok, true);

      const outbox = getDevMailOutbox();
      assert.equal(outbox.length, 1);
      assert.equal(outbox[0]!.to, 'alice.reset@example.com');
      const tokenMatch = /Reset token:\s*(\S+)/.exec(outbox[0]!.text);
      assert.ok(tokenMatch?.[1], 'password reset email must include signed reset token');
      const resetToken = tokenMatch[1];

      // Weak password rejected by validatePasswordPolicy
      const weakRes = await env.req('/api/auth/password-reset/confirm', {
        headers: CSRF,
        body: { token: resetToken, newPassword: 'short' },
      });
      assert.equal(weakRes.status, 400);
      assert.equal(weakRes.json.code, 'weak_password');

      // Forged token rejected
      const forgedRes = await env.req('/api/auth/password-reset/confirm', {
        headers: CSRF,
        body: { token: `${resetToken}tampered`, newPassword: 'StrongPassword2026!' },
      });
      assert.equal(forgedRes.status, 400);
      assert.equal(forgedRes.json.code, 'invalid_reset_token');

      // Valid confirmation succeeds and revokes prior active sessions
      const confirmRes = await env.req('/api/auth/password-reset/confirm', {
        headers: CSRF,
        body: { token: resetToken, newPassword: 'StrongPassword2026!' },
      });
      assert.equal(confirmRes.status, 200);
      assert.equal(confirmRes.json.ok, true);
      assert.equal(confirmRes.json.passwordUpdated, true);

      // Prior session must now be revoked (fail-closed)
      const meAfterReset = await env.req('/api/me', { cookie: login2.cookie });
      assert.equal(meAfterReset.status, 401);

      // Replaying the same reset token MUST fail (single-use)
      const replayRes = await env.req('/api/auth/password-reset/confirm', {
        headers: CSRF,
        body: { token: resetToken, newPassword: 'AnotherStrongPassword2026!' },
      });
      assert.equal(replayRes.status, 400);
      assert.equal(replayRes.json.code, 'invalid_reset_token');
    } finally {
      await env.close();
    }

    // 4. Multi-replica password reset replay guard via DistributedCache
    const sharedStore = new MemoryStore();
    const sharedCache = new MemoryDistributedCache();
    const replicaA = await startPortal({ store: sharedStore, cache: sharedCache });
    const replicaB = await startPortal({ store: sharedStore, cache: sharedCache });
    try {
      clearDevMailOutbox();
      const reqRes = await replicaA.req('/api/auth/password-reset', {
        headers: CSRF,
        body: { email: 'replica.user@example.com' },
      });
      assert.equal(reqRes.status, 200);
      const tokenMatch = /Reset token:\s*(\S+)/.exec(getDevMailOutbox()[0]!.text);
      assert.ok(tokenMatch?.[1]);
      const token = tokenMatch[1];

      // Consume token on replica A
      const okA = await replicaA.req('/api/auth/password-reset/confirm', {
        headers: CSRF,
        body: { token, newPassword: 'ReplicaStrongPassword2026!' },
      });
      assert.equal(okA.status, 200);

      // Verify distributed cache key format `pwdreset:used:<sha256(token)>`
      const expectedKey = `pwdreset:used:${createHash('sha256').update(token).digest('hex')}`;
      assert.ok(
        await sharedCache.getJson(expectedKey),
        'Distributed cache must record consumed reset token',
      );

      // Replay on replica B MUST be rejected (400 invalid_reset_token)
      const replayB = await replicaB.req('/api/auth/password-reset/confirm', {
        headers: CSRF,
        body: { token, newPassword: 'AnotherReplicaPassword2026!' },
      });
      assert.equal(replayB.status, 400);
      assert.equal(replayB.json.code, 'invalid_reset_token');
    } finally {
      await replicaA.close();
      await replicaB.close();
    }
  });

  it('implements RFC 6238 TOTP MFA with ±1 step drift, backup codes, and /api/me/mfa/* endpoints without leaking secrets', async () => {
    const secret = generateTotpSecret(20);
    assert.ok(/^[A-Z2-7]{32}$/.test(secret));
    const uri = buildOtpAuthUri({ secret, accountName: 'alice@example.com' });
    assert.ok(uri.startsWith('otpauth://totp/'));
    assert.ok(uri.includes(`secret=${secret}`));

    const baseTime = 1_700_000_000_000;
    const codeNow = computeTotp(secret, baseTime);
    const codePrev = computeTotp(secret, baseTime - 30_000);
    const codeNext = computeTotp(secret, baseTime + 30_000);
    const codeFar = computeTotp(secret, baseTime + 90_000);

    assert.equal(verifyTotp(secret, codeNow, { timeMs: baseTime }), true);
    assert.equal(verifyTotp(secret, codePrev, { timeMs: baseTime }), true);
    assert.equal(verifyTotp(secret, codeNext, { timeMs: baseTime }), true);
    assert.equal(verifyTotp(secret, codeFar, { timeMs: baseTime }), false);
    assert.equal(verifyTotp(secret, '000000', { timeMs: baseTime }), codeNow === '000000');

    const { plaintext, hashes } = generateBackupCodes(8);
    assert.equal(plaintext.length, 8);
    const firstUse = consumeBackupCode(plaintext[0]!, hashes);
    assert.equal(firstUse.matched, true);
    assert.equal(firstUse.remainingHashes.length, 7);
    const secondUse = consumeBackupCode(plaintext[0]!, firstUse.remainingHashes);
    assert.equal(secondUse.matched, false);

    // End-to-end Portal /api/me/mfa/* endpoints
    const env = await startPortal();
    try {
      const login = await env.req('/api/login', { headers: CSRF, body: { code: 'stu_code' } });
      assert.equal(login.status, 200);

      const status0 = await env.req('/api/me/mfa/status', { cookie: login.cookie });
      assert.equal(status0.status, 200);
      assert.equal(status0.json.enabled, false);
      assert.equal(status0.json.pendingSetup, false);

      const setup = await env.req('/api/me/mfa/setup', {
        method: 'POST',
        headers: CSRF,
        cookie: login.cookie,
      });
      assert.equal(setup.status, 200);
      assert.ok(setup.json.secret);
      assert.ok(setup.json.otpauthUri.startsWith('otpauth://totp/'));
      assert.ok(
        typeof setup.json.qrSvg === 'string' &&
          setup.json.qrSvg.startsWith('<svg ') &&
          setup.json.qrSvg.endsWith('</svg>'),
      );
      assert.ok(
        typeof setup.json.qrDataUri === 'string' &&
          setup.json.qrDataUri.startsWith('data:image/svg+xml;base64,'),
      );
      const decodedSvg = Buffer.from(
        setup.json.qrDataUri.slice('data:image/svg+xml;base64,'.length),
        'base64',
      ).toString('utf8');
      assert.ok(decodedSvg.includes('fill="#ffffff"') && decodedSvg.includes('<path d="M'));

      // /api/me must NEVER expose mfaPendingSecret
      const meDuringSetup = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(meDuringSetup.json.mfaPendingSecret, undefined);
      assert.equal(meDuringSetup.json.mfaSecret, undefined);

      // Wrong TOTP code rejected
      const badEnable = await env.req('/api/me/mfa/enable', {
        headers: CSRF,
        cookie: login.cookie,
        body: { code: '999999' === computeTotp(setup.json.secret) ? '111111' : '999999' },
      });
      assert.equal(badEnable.status, 401);
      assert.equal(badEnable.json.code, 'invalid_mfa_code');

      // Valid TOTP code enables MFA and returns 8 backup codes
      const liveCode = computeTotp(setup.json.secret);
      const enabled = await env.req('/api/me/mfa/enable', {
        headers: CSRF,
        cookie: login.cookie,
        body: { code: liveCode },
      });
      assert.equal(enabled.status, 200);
      assert.equal(enabled.json.enabled, true);
      assert.equal(enabled.json.backupCodes.length, 8);

      // /api/me still never exposes mfaSecret or mfaBackupCodeHashes
      const meEnabled = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(meEnabled.json.mfaEnabled, true);
      assert.equal(meEnabled.json.mfaSecret, undefined);
      assert.equal(meEnabled.json.mfaBackupCodeHashes, undefined);

      const status1 = await env.req('/api/me/mfa/status', { cookie: login.cookie });
      assert.equal(status1.json.enabled, true);
      assert.equal(status1.json.backupCodesRemaining, 8);

      // Disable using one of the single-use backup codes
      const disabled = await env.req('/api/me/mfa/disable', {
        headers: CSRF,
        cookie: login.cookie,
        body: { code: enabled.json.backupCodes[0] },
      });
      assert.equal(disabled.status, 200);
      assert.equal(disabled.json.enabled, false);

      const status2 = await env.req('/api/me/mfa/status', { cookie: login.cookie });
      assert.equal(status2.json.enabled, false);
      assert.equal(status2.json.backupCodesRemaining, 0);
    } finally {
      await env.close();
    }
  });
});

describe('P0-2: psess & __Host-* Cookie Stripping and Partitioned HTTPS Lab Cookies', () => {
  it('strips psess, __Secure-psess, and __Host-* from TrafficStore headers and raw HTTP messages', () => {
    assert.equal(
      redactCookieHeaderValue(
        'psess=secret.tok; sess_lab=labval; __Host-csrf=xyz; __Secure-psess=abc',
      ),
      'sess_lab=labval',
    );
    assert.equal(redactCookieHeaderValue('psess=only_platform'), '');
    assert.equal(redactSetCookieValue('psess=leaked; Path=/; HttpOnly'), null);
    assert.equal(redactSetCookieValue('__Host-auth=leaked; Path=/; Secure'), null);
    assert.equal(
      redactSetCookieValue('sess_lab=ok; Path=/; HttpOnly'),
      'sess_lab=ok; Path=/; HttpOnly',
    );

    const normalized = normalizeHeadersRecord(
      {
        cookie: 'psess=portal-cookie-secret; __Host-sid=host-secret; sess_demo=ok',
        'set-cookie': ['psess=bad; Path=/', 'sess_demo=good; Path=/'],
        'x-internal-key': 'secret-key',
      },
      true,
    );
    assert.equal(normalized.cookie, 'sess_demo=ok');
    assert.equal(normalized['set-cookie'], 'sess_demo=good; Path=/');
    assert.equal(normalized['x-internal-key'], undefined);

    const store = new TrafficStore();
    const recorded = store.record('u_alice', {
      ts: Date.now(),
      method: 'GET',
      path: '/orders',
      httpVersion: 'HTTP/1.1',
      source: 'target',
      requestHeaders: {
        cookie: 'psess=TOP_SECRET_PSESS; __Host-platform=TOP_SECRET_HOST; sess_ch01=lab_ok',
      },
      requestBody: '',
      requestTruncated: false,
      status: 200,
      statusText: 'OK',
      responseHeaders: {
        'set-cookie': 'psess=LEAKED_SET; Path=/\nsess_ch01=lab_new; Path=/',
      },
      responseBody: 'ok',
      responseLength: 2,
      responseTruncated: false,
      contentType: 'text/plain',
      durationMs: 5,
    });

    assert.equal(recorded.requestHeaders.cookie, 'sess_ch01=lab_ok');
    assert.ok(!recorded.rawRequest.includes('TOP_SECRET_PSESS'));
    assert.ok(!recorded.rawRequest.includes('TOP_SECRET_HOST'));
    assert.ok(!recorded.rawResponse.includes('LEAKED_SET'));
    assert.ok(recorded.rawRequest.includes('sess_ch01=lab_ok'));
    assert.ok(recorded.rawResponse.includes('sess_ch01=lab_new'));

    const rawClean = sanitizeRawHttpMessage(
      'GET / HTTP/1.1\r\nCookie: psess=abc; __Host-x=1; lab=2\r\nHost: labs.example\r\n\r\nbody',
    );
    assert.ok(!rawClean.includes('psess='));
    assert.ok(!rawClean.includes('__Host-x'));
    assert.ok(rawClean.includes('Cookie: lab=2'));
  });

  it('proxyRequest strips psess & __Host-* cookies before forwarding upstream and sets Partitioned cookies on HTTPS lab responses', async () => {
    const labId = 'ch01-orders-idor';
    const derived = { [labId]: labSecret(MASTER, labId) };
    const labHandler = createServerlessLabHandler({
      secrets: derived,
      labIds: [labId],
      dataDir: ':memory:',
    });
    let observedUpstreamCookie = '';
    const labServer = createServer((req, res) => {
      observedUpstreamCookie = String(req.headers.cookie ?? '');
      void labHandler(req, res);
    });
    const labPort = await listen(labServer);
    const labBase = `http://127.0.0.1:${labPort}`;

    const env = await startPortal({
      labUrlTemplate: `${labBase}/lab/{lab}`,
    });
    try {
      // 1. Lab cookie uses SameSite=Lax on local HTTP, and SameSite=None; Secure; Partitioned on HTTPS
      const enterTok = sign(derived[labId]!, { uid: 'u_stu1', lab: labId }, 300);
      const httpEnter = await fetch(`${labBase}/lab/${labId}/enter?token=${enterTok}`, {
        redirect: 'manual',
      });
      const httpCookie = httpEnter.headers.get('set-cookie') ?? '';
      assert.ok(httpCookie.includes('SameSite=Lax'));
      assert.ok(!httpCookie.includes('Partitioned'));

      const httpsEnter = await fetch(`${labBase}/lab/${labId}/enter?token=${enterTok}`, {
        headers: { 'x-forwarded-proto': 'https' },
        redirect: 'manual',
      });
      const httpsCookie = httpsEnter.headers.get('set-cookie') ?? '';
      assert.ok(httpsCookie.includes('SameSite=None; Secure; Partitioned'));

      // 2. Portal Repeater proxy never forwards psess or __Host-* cookies
      const login = await env.req('/api/login', { headers: CSRF, body: { code: 'stu_code' } });
      assert.equal(login.status, 200);

      const proxyRes = await env.req(`/api/labs/${labId}/proxy`, {
        headers: CSRF,
        cookie: login.cookie,
        body: {
          method: 'GET',
          path: '/',
          headers: {
            Cookie:
              'psess=MUST_NOT_LEAK; __Host-token=MUST_NOT_LEAK_2; __Secure-psess=NOPE; custom_lab=keep_me',
          },
        },
      });
      assert.equal(proxyRes.status, 200);
      assert.ok(!observedUpstreamCookie.includes('MUST_NOT_LEAK'));
      assert.ok(!observedUpstreamCookie.includes('__Host-token'));
      assert.ok(!observedUpstreamCookie.includes('__Secure-psess'));
      assert.ok(observedUpstreamCookie.includes('custom_lab=keep_me'));
      assert.ok(!proxyRes.json.rawRequest.includes('MUST_NOT_LEAK'));
      assert.ok(!proxyRes.json.rawRequest.includes('__Host-token'));
    } finally {
      await env.close();
      await labHandler.close();
      await closeServer(labServer);
    }
  });
});

describe('P0-3: Invariant #2 — Zero MASTER_SECRET in Serverless labHub', () => {
  it('throws SECURITY VIOLATION (FLG-021) whenever process.env.MASTER_SECRET is set', () => {
    const prev = process.env.MASTER_SECRET;
    process.env.MASTER_SECRET = 'leaked-master-secret-in-lab-hub-0123456789';
    try {
      assert.throws(
        () =>
          createServerlessLabHandler({
            secrets: { 'ch01-orders-idor': labSecret(MASTER, 'ch01-orders-idor') },
            labIds: ['ch01-orders-idor'],
          }),
        /SECURITY VIOLATION \(FLG-021\)/,
      );
    } finally {
      if (prev === undefined) delete process.env.MASTER_SECRET;
      else process.env.MASTER_SECRET = prev;
    }
  });
});

describe('P0-5A: Fail-Closed Point-Lookup Session Verification', () => {
  it('rejects deleted/pruned, revoked, expired, or uid-mismatched sessions immediately with 401 session_revoked', async () => {
    const env = await startPortal();
    try {
      const login = await env.req('/api/login', { headers: CSRF, body: { code: 'stu_code' } });
      assert.equal(login.status, 200);

      // Valid session succeeds
      const okRes = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(okRes.status, 200);

      const sessions = await env.store.listSessions('u_stu1');
      assert.equal(sessions.length, 1);
      const sid = sessions[0]!.id;

      // Point lookup works directly
      const fetched = await env.store.getSession(sid);
      assert.equal(fetched?.id, sid);
      assert.equal(fetched?.uid, 'u_stu1');

      // 1. Expired session in store -> 401 session_revoked
      env.store.d.sessions![sid]!.expiresAt = Date.now() - 1_000;
      const expiredRes = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(expiredRes.status, 401);
      assert.equal(expiredRes.json.code, 'session_revoked');

      // Restore expiry, then test uid mismatch -> 401 session_revoked
      env.store.d.sessions![sid]!.expiresAt = Date.now() + 60_000;
      env.store.d.sessions![sid]!.uid = 'u_someone_else';
      const mismatchRes = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(mismatchRes.status, 401);
      assert.equal(mismatchRes.json.code, 'session_revoked');

      // Restore uid, then revoke -> 401 session_revoked
      env.store.d.sessions![sid]!.uid = 'u_stu1';
      await env.store.revokeSession('u_stu1', sid);
      const revokedRes = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(revokedRes.status, 401);
      assert.equal(revokedRes.json.code, 'session_revoked');

      // 2. Delete/prune session record completely -> MUST fail closed (401 session_revoked, never fall back to cookie-only!)
      delete env.store.d.sessions![sid];
      assert.equal(await env.store.getSession(sid), null);
      const deletedRes = await env.req('/api/me', { cookie: login.cookie });
      assert.equal(deletedRes.status, 401);
      assert.equal(deletedRes.json.code, 'session_revoked');

      // 3. Validly signed cookie with unknown sid -> MUST fail closed (401 session_revoked)
      const ghostCookie = `psess=${sign(MASTER, { uid: 'u_stu1', sid: 'sess_never_stored' }, 3600)}`;
      const ghostRes = await env.req('/api/me', { cookie: ghostCookie });
      assert.equal(ghostRes.status, 401);
      assert.equal(ghostRes.json.code, 'session_revoked');
    } finally {
      await env.close();
    }
  });
});
