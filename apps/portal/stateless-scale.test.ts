import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import {
  createDistributedCache,
  MemoryDistributedCache,
  RedisRestDistributedCache,
  withDistributedLock,
} from '../../core/distributed-cache.ts';
import { loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { LabsService } from './labs-service.ts';

const MASTER = 'stateless-scale-test-master-secret-0123456789abcdef0123456789';
const INTERNAL_KEY = 'stateless-scale-internal-key-0123456789abcdef';
const ORIGIN = 'http://localhost:3001';
const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

async function listen(srv: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      srv.off('error', reject);
      resolve();
    });
  });
  return (srv.address() as AddressInfo).port;
}

async function closeServer(srv: Server): Promise<void> {
  await new Promise<void>((resolve) => srv.close(() => resolve()));
}

function makeTestConfig() {
  return loadConfig({
    MASTER_SECRET: MASTER,
    INTERNAL_API_KEY: INTERNAL_KEY,
    ALLOW_UNVERIFIED: '1',
    LAB_PROGRESSION: '1',
    HEALTH_FILE: '/nonexistent',
    WEB_ORIGIN: ORIGIN,
    LAB_URL_TEMPLATE: 'http://127.0.0.1:4199/lab/{lab}',
    INVITES: 'alice-c:u_alice:Alice Scale,bob-c:u_bob:Bob Scale,staff-c:u_staff:Staff Scale:staff',
  });
}

function makeTestCatalog() {
  return [
    loadLab('ch01-orders-idor'),
    loadLab('ch01-admin-access'),
    loadLab('ch01-capstone'),
    loadLab('ch02-mfa-step'),
    loadLab('ch03-filter-scope'),
    loadLab('ch04-cors-config'),
  ];
}

async function createPortalInstance(
  store: MemoryStore,
  opts?: { nowMs?: number; cache?: MemoryDistributedCache },
) {
  const cfg = makeTestConfig();
  const catalog = makeTestCatalog();
  const app = createApp(cfg, store, undefined, {
    catalogOverride: () => catalog,
    examNow: opts?.nowMs ? () => opts.nowMs! : undefined,
    missionsNow: opts?.nowMs ? () => opts.nowMs! : undefined,
    cache: opts?.cache,
  });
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
    const headers: Record<string, string> = { ...CSRF, ...(init.headers ?? {}) };
    if (init.cookie) headers.cookie = init.cookie;
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie') ?? '';
    const cookie = setCookie.split(';')[0] ?? '';
    const json = (await res.json().catch(() => null)) as any;
    return { status: res.status, json, cookie, headers: res.headers };
  };

  return {
    baseUrl,
    req,
    close: () => closeServer(server),
  };
}

