import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import { flagFor } from '../../core/crypto.ts';
import { INTERNAL_KEY_HEADER } from '../../core/internal-contract.ts';
import {
  BOT_ENGINE,
  BotPolicyViolationError,
  BotQueueFullError,
  BotRateLimitError,
  BotService,
  MockBotRunner,
  createBotApp,
  createPlaywrightLaunchPolicy,
  mintScopedBotCookie,
  parseLabBotScenario,
  renderBotSubmitWidget,
  scrubBotLogText,
  validateBotRedirect,
  validateBotTargetUrl,
  verifyScopedBotCookie,
  type BotAlert,
  type BotGuardrailConfig,
} from './index.ts';

const LAB_ORIGIN = 'https://lab-xss-01.try2at.internal';
const OTHER_LAB_ORIGIN = 'https://lab-csrf-02.try2at.internal';
const PORTAL_ORIGIN = 'https://portal.try2at.internal';

const DEFAULT_GUARDRAILS: BotGuardrailConfig = {
  allowedOrigins: [LAB_ORIGIN],
  portalOrigins: [PORTAL_ORIGIN],
  allowedLocalTestHosts: [],
  denyPublicInternet: true,
  maxRedirects: 3,
};

describe('BOT-001..BOT-035: Sandboxed Admin Visit Bot', () => {
  it('BOT-001/011/012: selects playwright engine with hardened non-download launch policy', () => {
    assert.equal(BOT_ENGINE, 'playwright');
    const policy = createPlaywrightLaunchPolicy();
    assert.equal(policy.engine, 'playwright');
    assert.equal(policy.headless, true);
    assert.equal(policy.contextOptions.acceptDownloads, false);
    assert.equal(policy.contextOptions.serviceWorkers, 'block');
    assert.deepEqual(policy.contextOptions.permissions, []);
  });

  it('BOT-007/009/012/031/033: blocks disallowed origins, portal origin, public internet, private IPs, metadata, and dangerous schemes', () => {
    // Allowed registered lab origin passes
    const ok = validateBotTargetUrl(`${LAB_ORIGIN}/posts/42`, DEFAULT_GUARDRAILS);
    assert.equal(ok.allowed, true);

    // BOT-031 / BOT-033: Public internet & non-allowlisted lab blocked
    assert.equal(validateBotTargetUrl('https://example.com/', DEFAULT_GUARDRAILS).allowed, false);
    assert.equal(validateBotTargetUrl(`${OTHER_LAB_ORIGIN}/`, DEFAULT_GUARDRAILS).allowed, false);
    assert.equal(
      validateBotTargetUrl(`${PORTAL_ORIGIN}/admin`, DEFAULT_GUARDRAILS).code,
      'PORTAL_ORIGIN_BLOCKED',
    );

    // Cloud metadata endpoints blocked
    for (const meta of [
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://100.100.100.200/latest/meta-data/',
      'http://169.254.170.2/v2/credentials',
    ]) {
      const res = validateBotTargetUrl(meta, DEFAULT_GUARDRAILS);
      assert.equal(res.allowed, false, `Expected metadata URL blocked: ${meta}`);
      assert.equal(res.code, 'METADATA_BLOCKED');
    }

    // RFC1918 private IPs & loopback & integer/hex obfuscation blocked
    for (const priv of [
      'http://127.0.0.1:8080/',
      'http://localhost:3000/',
      'http://10.0.0.1/internal',
      'http://172.16.0.5/admin',
      'http://192.168.1.1/router',
      'http://[::1]:4100/',
      'http://2130706433/',
      'http://0x7f000001/',
    ]) {
      const res = validateBotTargetUrl(priv, DEFAULT_GUARDRAILS);
      assert.equal(res.allowed, false, `Expected private/loopback URL blocked: ${priv}`);
      assert.equal(res.code, 'PRIVATE_IP_BLOCKED');
    }

    // Non-HTTP schemes blocked (BOT-012)
    for (const scheme of [
      'file:///etc/passwd',
      'gopher://127.0.0.1:6379/_INFO',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://files.internal/secret',
    ]) {
      const res = validateBotTargetUrl(scheme, DEFAULT_GUARDRAILS);
      assert.equal(res.allowed, false, `Expected scheme blocked: ${scheme}`);
      assert.equal(res.code, 'DISALLOWED_SCHEME');
    }

    // Explicitly configured local test host allowed ONLY when configured
    const localCfg: BotGuardrailConfig = {
      allowedOrigins: ['http://127.0.0.1:4100'],
      allowedLocalTestHosts: ['127.0.0.1:4100'],
    };
    assert.equal(validateBotTargetUrl('http://127.0.0.1:4100/shop', localCfg).allowed, true);
    assert.equal(validateBotTargetUrl('http://127.0.0.1:9999/secret', localCfg).allowed, false);
  });

  it('BOT-010/011/032: blocks redirects outside allowlist, external subresources, and file downloads', async () => {
    // Redirect validation helper
    assert.equal(
      validateBotRedirect(`${LAB_ORIGIN}/go`, 'https://attacker.example/steal', DEFAULT_GUARDRAILS)
        .allowed,
      false,
    );
    assert.equal(
      validateBotRedirect(`${LAB_ORIGIN}/go`, '/comments/7', DEFAULT_GUARDRAILS).allowed,
      true,
    );

    const runner = new MockBotRunner((url) => {
      if (url.includes('/open-redirect')) {
        return { redirectTo: 'https://evil.example/phish' };
      }
      if (url.includes('/meta-redirect')) {
        return { redirectTo: 'http://169.254.169.254/latest/meta-data/' };
      }
      if (url.includes('/safe-redirect')) {
        return { redirectTo: '/final-page' };
      }
      if (url.includes('/download')) {
        return { triggersDownload: true };
      }
      if (url.includes('/egress')) {
        return { subresourceUrls: ['https://attacker.example/beacon'] };
      }
      return {};
    });

    const svc = new BotService({
      runner,
      guardrails: DEFAULT_GUARDRAILS,
      rateLimitMax: 20,
    });

    // BOT-032: Redirect to external internet blocked
    const r1 = await svc.run({
      url: `${LAB_ORIGIN}/open-redirect`,
      labId: 'lab-1',
      tenantId: 'u1',
    });
    assert.equal(r1.ok, false);
    assert.equal(r1.status, 'blocked');

    // Redirect to cloud metadata blocked
    const r2 = await svc.run({
      url: `${LAB_ORIGIN}/meta-redirect`,
      labId: 'lab-1',
      tenantId: 'u1',
    });
    assert.equal(r2.ok, false);
    assert.equal(r2.status, 'blocked');

    // Same-origin redirect succeeds
    const r3 = await svc.run({
      url: `${LAB_ORIGIN}/safe-redirect`,
      labId: 'lab-1',
      tenantId: 'u1',
    });
    assert.equal(r3.ok, true);

    // BOT-011: Download blocked
    const r4 = await svc.run({ url: `${LAB_ORIGIN}/download`, labId: 'lab-1', tenantId: 'u1' });
    assert.equal(r4.ok, false);
    assert.equal(r4.status, 'blocked');

    // BOT-009: Subresource outbound egress to internet blocked
    const r5 = await svc.run({ url: `${LAB_ORIGIN}/egress`, labId: 'lab-1', tenantId: 'u1' });
    assert.equal(r5.ok, false);
    assert.equal(r5.status, 'blocked');
  });

  it('BOT-015/016/017/034: admin cookies are strictly scoped to (labId, tenantId, targetOrigin) and rejected elsewhere', () => {
    const secret = 'bot-cookie-secret-0123456789abcdef';
    const cookie = mintScopedBotCookie({
      secret,
      labId: 'lab-xss-01',
      tenantId: 'tenant-alice',
      targetOrigin: LAB_ORIGIN,
    });

    assert.equal(cookie.origin, LAB_ORIGIN);
    assert.equal(cookie.httpOnly, true);

    // Valid for exact (labId, tenantId, origin)
    const valid = verifyScopedBotCookie(secret, cookie.value, {
      labId: 'lab-xss-01',
      tenantId: 'tenant-alice',
      origin: LAB_ORIGIN,
    });
    assert.equal(valid?.labId, 'lab-xss-01');
    assert.equal(valid?.tenantId, 'tenant-alice');

    // BOT-015 / BOT-034: Rejected on a different lab
    assert.equal(
      verifyScopedBotCookie(secret, cookie.value, {
        labId: 'lab-csrf-02',
        tenantId: 'tenant-alice',
        origin: LAB_ORIGIN,
      }),
      null,
    );

    // BOT-016: Rejected for a different tenant
    assert.equal(
      verifyScopedBotCookie(secret, cookie.value, {
        labId: 'lab-xss-01',
        tenantId: 'tenant-bob',
        origin: LAB_ORIGIN,
      }),
      null,
    );

    // BOT-017: Rejected on Portal origin or different lab origin
    assert.equal(
      verifyScopedBotCookie(secret, cookie.value, {
        labId: 'lab-xss-01',
        tenantId: 'tenant-alice',
        origin: PORTAL_ORIGIN,
      }),
      null,
    );
    assert.equal(
      verifyScopedBotCookie(secret, cookie.value, {
        labId: 'lab-xss-01',
        tenantId: 'tenant-alice',
        origin: OTHER_LAB_ORIGIN,
      }),
      null,
    );
  });

  it('BOT-013/014/018/019/020/030: enforces timeout, custom lab.yaml scenario, transient retry, and zero orphan profiles across 100 runs', async () => {
    const runner = new MockBotRunner((url) => {
      if (url.includes('/slow')) return { delayMs: 200 };
      if (url.includes('/flaky')) return { transientFailOnce: true };
      return {};
    });

    const svc = new BotService({
      runner,
      guardrails: DEFAULT_GUARDRAILS,
      timeoutMs: 50,
      maxConcurrency: 4,
      rateLimitMax: 200,
    });

    // Timeout enforced & profile cleaned up
    const timedOut = await svc.run({ url: `${LAB_ORIGIN}/slow`, labId: 'lab-1', tenantId: 'u1' });
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.status, 'timed_out');
    assert.equal(svc.tracker.activeCount, 0);

    // Transient browser launch error retried deterministically
    const retried = await svc.run({ url: `${LAB_ORIGIN}/flaky`, labId: 'lab-1', tenantId: 'u1' });
    assert.equal(retried.ok, true);

    // Custom lab.yaml scenario executed
    const customScenario = parseLabBotScenario({
      name: 'approve-pending-comment',
      waitAfterLoadMs: 10,
      steps: [
        { action: 'click', selector: '#approve-btn' },
        { action: 'fill', selector: '#note', value: 'Reviewed' },
      ],
    });
    const scenRes = await svc.run({
      url: `${LAB_ORIGIN}/admin/review`,
      labId: 'lab-1',
      tenantId: 'u1',
      scenario: customScenario,
    });
    assert.equal(scenRes.ok, true);
    const lastExec = runner.executedScenarios[runner.executedScenarios.length - 1];
    assert.equal(lastExec.scenarioName, 'approve-pending-comment');
    assert.ok(lastExec.actions.includes('step:click:#approve-btn'));

    // BOT-030: 100 consecutive visits leave ZERO active/orphan profiles
    for (let i = 0; i < 100; i++) {
      const r = await svc.run({
        url: `${LAB_ORIGIN}/item/${i}`,
        labId: 'lab-1',
        tenantId: 'u-load',
      });
      assert.equal(r.ok, true);
    }
    assert.equal(svc.tracker.activeCount, 0);
    assert.equal(svc.tracker.stats.totalCreated, svc.tracker.stats.totalDestroyed);

    // Orphan reaper cleans stale browser handles
    svc.tracker.register({
      profileId: 'orphan-1',
      startedAt: Date.now() - 120_000,
      cleanup: () => {},
    });
    assert.equal(svc.tracker.activeCount, 1);
    const reaped = await svc.reapOrphans(10_000);
    assert.equal(reaped, 1);
    assert.equal(svc.tracker.activeCount, 0);
  });

  it('BOT-021/022/035: load test handles concurrent requests with bounded queue, concurrency cap, and per-tenant rate limiting', async () => {
    let peakActive = 0;
    const runner = new MockBotRunner(async (_url, ctx) => {
      peakActive = Math.max(peakActive, ctx.tracker.activeCount);
      return { delayMs: 25 };
    });

    const svc = new BotService({
      runner,
      guardrails: DEFAULT_GUARDRAILS,
      maxConcurrency: 2,
      maxQueueDepth: 10,
      rateLimitMax: 25,
      timeoutMs: 2_000,
    });

    // Fire 12 concurrent requests (2 active + 10 queued) -> all succeed without exceeding concurrency cap of 2
    const batch = Array.from({ length: 12 }, (_, i) =>
      svc.run({ url: `${LAB_ORIGIN}/load/${i}`, labId: 'lab-load', tenantId: `u-${i}` }),
    );
    const settled = await Promise.all(batch);
    assert.equal(settled.filter((r) => r.ok).length, 12);
    assert.ok(peakActive <= 2, `Expected peak concurrency <= 2, got ${peakActive}`);
    assert.equal(svc.tracker.activeCount, 0);

    // Saturate queue beyond maxConcurrency + maxQueueDepth -> throws BotQueueFullError
    const tightSvc = new BotService({
      runner: new MockBotRunner(() => ({ delayMs: 60 })),
      guardrails: DEFAULT_GUARDRAILS,
      maxConcurrency: 1,
      maxQueueDepth: 2,
      rateLimitMax: 50,
    });
    const flood = Array.from({ length: 6 }, (_, i) =>
      tightSvc
        .run({ url: `${LAB_ORIGIN}/flood/${i}`, labId: 'lab-flood', tenantId: `t-${i}` })
        .catch((err: unknown) => err),
    );
    const floodResults = await Promise.all(flood);
    assert.ok(floodResults.some((r) => r instanceof BotQueueFullError));

    // Per-tenant + lab rate limiter (BOT-022)
    const rlSvc = new BotService({
      runner: new MockBotRunner(),
      guardrails: DEFAULT_GUARDRAILS,
      rateLimitMax: 2,
      rateLimitWindowMs: 60_000,
    });
    assert.equal(
      (await rlSvc.run({ url: `${LAB_ORIGIN}/a`, labId: 'lab-1', tenantId: 'alice' })).ok,
      true,
    );
    assert.equal(
      (await rlSvc.run({ url: `${LAB_ORIGIN}/b`, labId: 'lab-1', tenantId: 'alice' })).ok,
      true,
    );
    await assert.rejects(
      () => rlSvc.run({ url: `${LAB_ORIGIN}/c`, labId: 'lab-1', tenantId: 'alice' }),
      (err: unknown) => err instanceof BotRateLimitError && err.retryAfterMs > 0,
    );
    // Different tenant is unaffected
    assert.equal(
      (await rlSvc.run({ url: `${LAB_ORIGIN}/a`, labId: 'lab-1', tenantId: 'bob' })).ok,
      true,
    );
  });

  it('BOT-006/023..029: HTTP API enforces X-Internal-Key, scrubs logs/responses, tracks metrics, and raises failure alerts', async () => {
    const alerts: BotAlert[] = [];
    const internalKey = 'bot-internal-secret-key-0123456789';
    const syntheticFlag = flagFor('bot-test-scrub-secret', 'u-scrub');
    const runner = new MockBotRunner((url) => {
      if (url.includes('/fail')) {
        throw new Error(
          `Page crash Cookie: bot_admin_lab1=secret_tok ${syntheticFlag} <html><body>SecretAdminPanel</body></html>`,
        );
      }
      return { sensitiveHtml: `<html><body>${syntheticFlag}</body></html>` };
    });

    const svc = new BotService({
      runner,
      guardrails: DEFAULT_GUARDRAILS,
      rateLimitMax: 20,
      retryPolicy: { maxRetries: 0, baseDelayMs: 0, isRetryable: () => false },
      alertConfig: {
        failureRateThreshold: 0.4,
        minSampleSize: 4,
        onAlert: (a) => alerts.push(a),
      },
    });

    const app = createBotApp(svc, { internalKey });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // /healthz is open
      const hz = await fetch(`${baseUrl}/healthz`);
      assert.equal(hz.status, 200);

      // Missing/wrong X-Internal-Key rejected with 401
      const unauth = await fetch(`${baseUrl}/visit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: `${LAB_ORIGIN}/ok` }),
      });
      assert.equal(unauth.status, 401);

      // Valid visit returns minimal learner-safe payload (zero HTML, cookies, flags)
      const okRes = await fetch(`${baseUrl}/visit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [INTERNAL_KEY_HEADER]: internalKey },
        body: JSON.stringify({
          url: `${LAB_ORIGIN}/ok?token=topsecret`,
          labId: 'lab-1',
          tenantId: 'u1',
        }),
      });
      assert.equal(okRes.status, 200);
      const okBody = await okRes.text();
      assert.doesNotMatch(okBody, /FLAG\{/);
      assert.doesNotMatch(okBody, /SecretAdminPanel/);
      assert.doesNotMatch(okBody, /bot_admin_/);
      const parsedOk = JSON.parse(okBody) as { jobId: string; status: string };
      assert.equal(parsedOk.status, 'completed');

      // Job polling endpoint
      const jobRes = await fetch(`${baseUrl}/visit/${parsedOk.jobId}`, {
        headers: { [INTERNAL_KEY_HEADER]: internalKey },
      });
      assert.equal(jobRes.status, 200);

      // Disallowed URL returns 403
      const blockedRes = await fetch(`${baseUrl}/visit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [INTERNAL_KEY_HEADER]: internalKey },
        body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/' }),
      });
      assert.equal(blockedRes.status, 403);

      // Trigger failures to test log scrubbing & high-failure-rate alert (BOT-027 / BOT-029)
      for (let i = 0; i < 3; i++) {
        const failRes = await fetch(`${baseUrl}/visit`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', [INTERNAL_KEY_HEADER]: internalKey },
          body: JSON.stringify({ url: `${LAB_ORIGIN}/fail/${i}`, labId: 'lab-1', tenantId: 'u1' }),
        });
        assert.equal(failRes.status, 504);
        const failText = await failRes.text();
        assert.doesNotMatch(failText, /SecretAdminPanel/);
        assert.doesNotMatch(failText, /secret_tok/);
        assert.doesNotMatch(failText, /FLAG\{/);
      }

      // Verify logs scrubbed cookies, tokens, flags, and HTML bodies (BOT-027)
      const logsJson = (await (
        await fetch(`${baseUrl}/logs`, { headers: { [INTERNAL_KEY_HEADER]: internalKey } })
      ).json()) as { logs: { url: string; error?: string }[] };
      const allLogsStr = JSON.stringify(logsJson.logs);
      assert.doesNotMatch(allLogsStr, /secret_tok/);
      assert.doesNotMatch(allLogsStr, /topsecret/);
      assert.doesNotMatch(allLogsStr, /SecretAdminPanel/);
      assert.equal(allLogsStr.includes(syntheticFlag), false);

      // Metrics & high-failure-rate alert triggered (BOT-028 / BOT-029)
      const metricsJson = (await (
        await fetch(`${baseUrl}/metrics`, { headers: { [INTERNAL_KEY_HEADER]: internalKey } })
      ).json()) as { metrics: { totalRuns: number; failureRate: number }; alerts: BotAlert[] };
      assert.ok(metricsJson.metrics.totalRuns >= 4);
      assert.ok(metricsJson.metrics.failureRate >= 0.4);
      assert.ok(alerts.length >= 1);
      assert.equal(alerts[0].code, 'HIGH_FAILURE_RATE');

      // Direct scrubbing helper & learner UI widget check (BOT-023 / BOT-024)
      const scrubbed = scrubBotLogText(`Cookie: hr_session=abc ${syntheticFlag}`);
      assert.doesNotMatch(scrubbed ?? '', /abc/);
      assert.equal((scrubbed ?? '').includes(syntheticFlag), false);
      const widget = renderBotSubmitWidget({
        actionPath: '/report',
        lastJobId: parsedOk.jobId,
        lastStatus: 'completed',
      });
      assert.match(widget, /Report Page to Admin Reviewer/);
      assert.match(widget, /Visit completed\./);

      // Legacy constructor compatibility check
      const legacySvc = new BotService(async (url) => {
        if (url.includes('slow')) await new Promise((r) => setTimeout(r, 120));
      }, 30);
      assert.equal((await legacySvc.run('http://127.0.0.1:4100/shop')).ok, true);
      assert.equal((await legacySvc.run('http://127.0.0.1:4100/slow')).ok, false);
      await assert.rejects(() => svc.run('javascript:alert(1)'), BotPolicyViolationError);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
