import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runAllPlatformSecurityChecks } from '../../cli/security-check.ts';
import { flagFor, labSecret } from '../../core/crypto.ts';
import {
  createLogger,
  extractTraceContext,
  injectTraceHeaders,
  setGlobalLogLevel,
  type LogEntry,
} from '../../core/logger.ts';
import {
  normalizeRoutePath,
  PlatformMetrics,
  PROMETHEUS_CONTENT_TYPE,
} from '../../core/metrics.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const MASTER = 'obs-sec-test-master-secret-0123456789abcdef';
const INTERNAL_KEY = 'obs-sec-internal-scraper-key-0123456789';
const LAB = 'ch01-orders-idor';

const baseEnv = {
  MASTER_SECRET: MASTER,
  INTERNAL_API_KEY: INTERNAL_KEY,
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  WEB_ORIGIN: 'http://localhost:3001',
  INVITES: 'staff1:u_staff:GV:staff,stu1:u_stu:HV',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

describe('OBS-001..009 & SEC-053: Structured Logger & Automatic Redaction', () => {
  after(() => setGlobalLogLevel(null));

  it('emits structured JSON with ts, level, service, requestId, traceId and supports dynamic log level', () => {
    const entries: LogEntry[] = [];
    const logger = createLogger({
      service: 'portal',
      level: 'info',
      sink: (entry) => entries.push(entry),
    });

    assert.equal(logger.debug('should be suppressed'), null);
    const child = logger.child({ requestId: 'req-123', traceId: 'trace-abc' });
    child.info('request completed', { method: 'GET', status: 200 });

    assert.equal(entries.length, 1);
    assert.equal(entries[0].service, 'portal');
    assert.equal(entries[0].level, 'info');
    assert.equal(entries[0].requestId, 'req-123');
    assert.equal(entries[0].traceId, 'trace-abc');
    assert.ok(!Number.isNaN(Date.parse(entries[0].ts)));

    // OBS-007: dynamic level change without redeploy
    logger.setLevel('debug');
    assert.notEqual(logger.debug('now visible'), null);
    assert.equal(entries.length, 2);
  });

  it('propagates trace context from x-request-id, x-trace-id, and W3C traceparent headers', () => {
    const traceHex = '4bf92f3577b34da6a3ce929d0e0e4736';
    const ctx = extractTraceContext({
      'x-request-id': 'req-edge-01',
      traceparent: `00-${traceHex}-00f067aa0ba902b7-01`,
    });
    assert.equal(ctx.requestId, 'req-edge-01');
    assert.equal(ctx.traceId, traceHex);

    const propagated = injectTraceHeaders(ctx, { 'x-internal-key': 'ignored-here' });
    assert.equal(propagated['x-request-id'], 'req-edge-01');
    assert.equal(propagated['x-trace-id'], traceHex);
  });

  it('redacts flags, Bearer tokens, try2at API tokens, cookies, passwords, X-Internal-Key, MASTER_SECRET, and debug emails', () => {
    const serializedLogs: string[] = [];
    const entries: LogEntry[] = [];
    const dynamicFlag = flagFor(labSecret(MASTER, LAB), 'u_stu');
    const fakeApiToken = 'try2at_superSecretApiToken1234567890';
    const fakeBearer = 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig12345';

    const logger = createLogger({
      service: 'portal',
      level: 'debug',
      secrets: [MASTER, INTERNAL_KEY],
      sink: (entry, serialized) => {
        entries.push(entry);
        serializedLogs.push(serialized);
      },
    });

    logger.debug(
      `Debug user learner@example.com sent ${dynamicFlag} with ${fakeBearer} and ${fakeApiToken} cookie psess=signed.cookie.val master=${MASTER}`,
      {
        authorization: fakeBearer,
        cookie: 'psess=another-secret-cookie',
        'x-internal-key': INTERNAL_KEY,
        password: 'MySuperPassword!99',
        nested: {
          api_key: fakeApiToken,
          note: `flag is ${dynamicFlag} and email is alice.smith@try2at.edu`,
          secretRef: MASTER,
        },
      },
    );

    assert.equal(serializedLogs.length, 1);
    const raw = serializedLogs[0];

    // Zero sensitive values may survive in serialized output
    assert.equal(raw.includes(dynamicFlag), false, 'flag must be redacted');
    assert.equal(raw.includes('eyJhbGciOiJIUzI1NiJ9'), false, 'Bearer token must be redacted');
    assert.equal(
      raw.includes('superSecretApiToken1234567890'),
      false,
      'try2at token must be redacted',
    );
    assert.equal(raw.includes('signed.cookie.val'), false, 'psess cookie text must be redacted');
    assert.equal(raw.includes('another-secret-cookie'), false, 'cookie key must be redacted');
    assert.equal(raw.includes(INTERNAL_KEY), false, 'X-Internal-Key must be redacted');
    assert.equal(raw.includes('MySuperPassword!99'), false, 'password must be redacted');
    assert.equal(raw.includes(MASTER), false, 'MASTER_SECRET must be redacted');
    assert.equal(raw.includes('learner@example.com'), false, 'debug email must be redacted');
    assert.equal(
      raw.includes('alice.smith@try2at.edu'),
      false,
      'nested debug email must be redacted',
    );

    assert.ok(raw.includes('FLAG{[REDACTED]}'));
    assert.ok(raw.includes('[REDACTED_EMAIL]'));
    assert.equal(entries[0].authorization, '[REDACTED]');
    assert.equal(entries[0].cookie, '[REDACTED]');
    assert.equal(entries[0]['x-internal-key'], '[REDACTED]');
    assert.equal(entries[0].password, '[REDACTED]');
  });
});

describe('OBS-013..026: PlatformMetrics & Prometheus Exposition', () => {
  it('computes accurate counters, histogram buckets, p50/p95/p99 quantiles, and Prometheus text output', () => {
    const m = new PlatformMetrics();
    for (let i = 1; i <= 100; i++) {
      m.recordHttpRequest('GET', `/api/labs/ch01-orders-idor/hints`, i === 100 ? 500 : 200, i * 2);
    }
    m.recordHttpRequest('POST', '/api/labs/ch01-orders-idor/submit', 429, 12);
    m.recordLabLaunch('ch01-orders-idor');
    m.recordLabLaunchFailure('docker_timeout');
    m.setOrchestratorQueueDepth(3);
    m.recordFlagSubmit('ch01-orders-idor', 'correct');
    m.recordFlagSubmit('ch01-orders-idor', 'incorrect');

    const snap = m.snapshot();
    assert.equal(snap.requests.total, 101);
    assert.equal(snap.requests.errors, 2);
    assert.equal(snap.requests.byRoute['/api/labs/:id/hints'], 100);
    assert.equal(snap.requests.byRoute['/api/labs/:id/submit'], 1);
    assert.ok(snap.latency.p50Ms >= 90 && snap.latency.p50Ms <= 110);
    assert.ok(snap.latency.p95Ms >= 180 && snap.latency.p95Ms <= 200);
    assert.ok(snap.latency.p99Ms >= 195 && snap.latency.p99Ms <= 200);
    assert.equal(snap.labs.launchesTotal, 1);
    assert.equal(snap.labs.activeInstances, 1);
    assert.equal(snap.labs.launchFailuresByReason.docker_timeout, 1);
    assert.equal(snap.orchestrator.queueDepth, 3);
    assert.equal(snap.flagSubmissions.total, 2);
    assert.equal(snap.flagSubmissions.byOutcome.correct, 1);
    assert.equal(snap.rateLimitHits.total, 1);
    assert.equal(snap.requests.errors5xx, 1);
    assert.equal(snap.slo.labLaunchSuccessRate, 0.5);
    assert.equal(snap.slo.p95LatencyMs, snap.latency.p95Ms);
    assert.equal(snap.slo.error5xxRate, Math.round((1 / 101) * 10000) / 10000);
    assert.equal(snap.slo.healthy, false);

    assert.equal(
      normalizeRoutePath('/api/labs/ch02-sqli-auth/submit?foo=bar'),
      '/api/labs/:id/submit',
    );

    const prom = m.toPrometheusText();
    assert.match(prom, /# TYPE try2at_http_requests_total counter/);
    assert.match(
      prom,
      /try2at_http_requests_total\{method="GET",route="\/api\/labs\/:id\/hints",status="200"\} 99/,
    );
    assert.match(prom, /try2at_http_request_duration_ms_bucket\{le="\+Inf"\} 101/);
    assert.match(prom, /try2at_http_request_duration_quantile_ms\{quantile="0\.95"\}/);
    assert.match(prom, /try2at_lab_launches_total\{lab_id="ch01-orders-idor"\} 1/);
    assert.match(
      prom,
      /try2at_flag_submissions_total\{lab_id="ch01-orders-idor",outcome="correct"\} 1/,
    );
    assert.match(prom, /try2at_rate_limit_hits_total\{scope="\/api\/labs\/:id\/submit"\} 1/);
    assert.match(prom, /try2at_slo_lab_launch_success_rate 0\.5/);
    assert.match(prom, /try2at_slo_p95_latency_ms /);
    assert.match(prom, /try2at_slo_error_5xx_rate /);
    assert.match(prom, /try2at_slo_healthy 0/);
  });
});

describe('OBS & SEC Portal HTTP Integration (metrics auth, healthz diagnostics, headers, CSRF, body limits)', () => {
  let srv: Server;
  let base: string;
  let store: MemoryStore;

  before(async () => {
    store = new MemoryStore();
    srv = createApp(loadConfig(baseEnv), store).listen(0);
    base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  });

  after(() => srv.close());

  it('OBS-026: GET /api/metrics enforces staff or X-Internal-Key (anon 401, student 403, staff/key 200)', async () => {
    // Anonymous -> 401
    const anonRes = await fetch(`${base}/api/metrics`);
    assert.equal(anonRes.status, 401);

    // Wrong X-Internal-Key -> 403
    const badKeyRes = await fetch(`${base}/api/metrics`, {
      headers: { 'x-internal-key': 'wrong-key-value' },
    });
    assert.equal(badKeyRes.status, 403);

    // Student -> 403
    const stu = new Client(base);
    assert.equal((await stu.post('/api/login', { code: 'stu1' })).status, 200);
    assert.equal((await stu.get('/api/metrics')).status, 403);

    // Valid X-Internal-Key -> 200 Prometheus text
    const scraperRes = await fetch(`${base}/api/metrics`, {
      headers: { 'x-internal-key': INTERNAL_KEY },
    });
    assert.equal(scraperRes.status, 200);
    assert.equal(scraperRes.headers.get('content-type'), PROMETHEUS_CONTENT_TYPE);
    const text = await scraperRes.text();
    assert.match(text, /try2at_http_requests_total/);
    assert.match(text, /try2at_http_request_duration_ms_bucket/);

    // Staff -> 200 JSON format via ?format=json
    const staff = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);
    const jsonRes = await staff.get('/api/metrics?format=json');
    assert.equal(jsonRes.status, 200);
    const snap = jsonRes.json();
    assert.ok(snap.requests.total >= 1);
    assert.equal(typeof snap.latency.p50Ms, 'number');
    assert.equal(typeof snap.latency.p95Ms, 'number');
    assert.equal(typeof snap.latency.p99Ms, 'number');

    // Real launch + flag submit increment domain metrics
    const launchRes = await stu.post(`/api/labs/${LAB}/launch`, {});
    assert.equal(launchRes.status, 200);
    const wrongSubmit = await stu.post(`/api/labs/${LAB}/submit`, { flag: 'wrong-flag-value' });
    assert.equal(wrongSubmit.status, 200);
    const validFlag = flagFor(labSecret(MASTER, LAB), 'u_stu');
    const rightSubmit = await stu.post(`/api/labs/${LAB}/submit`, { flag: validFlag });
    assert.equal(rightSubmit.status, 200);

    const afterSnap = (await staff.get('/api/metrics?format=json')).json();
    assert.ok(afterSnap.labs.launchesTotal >= 1);
    assert.ok(afterSnap.flagSubmissions.total >= 2);
    assert.ok(afterSnap.flagSubmissions.byOutcome.correct >= 1);
    assert.ok(afterSnap.flagSubmissions.byOutcome.incorrect >= 1);
    assert.equal(typeof afterSnap.slo.labLaunchSuccessRate, 'number');
    assert.equal(typeof afterSnap.slo.p95LatencyMs, 'number');
    assert.equal(typeof afterSnap.slo.error5xxRate, 'number');
    assert.equal(afterSnap.slo.labLaunchSuccessRate, 1);
    assert.equal(afterSnap.slo.error5xxRate, 0);
  });

  it('OBS-023: GET /api/healthz exposes deep readiness diagnostics without leaking secrets', async () => {
    const res = await fetch(`${base}/api/healthz`);
    assert.equal(res.status, 200);
    const raw = await res.text();
    assert.equal(raw.includes(MASTER), false, 'healthz must never leak MASTER_SECRET');
    assert.equal(raw.includes(INTERNAL_KEY), false, 'healthz must never leak INTERNAL_API_KEY');

    const body = JSON.parse(raw) as {
      ok: boolean;
      uptimeSeconds: number;
      storeMode: string;
      labsLoaded: number;
      version: string;
      commit: string;
      firebaseHealth: {
        initialized: boolean;
        mode: string;
        hasAuth: boolean;
        hasFirestore: boolean;
      };
    };
    assert.equal(body.ok, true);
    assert.equal(typeof body.uptimeSeconds, 'number');
    assert.equal(body.storeMode, 'memory');
    assert.ok(body.labsLoaded >= 1);
    assert.equal(typeof body.version, 'string');
    assert.equal(typeof body.commit, 'string');
    assert.equal(typeof body.firebaseHealth.mode, 'string');
  });

  it('SEC-001..008: attaches strict global security headers and HSTS over TLS', async () => {
    const res = await fetch(`${base}/api/healthz`, {
      headers: { 'x-forwarded-proto': 'https' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
    assert.equal(
      res.headers.get('strict-transport-security'),
      'max-age=31536000; includeSubDomains',
    );
    assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'none'"));
    assert.ok(res.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.ok(res.headers.get('x-request-id'));
    assert.ok(res.headers.get('x-trace-id'));
  });

  it('SEC-011 / SEC-013: enforces CSRF protection and 32KB JSON body limit', async () => {
    // Missing X-Requested-With header -> 403 csrf
    const noHeader = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'stu1' }),
    });
    assert.equal(noHeader.status, 403);
    assert.equal((await noHeader.json()).code, 'csrf');

    // Cross-site Origin -> 403 csrf
    const evilOrigin = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'fetch',
        origin: 'https://evil.example',
      },
      body: JSON.stringify({ code: 'stu1' }),
    });
    assert.equal(evilOrigin.status, 403);
    assert.equal((await evilOrigin.json()).code, 'csrf');

    // >32 KB body -> 413 payload_too_large
    const oversized = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'fetch',
        origin: 'http://localhost:3001',
      },
      body: JSON.stringify({ code: 'a'.repeat(35 * 1024) }),
    });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).code, 'payload_too_large');
  });

  it('SEC-001..060: Next.js config sets production headers and cli/security-check passes with 0 issues', async () => {
    const nextConfigUrl = pathToFileURL(join(ROOT, 'apps', 'web', 'next.config.mjs')).href;
    const mod = (await import(nextConfigUrl)) as {
      default: {
        headers?: () => Promise<
          Array<{ source: string; headers: Array<{ key: string; value: string }> }>
        >;
      };
    };
    const nextConfig = mod.default;
    assert.ok(nextConfig.headers);
    const rules = await nextConfig.headers();
    const rootRule = rules.find((r) => r.source === '/:path*');
    assert.ok(rootRule);
    const hdrMap = new Map<string, string>(rootRule.headers.map((h) => [h.key, h.value]));
    assert.equal(hdrMap.get('X-Frame-Options'), 'DENY');
    assert.equal(hdrMap.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(hdrMap.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    assert.equal(hdrMap.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=()');
    assert.equal(hdrMap.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
    assert.ok(hdrMap.get('Content-Security-Policy')?.includes("frame-ancestors 'none'"));

    const issues = runAllPlatformSecurityChecks(ROOT);
    assert.deepEqual(issues, [], `Security check reported issues:\n${issues.join('\n')}`);
  });
});