describe('Phase 0B (Schema v5): 100% Stateless Persistence, Distributed Cache, O(1) Flag Index & Zero N+1', () => {
  it('survives full process restart (reopen MemoryStore JSON) for exams, missions, unified writeups+upvotes, topic progress, and all platform_state controls', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'try2at-t2-restart-'));
    const storeFile = join(dir, 'portal.json');
    const fixedNow = Date.now();

    try {
      // === INSTANCE 1 (before simulated restart) ===
      const store1 = new MemoryStore(storeFile);
      const inst1 = await createPortalInstance(store1, { nowMs: fixedNow });

      let aliceCookie = '';
      let staffCookie = '';
      let examAttemptId = '';
      let examStage0LabId = '';
      let hubWriteupId = '';
      let moderatedWriteupId = '';
      let feedbackId = '';

      try {
        const aliceLogin = await inst1.req('/api/login', { body: { code: 'alice-c' } });
        assert.equal(aliceLogin.status, 200);
        aliceCookie = aliceLogin.cookie;

        const staffLogin = await inst1.req('/api/login', { body: { code: 'staff-c' } });
        assert.equal(staffLogin.status, 200);
        staffCookie = staffLogin.cookie;

        // 1. Solve ch01-orders-idor + launch event to satisfy daily-launch & writeup solve gate
        const launchRes = await inst1.req('/api/labs/ch01-orders-idor/launch', {
          cookie: aliceCookie,
          body: {},
        });
        assert.equal(launchRes.status, 200);
        const flagAlice = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
        const submitRes = await inst1.req('/api/labs/ch01-orders-idor/submit', {
          cookie: aliceCookie,
          body: { flag: flagAlice },
        });
        assert.equal(submitRes.status, 200);
        assert.equal(submitRes.json.correct, true);

        // 2. Claim daily-launch mission (+25 XP)
        const claimRes = await inst1.req('/api/me/missions/daily-launch/claim', {
          cookie: aliceCookie,
          body: {},
        });
        assert.equal(claimRes.status, 200);
        assert.equal(claimRes.json.awardedXp, 25);

        // 3. Start practical exam (TCWA)
        await store1.saveEntitlement({
          uid: 'u_alice',
          plan: 'pro',
          status: 'active',
          vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
          updatedAt: Date.now(),
        });
        const startExam = await inst1.req('/api/exams/start', {
          cookie: aliceCookie,
          body: { tierId: 'tcwa' },
        });
        assert.equal(startExam.status, 201);
        examAttemptId = startExam.json.id;
        assert.equal(startExam.json.stages[0].labId, undefined);
        const storedExam = await store1.getExamAttempt(examAttemptId);
        assert.ok(storedExam);
        examStage0LabId = (
          storedExam.stages.find((s) => s.labId !== 'ch03-filter-scope') ?? storedExam.stages[0]
        ).labId;

        // 4. Unified community writeups: publish via hub + upvote seeded writeup + submit via lab route & approve
        const longBody =
          '## Deep Ownership Verification\nInspect the API order lookup endpoint and verify that the authenticated session subject strictly owns the requested record before returning customer PII or order history.';
        const pubRes = await inst1.req('/api/community/writeups', {
          cookie: aliceCookie,
          body: {
            labId: 'ch01-orders-idor',
            title: 'Persistent Hub Writeup Across Restarts',
            body: longBody,
          },
        });
        assert.equal(pubRes.status, 201);
        hubWriteupId = pubRes.json.id;

        const upSeed = await inst1.req('/api/community/writeups/cw-seed-orders-idor/upvote', {
          cookie: aliceCookie,
          body: {},
        });
        assert.equal(upSeed.status, 200);
        assert.equal(upSeed.json.upvoted, true);
        assert.equal(upSeed.json.upvoteCount, 6);

        const labWu = await inst1.req('/api/labs/ch01-orders-idor/community-writeups', {
          cookie: aliceCookie,
          body: {
            title: 'Moderated Pipeline Writeup',
            content:
              'Walked through /api/orders, noticed missing tenant predicate, confirmed ownership fix and negative tests.',
          },
        });
        assert.equal(labWu.status, 201);
        moderatedWriteupId = labWu.json.id;

        const approveRes = await inst1.req(`/api/admin/writeups/${moderatedWriteupId}`, {
          method: 'PATCH',
          cookie: staffCookie,
          body: { status: 'approved', reviewNote: 'Great writeup' },
        });
        assert.equal(approveRes.status, 200);

        // 5. Persist topic progress via PUT /api/me/topic-progress
        const putTopic = await inst1.req('/api/me/topic-progress', {
          method: 'PUT',
          cookie: aliceCookie,
          body: {
            topics: {
              'access-control': {
                read: true,
                readAt: fixedNow,
                quizScore: 3,
                quizTotal: 3,
                quizMastered: true,
                checklistDone: [0, 2],
              },
            },
          },
        });
        assert.equal(putTopic.status, 200);
        assert.equal(putTopic.json.topics['access-control'].quizMastered, true);

        // 6. Persist ALL platform_state controls: maintenance, publishOverride, capstoneUnlockOverride, capstoneSteps, feedback
        const maintRes = await inst1.req('/api/admin/maintenance', {
          cookie: staffCookie,
          body: { enabled: true, message: 'Scheduled DB upgrade', eta: '15m' },
        });
        assert.equal(maintRes.status, 200);

        const unpubRes = await inst1.req('/api/admin/labs/ch03-filter-scope/publish', {
          method: 'PATCH',
          cookie: staffCookie,
          body: { published: false },
        });
        assert.equal(unpubRes.status, 200);

        const unlockRes = await inst1.req('/api/admin/labs/ch01-capstone/unlock-override', {
          cookie: staffCookie,
          body: { uid: 'u_alice', unlocked: true },
        });
        assert.equal(unlockRes.status, 200);

        const stepRes = await inst1.req('/api/labs/ch01-capstone/steps', {
          headers: { 'x-internal-key': INTERNAL_KEY },
          body: { uid: 'u_alice', stepIndex: 0, totalSteps: 3 },
        });
        assert.equal(stepRes.status, 200);
        assert.equal(stepRes.json.completedCount, 1);

        const fbRes = await inst1.req('/api/labs/ch01-orders-idor/feedback', {
          cookie: aliceCookie,
          body: { category: 'clarity', rating: 5, message: 'Super realistic storefront UI!' },
        });
        assert.equal(fbRes.status, 201);
        feedbackId = fbRes.json.id;
      } finally {
        await inst1.close();
      }

      // === INSTANCE 2 (brand-new process reading ONLY the persisted JSON store file) ===
      const store2 = new MemoryStore(storeFile);
      const inst2 = await createPortalInstance(store2, { nowMs: fixedNow + 60_000 });
      try {
        // 1. Active exam attempt & Zero-Hint Exam Guard survive restart identically!
        const examAfter = await inst2.req(`/api/exams/${examAttemptId}`, { cookie: aliceCookie });
        assert.equal(examAfter.status, 200);
        assert.equal(examAfter.json.id, examAttemptId);
        assert.equal(examAfter.json.status, 'in_progress');
        const hintsGuard = await inst2.req(`/api/labs/${examStage0LabId}/hints`, {
          cookie: aliceCookie,
        });
        assert.equal(hintsGuard.status, 403);
        assert.equal(hintsGuard.json.code, 'exam_mode_no_hints');

        // 2. Mission claims & bonus XP survive restart + duplicate claim still rejected (409)!
        const missionsAfter = await inst2.req('/api/me/missions', { cookie: aliceCookie });
        assert.equal(missionsAfter.status, 200);
        assert.equal(missionsAfter.json.claimedXpTotal, 25);
        assert.equal(
          missionsAfter.json.daily.find((m: any) => m.id === 'daily-launch')?.claimed,
          true,
        );
        const dupClaim = await inst2.req('/api/me/missions/daily-launch/claim', {
          cookie: aliceCookie,
          body: {},
        });
        assert.equal(dupClaim.status, 409);

        const analyticsAfter = await inst2.req('/api/me/analytics', { cookie: aliceCookie });
        assert.equal(analyticsAfter.status, 200);
        assert.equal(analyticsAfter.json.missionBonusXp, 25);

        // 3. Unified community writeups & upvotes survive restart!
        const commAfter = await inst2.req('/api/community/writeups?labId=ch01-orders-idor', {
          cookie: aliceCookie,
        });
        assert.equal(commAfter.status, 200);
        const ids = new Set(commAfter.json.items.map((x: any) => x.id));
        assert.ok(ids.has(hubWriteupId), 'Hub-published writeup must survive restart');
        assert.ok(ids.has(moderatedWriteupId), 'Approved lab writeup must survive restart');
        const seededAfter = commAfter.json.items.find((x: any) => x.id === 'cw-seed-orders-idor');
        assert.equal(seededAfter.upvoted, true);
        assert.equal(seededAfter.upvoteCount, 6);

        // 4. Topic progress survives restart!
        const topicAfter = await inst2.req('/api/me/topic-progress', { cookie: aliceCookie });
        assert.equal(topicAfter.status, 200);
        assert.equal(topicAfter.json.topics['access-control'].read, true);
        assert.equal(topicAfter.json.topics['access-control'].quizMastered, true);
        assert.deepEqual(topicAfter.json.topics['access-control'].checklistDone, [0, 2]);

        // 5. All platform_state controls survive restart!
        const maintAfter = await inst2.req('/api/maintenance');
        assert.equal(maintAfter.status, 200);
        assert.equal(maintAfter.json.enabled, true);
        assert.equal(maintAfter.json.message, 'Scheduled DB upgrade');

        const hiddenLab = await inst2.req('/api/labs/ch03-filter-scope', { cookie: aliceCookie });
        assert.equal(hiddenLab.status, 404, 'Unpublished override must survive restart');

        const stepsAfter = await inst2.req('/api/labs/ch01-capstone/steps', {
          cookie: aliceCookie,
        });
        assert.equal(
          stepsAfter.status,
          200,
          'Capstone unlock override must survive restart so Alice can access capstone steps',
        );
        assert.equal(stepsAfter.json.completedCount, 1);
        assert.equal(stepsAfter.json.totalSteps, 3);

        const fbAfter = await inst2.req('/api/admin/feedback', { cookie: staffCookie });
        assert.equal(fbAfter.status, 200);
        assert.ok(
          fbAfter.json.some((f: any) => f.id === feedbackId),
          'Learner feedback must survive restart',
        );
      } finally {
        await inst2.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('eliminates N+1 getProgress() storms in assertLabUnlocked, computeLocksForUser, admin overview & hints-analytics', async () => {
    const store = new MemoryStore();
    const cfg = makeTestConfig();
    const catalog = makeTestCatalog();
    await store.putUser({ id: 'u_alice', name: 'Alice', role: 'student' });
    await store.putUser({ id: 'u_bob', name: 'Bob', role: 'student' });
    await store.putUser({ id: 'u_staff', name: 'Staff', role: 'staff' });
    await store.putProgress('u_alice', 'ch01-orders-idor', {
      firstOpenAt: Date.now() - 600_000,
      lastActivityAt: Date.now(),
      activeMinutes: 10,
      wrongSubmits: 0,
      solvedAt: Date.now(),
    });

    let getProgressCalls = 0;
    let listUserProgressCalls = 0;
    let listAllProgressCalls = 0;
    let listUsersCalls = 0;

    const origGetProgress = store.getProgress.bind(store);
    const origListUserProgress = store.listUserProgress.bind(store);
    const origListAllProgress = store.listAllProgress.bind(store);
    const origListUsers = store.listUsers.bind(store);

    store.getProgress = async (uid, labId) => {
      getProgressCalls += 1;
      return origGetProgress(uid, labId);
    };
    store.listUserProgress = async (uid) => {
      listUserProgressCalls += 1;
      return origListUserProgress(uid);
    };
    store.listAllProgress = async () => {
      listAllProgressCalls += 1;
      return origListAllProgress();
    };
    store.listUsers = async () => {
      listUsersCalls += 1;
      return origListUsers();
    };

    const labs = new LabsService(store, cfg, () => catalog);

    // 1. assertLabUnlocked on gated Chapter 2 lab -> <= 1 listUserProgress call, 0 getProgress calls
    const ch2Spec = catalog.find((l) => l.id === 'ch02-mfa-step')!;
    await assert.rejects(() => labs.assertLabUnlocked('u_alice', ch2Spec), {
      code: 'lab_locked',
    });
    assert.equal(getProgressCalls, 0, 'assertLabUnlocked must execute 0 per-lab getProgress calls');
    assert.ok(
      listUserProgressCalls <= 1,
      `assertLabUnlocked must execute <= 1 listUserProgress call (got ${listUserProgressCalls})`,
    );

    // 2. computeLocksForUser -> <= 1 listUserProgress call, 0 getProgress calls
    getProgressCalls = 0;
    listUserProgressCalls = 0;
    const locks = await labs.computeLocksForUser('u_alice', catalog);
    assert.equal(locks.get('ch02-mfa-step'), true);
    assert.equal(getProgressCalls, 0, 'computeLocksForUser must execute 0 getProgress calls');
    assert.equal(listUserProgressCalls, 1);

    // 3. GET /api/admin/overview & GET /api/admin/hints-analytics -> 0 getProgress calls, 1 listAllProgress + 1 listUsers!
    const inst = await createPortalInstance(store);
    try {
      const staffLogin = await inst.req('/api/login', { body: { code: 'staff-c' } });
      assert.equal(staffLogin.status, 200);

      getProgressCalls = 0;
      listAllProgressCalls = 0;
      listUsersCalls = 0;
      const overview = await inst.req('/api/admin/overview', { cookie: staffLogin.cookie });
      assert.equal(overview.status, 200);
      assert.equal(getProgressCalls, 0, 'GET /api/admin/overview must execute 0 getProgress calls');
      assert.equal(
        listAllProgressCalls,
        1,
        'GET /api/admin/overview must call listAllProgress ONCE',
      );
      assert.equal(listUsersCalls, 1, 'GET /api/admin/overview must call listUsers ONCE');

      getProgressCalls = 0;
      listAllProgressCalls = 0;
      listUsersCalls = 0;
      const hintAnalytics = await inst.req('/api/admin/hints-analytics', {
        cookie: staffLogin.cookie,
      });
      assert.equal(hintAnalytics.status, 200);
      assert.equal(
        getProgressCalls,
        0,
        'GET /api/admin/hints-analytics must execute 0 getProgress calls',
      );
      assert.equal(listAllProgressCalls, 1);
      assert.equal(listUsersCalls, 1);
    } finally {
      await inst.close();
    }
  });

  it('detects cross-user flags in O(1) via non-reversible HMAC flag_index without scanning listUsers() and NEVER stores plaintext FLAG{', async () => {
    const store = new MemoryStore();
    const inst = await createPortalInstance(store);
    try {
      const alice = await inst.req('/api/login', { body: { code: 'alice-c' } });
      const bob = await inst.req('/api/login', { body: { code: 'bob-c' } });
      assert.equal(alice.status, 200);
      assert.equal(bob.status, 200);

      // Alice launches ch01-orders-idor -> populates flag_index with keyed HMAC hash
      const launch = await inst.req('/api/labs/ch01-orders-idor/launch', {
        cookie: alice.cookie,
        body: {},
      });
      assert.equal(launch.status, 200);

      // Verify flag_index NEVER stores plaintext FLAG{...}
      const aliceFlag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
      const serializedIndex = JSON.stringify(store.d.flagIndex ?? {});
      assert.equal(
        serializedIndex.includes('FLAG{'),
        false,
        'flag_index must NEVER contain plaintext FLAG{ tokens',
      );
      assert.equal(
        serializedIndex.includes(aliceFlag),
        false,
        'flag_index must NEVER contain raw user flag values',
      );
      assert.ok(Object.keys(store.d.flagIndex ?? {}).length >= 1);

      // Spy on listUsers() — O(1) lookup must NOT scan users!
      let listUsersCalls = 0;
      const origListUsers = store.listUsers.bind(store);
      store.listUsers = async () => {
        listUsersCalls += 1;
        return origListUsers();
      };

      const crossSub = await inst.req('/api/labs/ch01-orders-idor/submit', {
        cookie: bob.cookie,
        body: { flag: aliceFlag },
      });
      assert.equal(crossSub.status, 200);
      assert.deepEqual(crossSub.json, { correct: false, solved: false });
      assert.equal(
        listUsersCalls,
        0,
        'O(1) flag_index lookup must detect cross-user flag with ZERO store.listUsers() scans',
      );

      const reviews = await store.listReviews();
      assert.ok(
        reviews.some(
          (r) =>
            r.uid === 'u_bob' &&
            r.ownerUid === 'u_alice' &&
            r.labId === 'ch01-orders-idor' &&
            r.signalType === 'cross_user_flag',
        ),
        'Cross-user submission must be recorded in staff reviewQueue',
      );
    } finally {
      await inst.close();
    }
  });

  it('caches sessions in DistributedCache and immediately evicts cached sessions on revoke -> 401', async () => {
    const store = new MemoryStore();
    const cache = new MemoryDistributedCache();
    let getSessionCalls = 0;
    const origGetSession = store.getSession.bind(store);
    store.getSession = async (sid) => {
      getSessionCalls += 1;
      return origGetSession(sid);
    };

    const inst = await createPortalInstance(store, { cache });
    try {
      const login = await inst.req('/api/login', { body: { code: 'alice-c' } });
      assert.equal(login.status, 200);
      const cookie = login.cookie;

      // Reset counter after login (startSession already warmed cache)
      getSessionCalls = 0;
      const me1 = await inst.req('/api/me', { cookie });
      assert.equal(me1.status, 200);
      const me2 = await inst.req('/api/me', { cookie });
      assert.equal(me2.status, 200);
      assert.equal(
        getSessionCalls,
        0,
        'Warm distributed session cache must serve /api/me without hitting store.getSession()',
      );

      // Get active session ID and revoke it -> cache must be evicted immediately!
      const sessions = await store.listSessions('u_alice');
      assert.equal(sessions.length, 1);
      const sid = sessions[0].id;

      const revoked = await store.revokeSession('u_alice', sid);
      assert.equal(revoked, true);

      const meAfterRevoke = await inst.req('/api/me', { cookie });
      assert.equal(
        meAfterRevoke.status,
        401,
        'Revoking a cached session must immediately fail closed with 401',
      );
      assert.equal(meAfterRevoke.json.code, 'session_revoked');
    } finally {
      await inst.close();
    }
  });

  it('supports distributed locks and Upstash/Redis HTTP REST adapter contract cleanly', async () => {
    const memCache = createDistributedCache({ restUrl: '', restToken: '' });
    assert.equal(memCache.mode, 'memory');

    // Mutual exclusion via acquireLock & withDistributedLock
    const release1 = await memCache.acquireLock('lock:test', 5_000);
    assert.ok(release1, 'first lock acquisition must succeed');
    const secondTry = await memCache.acquireLock('lock:test', 5_000);
    assert.equal(secondTry, null, 'concurrent lock acquisition must return null while held');
    await release1();
    const thirdTry = await memCache.acquireLock('lock:test', 5_000);
    assert.ok(thirdTry, 'lock acquisition must succeed immediately after release');
    await thirdTry();

    const order: string[] = [];
    await Promise.all([
      withDistributedLock(memCache, 'lock:order', 5_000, async () => {
        order.push('a:start');
        await new Promise((r) => setTimeout(r, 30));
        order.push('a:end');
      }),
      withDistributedLock(memCache, 'lock:order', 5_000, async () => {
        order.push('b:start');
        order.push('b:end');
      }),
    ]);
    assert.equal(order[1], 'a:end', 'withDistributedLock must serialize concurrent holders');

    // Redis REST adapter roundtrip against a local mock Upstash HTTP server
    const kv = new Map<string, string>();
    const mockRedis = createServer((req, res) => {
      assert.equal(req.headers.authorization, 'Bearer test-redis-token');
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const cmd = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown[];
        const op = String(cmd[0]).toUpperCase();
        let result: unknown = null;
        if (op === 'SET') {
          const key = String(cmd[1]);
          const val = String(cmd[2]);
          const nx = cmd.includes('NX');
          if (nx && kv.has(key)) {
            result = null;
          } else {
            kv.set(key, val);
            result = 'OK';
          }
        } else if (op === 'GET') {
          result = kv.get(String(cmd[1])) ?? null;
        } else if (op === 'DEL') {
          result = kv.delete(String(cmd[1])) ? 1 : 0;
        } else if (op === 'EVAL') {
          const key = String(cmd[3]);
          const expected = String(cmd[4]);
          if (kv.get(key) === expected) {
            kv.delete(key);
            result = 1;
          } else {
            result = 0;
          }
        }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ result }));
      });
    });
    const redisPort = await listen(mockRedis);
    try {
      const redisCache = new RedisRestDistributedCache(
        `http://127.0.0.1:${redisPort}`,
        'test-redis-token',
      );
      assert.equal(redisCache.mode, 'redis-rest');
      await redisCache.setJson('k1', { hello: 'world' }, 30);
      assert.deepEqual(await redisCache.getJson<{ hello: string }>('k1'), { hello: 'world' });
      const rel = await redisCache.acquireLock('rlock', 5_000);
      assert.ok(rel);
      assert.equal(await redisCache.acquireLock('rlock', 5_000), null);
      await rel();
      await redisCache.del('k1');
      assert.equal(await redisCache.getJson('k1'), null);
    } finally {
      await closeServer(mockRedis);
    }
  });
});
