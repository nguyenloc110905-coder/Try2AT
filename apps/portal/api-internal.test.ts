import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { LabSpec } from '@try2at/lab-contract';
import { flagFor, labSecret } from '../../core/crypto.ts';
import {
  INTERNAL_KEY_HEADER,
  buildSafeLabContainerEnv,
  isPrivateOrLoopbackIp,
  verifyInternalManifest,
} from '../../core/internal-contract.ts';
import { loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { API_ERROR_CODES, type StructuredRequestLog } from './http.ts';

const MASTER = 'test-master-secret-test-master-secret-99';
const INTERNAL_KEY = 'internal-service-key-current-32-chars!!';
const PREV_INTERNAL_KEY = 'internal-service-key-previous-32-chars!';
const LAB = 'ch01-orders-idor';

const baseEnv = {
  MASTER_SECRET: MASTER,
  INTERNAL_API_KEY: INTERNAL_KEY,
  PREVIOUS_INTERNAL_API_KEYS: PREV_INTERNAL_KEY,
  ALLOW_UNVERIFIED: '1',
  LAB_PROGRESSION: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An,b:u_b:Bình,t:u_t:Thầy:staff',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;
let store: MemoryStore;
const capturedLogs: StructuredRequestLog[] = [];

const login = async (code: string, urlBase = base) => {
  const c = new Client(urlBase);
  const r = await c.post('/api/login', { code });
  assert.equal(r.status, 200);
  return c;
};

before(() => {
  store = new MemoryStore();
  srv = createApp(loadConfig(baseEnv), store, undefined, {
    logSink: (entry) => capturedLogs.push(entry),
  }).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('API standards: healthz, X-Request-Id, security headers, logging, body limits', () => {
  it('API-017: GET /api/healthz works unauthenticated and returns version & checks', async () => {
    const r = await fetch(`${base}/api/healthz`);
    assert.equal(r.status, 200);
    const body = (await r.json()) as {
      ok: boolean;
      status: string;
      version: string;
      checks: { store: string; labsLoaded: number };
    };
    assert.equal(body.ok, true);
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.version, 'string');
    assert.equal(body.checks.store, 'ok');
    assert.ok(body.checks.labsLoaded >= 1);
  });

  it('API-014 / API-015 / API-016: echoes X-Request-Id, sets security headers, logs structured JSON without flags', async () => {
    capturedLogs.length = 0;
    const customRid = 'trace-batch10-001';
    const r = await fetch(`${base}/api/healthz`, {
      headers: { 'x-request-id': customRid },
    });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-request-id'), customRid);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

    const log = capturedLogs.find((l) => l.requestId === customRid);
    assert.ok(log, 'structured log must carry the exact X-Request-Id');
    assert.equal(log!.method, 'GET');
    assert.equal(log!.path, '/api/healthz');
    assert.equal(log!.status, 200);

    // Ensure flag in URL path is redacted in logs
    const sampleFlag = flagFor(labSecret(MASTER, LAB), 'u_a');
    const r2 = await fetch(`${base}/api/labs/${sampleFlag}`, {
      headers: { 'x-request-id': 'trace-redact-flag' },
    });
    assert.equal(r2.status, 401);
    const log2 = capturedLogs.find((l) => l.requestId === 'trace-redact-flag');
    assert.ok(log2);
    assert.equal(JSON.stringify(log2).includes(sampleFlag), false);
    assert.ok(JSON.stringify(log2).includes('FLAG{[REDACTED]}'));
  });

  it('API-007: exports canonical error code catalog', () => {
    assert.equal(API_ERROR_CODES.payload_too_large.status, 413);
    assert.equal(API_ERROR_CODES.rate_limited.status, 429);
    assert.equal(API_ERROR_CODES.lab_locked.status, 403);
    assert.equal(API_ERROR_CODES.missing_internal_key.status, 401);
  });

  it('API-011: enforces 32 KB default JSON body limit (413) and 16 KB limit on notes (413)', async () => {
    const a = await login('a');
    // >32 KB body on a standard JSON endpoint -> 413 payload_too_large
    const bigPayload = JSON.stringify({ flag: 'x'.repeat(35 * 1024) });
    const rBig = await fetch(`${base}/api/labs/${LAB}/submit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'fetch',
        cookie: `psess=${a.jar.get('psess')}`,
      },
      body: bigPayload,
    });
    assert.equal(rBig.status, 413);
    const bigJson = (await rBig.json()) as { code: string };
    assert.equal(bigJson.code, 'payload_too_large');
    assert.ok(rBig.headers.get('x-request-id'));

    // 20 KB body on POST /api/labs/:id/notes (under 32 KB, over 16 KB) -> 413 payload_too_large
    const bigNote = JSON.stringify({ text: 'a\n'.repeat(10 * 1024) });
    const rNote = await fetch(`${base}/api/labs/${LAB}/notes`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'fetch',
        cookie: `psess=${a.jar.get('psess')}`,
      },
      body: bigNote,
    });
    assert.equal(rNote.status, 413);
    assert.equal(((await rNote.json()) as { code: string }).code, 'payload_too_large');

    // Valid note under 16 KB succeeds
    const rOk = await a.post(`/api/labs/${LAB}/notes`, {
      text: 'Tested endpoint 1\nInspected order ID\nFound IDOR on /orders/2',
    });
    assert.equal(rOk.status, 200);
    assert.equal(rOk.json().valid, true);
  });
});

describe('API rate-limit headers & persistence', () => {
  it('API-012 / API-037: attaches X-RateLimit-* headers and 429 Retry-After when exceeded', async () => {
    store.d.rate = {};
    const a = await login('a');
    for (let i = 0; i < 10; i++) {
      const r = await a.post(`/api/labs/${LAB}/submit`, { flag: `wrong-${i}` });
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('x-ratelimit-limit'), '10');
      assert.equal(r.headers.get('x-ratelimit-remaining'), String(9 - i));
      assert.ok(Number(r.headers.get('x-ratelimit-reset')) > 0);
    }
    const blocked = await a.post(`/api/labs/${LAB}/submit`, { flag: 'wrong-11' });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json().code, 'rate_limited');
    assert.equal(blocked.headers.get('x-ratelimit-limit'), '10');
    assert.equal(blocked.headers.get('x-ratelimit-remaining'), '0');
    const retryAfter = Number(blocked.headers.get('retry-after'));
    assert.ok(Number.isFinite(retryAfter) && retryAfter >= 1);
  });

  it('API-013: rate-limit state persists across MemoryStore restarts when file-backed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'try2at-rate-'));
    const file = join(dir, 'portal.json');
    try {
      const s1 = new MemoryStore(file);
      assert.equal((await s1.rateHitInfo('persist_key', 2, 60_000)).allowed, true);
      assert.equal((await s1.rateHitInfo('persist_key', 2, 60_000)).allowed, true);
      // Simulate restart by loading a new MemoryStore from the same file
      const s2 = new MemoryStore(file);
      const afterRestart = await s2.rateHitInfo('persist_key', 2, 60_000);
      assert.equal(afterRestart.allowed, false);
      assert.equal(afterRestart.remaining, 0);
      assert.ok(afterRestart.retryAfterSeconds >= 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('API cursor pagination, hints/writeup, summary & idempotency', () => {
  it('supports opaque base64 cursor pagination across labs, admin/users, audit-logs, submissions, events', async () => {
    store.d.rate = {};
    const t = await login('t');
    const a = await login('a');
    await login('b');

    // Trigger audit logs & submissions
    await a.post(`/api/labs/${LAB}/open`, {});
    await a.post(`/api/labs/${LAB}/submit`, { flag: 'bad-flag-1' });
    await a.post(`/api/labs/${LAB}/submit`, { flag: 'bad-flag-2' });
    await a.post(`/api/labs/${LAB}/hints/0`, {});
    await a.post(`/api/labs/${LAB}/hints/1`, {});

    // Paginate GET /api/labs with limit=2
    const seenLabIds: string[] = [];
    let cursor: string | null = null;
    let firstPage = true;
    while (firstPage || cursor) {
      const qs = firstPage
        ? '?paginated=1&limit=2'
        : `?limit=2&cursor=${encodeURIComponent(cursor!)}`;
      firstPage = false;
      const r = await a.get(`/api/labs${qs}`);
      assert.equal(r.status, 200);
      const body = r.json() as {
        items: { id: string }[];
        nextCursor: string | null;
        limit: number;
        total: number;
      };
      assert.equal(body.limit, 2);
      assert.ok(body.items.length <= 2);
      for (const item of body.items) seenLabIds.push(item.id);
      cursor = body.nextCursor;
      if (cursor) assert.equal(r.headers.get('x-next-cursor'), cursor);
    }
    const allLabs = (await a.get('/api/labs')).json() as { id: string }[];
    assert.deepEqual(
      seenLabIds,
      allLabs.map((l) => l.id),
    );

    // Invalid cursor -> 400 invalid_cursor
    const badCursor = await a.get('/api/labs?cursor=not-valid-cursor!!!');
    assert.equal(badCursor.status, 400);
    assert.equal(badCursor.json().code, 'invalid_cursor');

    // Admin users search + cursor pagination
    const searchAn = await t.get('/api/admin/users?q=An&paginated=1&limit=10');
    assert.equal(searchAn.status, 200);
    assert.equal(searchAn.json().items.length, 1);
    assert.equal(searchAn.json().items[0].id, 'u_a');

    // Admin audit-logs default cursor envelope
    const auditPage = await t.get('/api/admin/audit-logs?limit=1');
    assert.equal(auditPage.status, 200);
    assert.equal(auditPage.json().items.length, 1);
    assert.ok(auditPage.json().total >= 2);
    assert.ok(auditPage.json().nextCursor);

    // Staff submissions & events cursor pagination
    const subPage = await t.get('/api/staff/submissions?paginated=1&limit=1');
    assert.equal(subPage.status, 200);
    assert.equal(subPage.json().items.length, 1);
    assert.ok(subPage.json().nextCursor);

    const evPage = await t.get('/api/staff/events?paginated=1&limit=2');
    assert.equal(evPage.status, 200);
    assert.equal(evPage.json().items.length, 2);
  });

  it('API-027 / API-043 / API-046..053 / API-058: idempotent open/solve/reset, hint unlock, writeup gate, summary, admin detail', async () => {
    store.d.rate = {};
    const b = await login('b');
    const t = await login('t');

    // Idempotent open preserves firstOpenAt
    const open1 = (await b.post(`/api/labs/${LAB}/open`, {})).json();
    assert.equal(open1.alreadyOpened, false);
    const open2 = (await b.post(`/api/labs/${LAB}/open`, {})).json();
    assert.equal(open2.alreadyOpened, true);
    assert.equal(open2.firstOpenAt, open1.firstOpenAt);

    // Locked hint level returns 403 without leaking content
    const lockedHint = await b.post(`/api/labs/${LAB}/hints/3`, {});
    assert.equal(lockedHint.status, 403);
    assert.equal(lockedHint.json().code, 'hint_locked');
    assert.equal(lockedHint.json().text, undefined);

    // Writeup returns 403 before solving
    const lockedWriteup = await b.get(`/api/labs/${LAB}/writeup`);
    assert.equal(lockedWriteup.status, 403);
    assert.equal(lockedWriteup.json().code, 'writeup_locked');
    assert.equal(lockedWriteup.json().writeup, undefined);

    // Summary shows 1 inProgress before solve
    const sumBefore = (await b.get('/api/me/summary')).json();
    assert.equal(sumBefore.uid, 'u_b');
    assert.ok(sumBefore.totals.inProgress >= 1);

    // Solve idempotently
    const validFlag = flagFor(labSecret(MASTER, LAB), 'u_b');
    const s1 = (await b.post(`/api/labs/${LAB}/submit`, { flag: `  ${validFlag}\n` })).json();
    assert.deepEqual(s1, { correct: true, solved: true });
    const solvedAt1 = (await store.getProgress('u_b', LAB)).solvedAt;
    assert.ok(solvedAt1);

    const s2 = (await b.post(`/api/labs/${LAB}/submit`, { flag: validFlag })).json();
    assert.deepEqual(s2, { correct: true, solved: true });
    const solvedAt2 = (await store.getProgress('u_b', LAB)).solvedAt;
    assert.equal(solvedAt2, solvedAt1, 'repeated solve must not mutate solvedAt');

    // Writeup unlocks after solve
    const unlockedWriteup = await b.get(`/api/labs/${LAB}/writeup`);
    assert.equal(unlockedWriteup.status, 200);
    assert.ok(
      typeof unlockedWriteup.json().writeup === 'string' &&
        unlockedWriteup.json().writeup.length > 10,
    );

    // Admin detail includes notes and hintLevels
    await b.post(`/api/labs/${LAB}/notes`, { text: 'Line 1\nLine 2\nLine 3' });
    const adminDetail = (await t.get('/api/admin/users/u_b')).json();
    assert.ok(Array.isArray(adminDetail.notes[LAB]));
    assert.equal(adminDetail.hintLevels[LAB], 4);
  });

  it('API-024 / API-025 / API-026: unpublished lab returns 404, locked chapter lab returns 403 with requirement, capstone hides tags', async () => {
    const baseSpec = loadLab(LAB);
    const cap1: LabSpec = {
      ...baseSpec,
      id: 'ch01-capstone-demo',
      chapter: 1,
      mode: 'capstone',
      tags: ['secret-vuln-tag'],
    };
    const ch2Lab: LabSpec = {
      ...baseSpec,
      id: 'ch02-locked-demo',
      chapter: 2,
      mode: 'guided',
      tags: ['auth'],
    };
    const lockStore = new MemoryStore();
    const lockSrv = createApp(loadConfig(baseEnv), lockStore, undefined, {
      catalogOverride: () => [cap1, ch2Lab],
    }).listen(0);
    const lockBase = `http://127.0.0.1:${(lockSrv.address() as { port: number }).port}`;
    try {
      const a = await login('a', lockBase);
      // Capstone hides tags on server
      const capDetail = (await a.get('/api/labs/ch01-capstone-demo')).json();
      assert.deepEqual(capDetail.tags, []);

      // Unpublished / nonexistent lab -> identical 404 not_found
      const rMissing = await a.get('/api/labs/does-not-exist');
      const rUnpub = await a.get(`/api/labs/${LAB}`);
      assert.equal(rMissing.status, 404);
      assert.equal(rUnpub.status, 404);
      assert.equal(rMissing.json().code, rUnpub.json().code);

      // Published chapter 2 lab gated by unsolved chapter 1 capstone -> 403 lab_locked
      const rLocked = await a.get('/api/labs/ch02-locked-demo');
      assert.equal(rLocked.status, 403);
      assert.equal(rLocked.json().code, 'lab_locked');
      assert.ok(Array.isArray(rLocked.json().requiredCapstones));
      assert.equal(rLocked.json().requiredCapstones[0].id, 'ch01-capstone-demo');

      // Solve chapter 1 capstone -> chapter 2 lab unlocks!
      const capFlag = flagFor(labSecret(MASTER, 'ch01-capstone-demo'), 'u_a');
      assert.equal(
        (await a.post('/api/labs/ch01-capstone-demo/submit', { flag: capFlag })).json().correct,
        true,
      );
      const rUnlocked = await a.get('/api/labs/ch02-locked-demo');
      assert.equal(rUnlocked.status, 200);
      assert.equal(rUnlocked.json().id, 'ch02-locked-demo');
    } finally {
      lockSrv.close();
    }
  });
});

describe('INT internal service contracts (/api/internal/*)', () => {
  it('INT-004 / INT-005 / INT-023: rejects missing key (401), wrong key (403), user sessions, and accepts rotated keys', async () => {
    store.d.rate = {};
    const staff = await login('t');

    const endpoints: { method: 'GET' | 'POST'; path: string; body?: unknown }[] = [
      { method: 'POST', path: '/api/internal/activity-ping', body: { uid: 'u_a', labId: LAB } },
      {
        method: 'POST',
        path: '/api/internal/capstone-step',
        body: { uid: 'u_a', labId: LAB, stepIndex: 0, totalSteps: 3 },
      },
      {
        method: 'POST',
        path: '/api/internal/instance-state',
        body: { instanceId: 'inst-1', uid: 'u_a', labId: LAB, state: 'running' },
      },
      { method: 'GET', path: `/api/internal/lab-manifest/${LAB}` },
      {
        method: 'POST',
        path: `/api/labs/${LAB}/steps`,
        body: { uid: 'u_a', stepIndex: 0, totalSteps: 3 },
      },
    ];

    for (const ep of endpoints) {
      // Missing X-Internal-Key -> 401
      const noKey = await fetch(`${base}${ep.path}`, {
        method: ep.method,
        headers: { 'content-type': 'application/json' },
        ...(ep.body ? { body: JSON.stringify(ep.body) } : {}),
      });
      assert.equal(noKey.status, 401, `${ep.method} ${ep.path} without key must return 401`);
      assert.equal(((await noKey.json()) as { code: string }).code, 'missing_internal_key');

      // Staff session cookie alone must STILL be rejected with 401
      const withStaffCookie = await fetch(`${base}${ep.path}`, {
        method: ep.method,
        headers: {
          'content-type': 'application/json',
          'x-requested-with': 'fetch',
          cookie: `psess=${staff.jar.get('psess')}`,
        },
        ...(ep.body ? { body: JSON.stringify(ep.body) } : {}),
      });
      assert.equal(withStaffCookie.status, 401, `${ep.path} must reject user sessions`);

      // Wrong X-Internal-Key -> 403
      const wrongKey = await fetch(`${base}${ep.path}`, {
        method: ep.method,
        headers: {
          'content-type': 'application/json',
          [INTERNAL_KEY_HEADER]: 'totally-wrong-key-value-123456',
        },
        ...(ep.body ? { body: JSON.stringify(ep.body) } : {}),
      });
      assert.equal(wrongKey.status, 403, `${ep.method} ${ep.path} with wrong key must return 403`);
      assert.equal(((await wrongKey.json()) as { code: string }).code, 'invalid_internal_key');
    }

    // Dual-key zero-downtime rotation: previous internal key works
    const prevKeyRes = await fetch(`${base}/api/internal/lab-manifest/${LAB}`, {
      headers: { [INTERNAL_KEY_HEADER]: PREV_INTERNAL_KEY },
    });
    assert.equal(prevKeyRes.status, 200);
  });

  it('INT-010 / INT-012 / INT-014: activity-ping enforces 30s throttle, rejects dirty input, never sets solvedAt', async () => {
    store.d.rate = {};
    await login('a');
    await store.putProgress('u_a', LAB, { activeMinutes: 0, wrongSubmits: 0 });

    // Dirty/injected fields rejected by strict schema (INT-012)
    const dirty = await fetch(`${base}/api/internal/activity-ping`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({ uid: 'u_a', labId: LAB, solvedAt: Date.now(), activeMinutes: 9999 }),
    });
    assert.equal(dirty.status, 400);

    // First ping accepted & safely increments activeMinutes
    const p1 = await fetch(`${base}/api/internal/activity-ping`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({ uid: 'u_a', labId: LAB }),
    });
    assert.equal(p1.status, 200);
    const j1 = (await p1.json()) as {
      ok: boolean;
      accepted: boolean;
      throttled: boolean;
      activeMinutes: number;
    };
    assert.equal(j1.ok, true);
    assert.equal(j1.accepted, true);
    assert.equal(j1.throttled, false);
    assert.ok(j1.activeMinutes >= 0.5 && j1.activeMinutes <= 5);
    assert.equal((await store.getProgress('u_a', LAB)).solvedAt, undefined);

    // Immediate second ping within 30s is throttled and does not increment activeMinutes
    const p2 = await fetch(`${base}/api/internal/activity-ping`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({ uid: 'u_a', labId: LAB }),
    });
    assert.equal(p2.status, 200);
    const j2 = (await p2.json()) as {
      accepted: boolean;
      throttled: boolean;
      activeMinutes: number;
    };
    assert.equal(j2.accepted, false);
    assert.equal(j2.throttled, true);
    assert.equal(j2.activeMinutes, j1.activeMinutes);
  });

  it('INT-011 / API-054 / API-055: capstone-step is idempotent and GET /api/labs/:id/steps returns only counts', async () => {
    store.d.rate = {};
    const a = await login('a');

    const first = await fetch(`${base}/api/internal/capstone-step`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({ uid: 'u_a', labId: LAB, stepIndex: 0, totalSteps: 3 }),
    });
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), {
      ok: true,
      uid: 'u_a',
      labId: LAB,
      completedCount: 1,
      totalSteps: 3,
      recorded: true,
      duplicate: false,
    });

    // Repeating same stepIndex is idempotent
    const dup = await fetch(`${base}/api/internal/capstone-step`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({ uid: 'u_a', labId: LAB, stepIndex: 0, totalSteps: 3 }),
    });
    assert.equal(dup.status, 200);
    assert.deepEqual(await dup.json(), {
      ok: true,
      uid: 'u_a',
      labId: LAB,
      completedCount: 1,
      totalSteps: 3,
      recorded: false,
      duplicate: true,
    });

    // Reporting step 1 via POST /api/labs/:id/steps also increments cleanly
    const step2 = await fetch(`${base}/api/labs/${LAB}/steps`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({ uid: 'u_a', stepIndex: 1, totalSteps: 3 }),
    });
    assert.equal(step2.status, 200);
    assert.equal(((await step2.json()) as { completedCount: number }).completedCount, 2);

    // Learner GET /api/labs/:id/steps returns ONLY numeric counts, never step names/hints
    const learnerSteps = (await a.get(`/api/labs/${LAB}/steps`)).json();
    assert.deepEqual(learnerSteps, { labId: LAB, completedCount: 2, totalSteps: 3 });
  });

  it('INT-019 / API-030 / API-032: instance-state updates live status & redacts flags in audit logs', async () => {
    store.d.rate = {};
    const a = await login('a');
    const expiresAt = Date.now() + 15 * 60_000;

    const r1 = await fetch(`${base}/api/internal/instance-state`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({
        instanceId: 'sandbox-u_a-01',
        uid: 'u_a',
        labId: LAB,
        state: 'running',
        url: 'https://sandbox-01.try2at.internal/enter',
        expiresAt,
      }),
    });
    assert.equal(r1.status, 200);

    const statusRes = (await a.get(`/api/labs/${LAB}/instance`)).json();
    assert.equal(statusRes.status, 'running');
    assert.equal(statusRes.instanceId, 'sandbox-u_a-01');
    assert.equal(statusRes.url, 'https://sandbox-01.try2at.internal/enter');
    assert.ok(statusRes.remainingSeconds > 0);

    // Error state with leaked flag gets scrubbed before audit logging
    const leakedFlag = flagFor(labSecret(MASTER, LAB), 'u_b');
    const leaked = `Crash near ${leakedFlag}`;
    const rErr = await fetch(`${base}/api/internal/instance-state`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      },
      body: JSON.stringify({
        instanceId: 'sandbox-u_a-01',
        uid: 'u_a',
        labId: LAB,
        state: 'error',
        errorMessage: leaked,
      }),
    });
    assert.equal(rErr.status, 200);
    const auditLogs = await store.listAuditLogs(20);
    const errLog = auditLogs.find(
      (x) => x.action === 'internal_instance_state' && x.metadata?.state === 'error',
    );
    assert.ok(errLog);
    assert.equal(JSON.stringify(errLog).includes(leakedFlag), false);
    assert.ok(JSON.stringify(errLog).includes('FLAG{[REDACTED]}'));
  });

  it('INT-008 / INT-009 / INT-020 / INT-024 / INT-025: signed non-secret lab-manifest, container env allowlist & private IP guard', async () => {
    const res = await fetch(`${base}/api/internal/lab-manifest/${LAB}`, {
      headers: { [INTERNAL_KEY_HEADER]: INTERNAL_KEY },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { manifest: any; signature: string; algorithm: string };
    assert.equal(body.algorithm, 'hmac-sha256');
    assert.equal(body.manifest.labId, LAB);
    assert.equal(verifyInternalManifest(INTERNAL_KEY, body.manifest, body.signature), true);
    assert.equal(verifyInternalManifest('wrong-key', body.manifest, body.signature), false);
    // Must NEVER leak MASTER_SECRET, labSecret, or flags
    const raw = JSON.stringify(body);
    assert.equal(raw.includes(MASTER), false);
    assert.equal(raw.includes(labSecret(MASTER, LAB)), false);
    assert.equal(raw.includes('FLAG{'), false);

    // Container env allowlist rejects forbidden secrets and strips unknown variables
    const safe = buildSafeLabContainerEnv({
      NODE_ENV: 'production',
      PORT: '4100',
      LAB_ID: LAB,
      LAB_SECRET: 'per-lab-secret',
      UNKNOWN_VAR: 'dropped',
    });
    assert.deepEqual(safe, {
      NODE_ENV: 'production',
      PORT: '4100',
      LAB_ID: LAB,
      LAB_SECRET: 'per-lab-secret',
    });
    assert.throws(
      () => buildSafeLabContainerEnv({ LAB_ID: LAB, MASTER_SECRET: MASTER }),
      /MASTER_SECRET/,
    );
    assert.throws(
      () => buildSafeLabContainerEnv({ LAB_ID: LAB, FIREBASE_SERVICE_ACCOUNT_JSON: '{}' }),
      /FIREBASE_SERVICE_ACCOUNT_JSON/,
    );

    // Private/loopback IP helper
    assert.equal(isPrivateOrLoopbackIp('127.0.0.1'), true);
    assert.equal(isPrivateOrLoopbackIp('::1'), true);
    assert.equal(isPrivateOrLoopbackIp('10.42.0.5'), true);
    assert.equal(isPrivateOrLoopbackIp('172.18.0.2'), true);
    assert.equal(isPrivateOrLoopbackIp('192.168.1.50'), true);
    assert.equal(isPrivateOrLoopbackIp('203.0.113.10'), false);
    assert.equal(isPrivateOrLoopbackIp('8.8.8.8'), false);
  });
});
