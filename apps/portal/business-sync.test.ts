import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import { flagFor, labSecret, verify } from '../../core/crypto.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { createServerlessLabHandler } from '../lab-shop/serverless.ts';
import { buildLearningPathDetail } from './analytics.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { difficultyForLab, topicForLab } from './ranking.ts';
import { LEARNING_PATHS } from './routes/academy.ts';

const MASTER = 'business-sync-master-secret-0123456789abcdef0123456789abcdef';
const INTERNAL_KEY = 'business-sync-internal-key-0123456789';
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

async function startEnv(opts?: { withLabHub?: boolean; nowMs?: number }) {
  const store = new MemoryStore();
  let labServer: Server | null = null;
  let labHandler: ReturnType<typeof createServerlessLabHandler> | null = null;
  let labBase = 'http://127.0.0.1:4199';

  if (opts?.withLabHub) {
    labHandler = createServerlessLabHandler({
      secrets: Object.fromEntries(listLabIds().map((id) => [id, labSecret(MASTER, id)])),
      dataDir: ':memory:',
      portalOrigin: ORIGIN,
    });
    labServer = createServer((req, res) => {
      void labHandler!(req, res);
    });
    const labPort = await listen(labServer);
    labBase = `http://127.0.0.1:${labPort}`;
  }

  const cfg = loadConfig({
    MASTER_SECRET: MASTER,
    INTERNAL_API_KEY: INTERNAL_KEY,
    ALLOW_UNVERIFIED: '1',
    LAB_PROGRESSION: '1',
    HEALTH_FILE: '/nonexistent',
    WEB_ORIGIN: ORIGIN,
    LAB_URL_TEMPLATE: `${labBase}/lab/{lab}`,
    INVITES: 'alice-c:u_alice:Alice Sync,bob-c:u_bob:Bob Sync,staff-c:u_staff:Staff Sync:staff',
    FIREBASE_PROJECT_ID: 'demo-try2at',
  });

  const app = createApp(cfg, store, undefined, {
    missionsNow: opts?.nowMs ? () => opts.nowMs! : undefined,
    examNow: opts?.nowMs ? () => opts.nowMs! : undefined,
  });
  const portalServer = createServer(app);
  const portalPort = await listen(portalServer);
  const portalBase = `http://127.0.0.1:${portalPort}`;

  async function req(
    path: string,
    o: { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
  ) {
    const headers: Record<string, string> = { ...CSRF, ...o.headers };
    if (o.cookie) headers.cookie = o.cookie;
    if (o.body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(portalBase + path, {
      method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    });
    return {
      status: r.status,
      json: (await r.json().catch(() => null)) as any,
      cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  }

  return {
    store,
    portalBase,
    labBase,
    req,
    async close() {
      await new Promise<void>((resolve) => portalServer.close(() => resolve()));
      if (labServer) {
        await new Promise<void>((resolve) => labServer.close(() => resolve()));
      }
      if (labHandler) {
        await labHandler.close();
      }
    },
  };
}

describe('Overhaul Wave 1 — Business Logic & Data-Sync Regression Suite', () => {
  it('P0-5: LEARNING_PATHS map 100% valid live labs, every path has >=2 live labs, and all public live labs are covered (excluding examOnly targets)', () => {
    const allLiveSpecs = listLabIds().map((id) => loadLab(id));
    const liveSpecs = allLiveSpecs.filter((s) => !s.examOnly);
    const liveIds = new Set(liveSpecs.map((s) => s.id));
    const covered = new Set<string>();

    assert.equal(LEARNING_PATHS.length, 11);
    for (const path of LEARNING_PATHS) {
      assert.ok(
        path.labIds.length >= 2,
        `Learning path ${path.id} must have >=2 live labs (found ${path.labIds.length})`,
      );
      for (const labId of path.labIds) {
        assert.ok(
          liveIds.has(labId),
          `Path ${path.id} references non-existent or examOnly labId: ${labId}`,
        );
        covered.add(labId);
      }
      const detail = buildLearningPathDetail({
        path,
        visibleLabs: liveSpecs,
        progressByLab: new Map(),
      });
      assert.equal(detail.liveSteps, path.labIds.length);
      assert.equal(detail.upcomingSteps, 0);
      assert.equal(detail.liveEstimatedMinutes, detail.estimatedTotalMinutes);
      assert.ok(detail.liveEstimatedMinutes > 0);
    }

    for (const id of liveIds) {
      assert.ok(covered.has(id), `Live lab ${id} must belong to at least one Learning Path`);
    }
  });

  it('P1-7: ranking.ts reads spec.difficulty directly from lab.yaml and normalizes XSS topic slug to "xss"', () => {
    assert.equal(difficultyForLab(loadLab('ch01-admin-access')), 'practitioner');
    assert.equal(difficultyForLab(loadLab('ch03-file-viewer')), 'apprentice');
    assert.equal(difficultyForLab(loadLab('ch03-filter-scope')), 'apprentice');
    assert.equal(difficultyForLab(loadLab('ch04-cors-config')), 'practitioner');
    assert.equal(difficultyForLab(loadLab('ch01-capstone')), 'expert');

    assert.equal(
      difficultyForLab({
        id: 'custom-override-test',
        mode: 'guided',
        tags: ['access-control'],
        difficulty: 'expert',
      }),
      'expert',
    );
    assert.equal(topicForLab({ id: 'ch04-xss-test', tags: ['xss'] }).slug, 'xss');
  });

  it('P0-6: home(), dailyFeaturedLab, and studyPlan never recommend a locked lab or capstone to a brand-new learner', async () => {
    const env = await startEnv();
    try {
      const login = await env.req('/api/login', { body: { code: 'alice-c' } });
      assert.equal(login.status, 200);
      const cookie = login.cookie;

      const catalog = (await env.req('/api/labs', { cookie })).json as Array<{
        id: string;
        locked: boolean;
      }>;
      const lockedIds = new Set(catalog.filter((l) => l.locked).map((l) => l.id));
      assert.ok(
        lockedIds.has('ch01-capstone'),
        'ch01-capstone must be locked for a brand-new user',
      );

      const home = (await env.req('/api/home', { cookie })).json;
      assert.ok(home.next, 'home() must recommend a next lab');
      assert.equal(home.next.id, 'ch01-orders-idor', 'home() must follow sortLabs() order');
      assert.equal(lockedIds.has(home.next.id), false, 'home().next must never be locked');

      const analytics = (await env.req('/api/me/analytics', { cookie })).json;
      assert.ok(analytics.dailyFeaturedLab?.id);
      assert.equal(
        lockedIds.has(analytics.dailyFeaturedLab.id),
        false,
        'dailyFeaturedLab must never be a locked lab',
      );
      assert.ok(analytics.studyPlan.recommendations.length > 0);
      for (const rec of analytics.studyPlan.recommendations) {
        assert.equal(
          lockedIds.has(rec.labId),
          false,
          `studyPlan recommendation ${rec.labId} must not be locked`,
        );
      }
    } finally {
      await env.close();
    }
  });

  it('P1-7: XP, missionBonusXp, streakDays, rankTier, league match across analytics, leaderboard, and public profile + academy-finisher is achievable', async () => {
    const now = Date.now();
    const env = await startEnv({ nowMs: now });
    try {
      const login = await env.req('/api/login', { body: { code: 'alice-c' } });
      const cookie = login.cookie;
      await env.store.saveEntitlement({
        uid: 'u_alice',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: Date.now(),
      });

      // Set public handle
      const patch = await env.req('/api/me', {
        method: 'PATCH',
        cookie,
        body: { handle: 'alice_sync', showOnLeaderboard: true },
      });
      assert.equal(patch.status, 200);

      // Launch + solve ch01-orders-idor today
      await env.req('/api/labs/ch01-orders-idor/launch', { cookie, body: {} });
      const flag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
      const sub = await env.req('/api/labs/ch01-orders-idor/submit', { cookie, body: { flag } });
      assert.equal(sub.status, 200);
      assert.equal(sub.json.correct, true);

      // Claim daily-launch (+25 XP) and daily-solve (+50 XP) => +75 missionBonusXp
      const c1 = await env.req('/api/me/missions/daily-launch/claim', { cookie, body: {} });
      assert.equal(c1.status, 200);
      const c2 = await env.req('/api/me/missions/daily-solve/claim', { cookie, body: {} });
      assert.equal(c2.status, 200);

      // Add a launch event yesterday so streak is 2 days across every view (including non-solve activity)
      await env.store.addEvent({
        uid: 'u_alice',
        type: 'launch',
        labId: 'ch01-info-errors',
        ts: now - 86_400_000,
      });

      const [analyticsRes, lbRes, pubRes] = await Promise.all([
        env.req('/api/me/analytics', { cookie }),
        env.req('/api/leaderboard', { cookie }),
        env.req('/api/public/users/alice_sync'),
      ]);

      assert.equal(analyticsRes.status, 200);
      assert.equal(lbRes.status, 200);
      assert.equal(pubRes.status, 200);

      const analytics = analyticsRes.json;
      const lbMe = lbRes.json.myEntry;
      const pub = pubRes.json;

      // 220 (apprentice first blood + clean + fast) + 75 missionBonusXp = 295 XP
      assert.equal(analytics.missionBonusXp, 75);
      assert.equal(analytics.totalPoints, 295);
      assert.equal(lbMe.points, analytics.totalPoints);
      assert.equal(lbMe.missionBonusXp, 75);
      assert.equal(pub.xp, analytics.totalPoints);

      // Rank tier, league, and streak are 100% identical across all 3 endpoints
      assert.equal(lbMe.rankTier, analytics.rankTier);
      assert.equal(pub.rankTier, analytics.rankTier);
      assert.equal(lbMe.league, analytics.league);
      assert.equal(pub.league, analytics.league);
      assert.equal(analytics.currentStreak, 2);
      assert.equal(lbMe.streak, analytics.currentStreak);
      assert.equal(pub.streakDays, analytics.currentStreak);

      // academy-finisher badge target matches live catalog count (11, not unreachable 15)
      const finisher = analytics.badges.find((b: { id: string }) => b.id === 'academy-finisher');
      assert.ok(finisher);
      assert.equal(finisher.progress, `1/${Math.min(11, analytics.totalLiveLabs)}`);
    } finally {
      await env.close();
    }
  });

  it('P0-2: Portal reset preserves solvedAt when already solved AND resets live lab runtime state', async () => {
    const env = await startEnv({ withLabHub: true });
    try {
      const login = await env.req('/api/login', { body: { code: 'alice-c' } });
      const cookie = login.cookie;
      await env.store.saveEntitlement({
        uid: 'u_alice',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: Date.now(),
      });

      // Launch live lab, verify local flag in sandbox SQLite (so lab_meta.solved = 1), then solve on Portal
      const launch = await env.req('/api/labs/ch01-orders-idor/launch', { cookie, body: {} });
      assert.equal(launch.status, 200);
      const enterRes = await fetch(launch.json.url, { redirect: 'manual' });
      assert.equal(enterRes.status, 302);
      const labCookie = (enterRes.headers.get('set-cookie') ?? '').split(';')[0];

      const flag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
      const localVerify = await fetch(`${env.labBase}/lab/ch01-orders-idor/api/submit-flag`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: labCookie },
        body: JSON.stringify({ flag }),
      });
      assert.equal(localVerify.status, 200);

      // Submit on Portal (with 1 prior wrong attempt)
      await env.req('/api/labs/ch01-orders-idor/submit', { cookie, body: { flag: 'FLAG{nope}' } });
      const portalSolve = await env.req('/api/labs/ch01-orders-idor/submit', {
        cookie,
        body: { flag },
      });
      assert.equal(portalSolve.json.correct, true);
      const beforeReset = (await env.req('/api/labs/ch01-orders-idor', { cookie })).json;
      assert.ok(beforeReset.progress.solvedAt);
      assert.equal(beforeReset.progress.wrongSubmits, 1);

      // Call Portal POST /api/labs/:id/reset
      const resetRes = await env.req('/api/labs/ch01-orders-idor/reset', { cookie, body: {} });
      assert.equal(resetRes.status, 200);
      assert.equal(resetRes.json.ok, true);
      assert.equal(resetRes.json.runtimeReset, true);
      assert.equal(resetRes.json.solvedPreserved, true);

      // Portal keeps solvedAt (never wipes XP/completion) while resetting working counters
      const afterReset = (await env.req('/api/labs/ch01-orders-idor', { cookie })).json;
      assert.equal(afterReset.solved, true);
      assert.equal(afterReset.progress.solvedAt, beforeReset.progress.solvedAt);
      assert.equal(afterReset.progress.wrongSubmits, 0);

      // Live lab runtime SQLite was ALSO reset (local solved flag cleared back to false)
      const labStatusAfter = await fetch(`${env.labBase}/lab/ch01-orders-idor/api/status`, {
        headers: { cookie: labCookie },
      }).then((r) => r.json());
      assert.equal(labStatusAfter.solved, false);
    } finally {
      await env.close();
    }
  });

  it('P0-3: Wrong exam flag submission increments wrongSubmits on lab progress', async () => {
    const env = await startEnv();
    try {
      const login = await env.req('/api/login', { body: { code: 'alice-c' } });
      const cookie = login.cookie;
      await env.store.saveEntitlement({
        uid: 'u_alice',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: Date.now(),
      });

      const start = await env.req('/api/exams/start', { cookie, body: { tierId: 'tcwa' } });
      assert.equal(start.status, 201);
      const attempt = start.json;
      assert.equal(attempt.stages[0].labId, undefined);
      const storedAttempt = await env.store.getExamAttempt(attempt.id);
      assert.ok(storedAttempt);
      const stage0LabId: string = storedAttempt.stages[0].labId;

      const wrong = await env.req(`/api/exams/${attempt.id}/submit`, {
        cookie,
        body: { stageIndex: 0, flag: 'FLAG{wrong-exam-attempt}' },
      });
      assert.equal(wrong.status, 200);
      assert.equal(wrong.json.correct, false);

      const prog = await env.store.getProgress('u_alice', stage0LabId);
      assert.equal(prog.wrongSubmits, 1);
    } finally {
      await env.close();
    }
  });

  it('P1-8: Community writeups hub uses only live lab IDs and merges approved lab writeups from store', async () => {
    const env = await startEnv();
    try {
      const alice = await env.req('/api/login', { body: { code: 'alice-c' } });
      const staff = await env.req('/api/login', { body: { code: 'staff-c' } });

      // Seeded writeups must only reference real live labs (no dead ch03-sqli-filter or ch02-jwt-unverified)
      const listBefore = await env.req('/api/community/writeups', { cookie: alice.cookie });
      assert.equal(listBefore.status, 200);
      const liveIds = new Set(listLabIds());
      assert.ok(listBefore.json.items.length >= 6);
      for (const item of listBefore.json.items) {
        assert.ok(liveIds.has(item.labId), `Seeded writeup references dead lab ${item.labId}`);
      }

      // Alice solves ch01-orders-idor, submits a writeup via /api/labs/:id/community-writeups, and staff approves it
      const flag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
      await env.req('/api/labs/ch01-orders-idor/submit', { cookie: alice.cookie, body: { flag } });

      const submitted = await env.req('/api/labs/ch01-orders-idor/community-writeups', {
        cookie: alice.cookie,
        body: {
          title: 'Unified Store Writeup for Orders IDOR',
          content:
            'Verify that every order lookup endpoint checks session ownership before returning order data to the caller.',
        },
      });
      assert.equal(submitted.status, 201);
      const writeupId: string = submitted.json.id;

      // Approve via store moderation
      await env.store.moderateCommunityWriteup!(writeupId, {
        status: 'approved',
        reviewedBy: 'u_staff',
        reviewedAt: Date.now(),
      });

      // Unified GET /api/community/writeups includes the approved store writeup!
      const listAfter = await env.req('/api/community/writeups?labId=ch01-orders-idor', {
        cookie: staff.cookie,
      });
      assert.equal(listAfter.status, 200);
      assert.ok(
        listAfter.json.items.some((w: { id: string }) => w.id === writeupId),
        'Approved writeup from /labs/:id/community-writeups must appear in /api/community/writeups',
      );
    } finally {
      await env.close();
    }
  });

  it('P2-12: Launch tokens honor preferences.defaultLabTtlMinutes (clamped 15..240) and mysteryMode hides tags on unsolved lab detail', async () => {
    const env = await startEnv();
    try {
      const login = await env.req('/api/login', { body: { code: 'alice-c' } });
      const cookie = login.cookie;
      await env.store.saveEntitlement({
        uid: 'u_alice',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: Date.now(),
      });

      // Save defaultLabTtlMinutes=120 and mysteryMode=true
      const patch = await env.req('/api/me', {
        method: 'PATCH',
        cookie,
        body: { preferences: { defaultLabTtlMinutes: 120, mysteryMode: true } },
      });
      assert.equal(patch.status, 200);

      // Unsolved detail hides tags in mysteryMode
      const detail = (await env.req('/api/labs/ch01-orders-idor', { cookie })).json;
      assert.equal(detail.mysteryMode, true);
      assert.deepEqual(detail.tags, []);

      // Launch token carries ttlMinutes=120
      const launch = await env.req('/api/labs/ch01-orders-idor/launch', { cookie, body: {} });
      assert.equal(launch.status, 200);
      assert.equal(launch.json.ttlMinutes, 120);
      const token = new URL(launch.json.url).searchParams.get('token') ?? '';
      const payload = verify<{ uid: string; lab: string; ttlMinutes?: number }>(
        labSecret(MASTER, 'ch01-orders-idor'),
        token,
      );
      assert.ok(payload);
      assert.equal(payload.ttlMinutes, 120);
    } finally {
      await env.close();
    }
  });

  it('V3-3A: Free learner /api/home and /api/me/analytics exclude proLocked labs and stay in sync', async () => {
    const env = await startEnv();
    try {
      const login = await env.req('/api/login', { body: { code: 'alice-c' } });
      assert.equal(login.status, 200);
      const cookie = login.cookie;

      const catalog = (await env.req('/api/labs', { cookie })).json as Array<{
        id: string;
        locked: boolean;
        proLocked: boolean;
      }>;
      const unavailableIds = new Set(
        catalog.filter((l) => l.locked || l.proLocked).map((l) => l.id),
      );
      const accessibleFree = catalog.filter((l) => !l.locked && !l.proLocked);
      assert.ok(accessibleFree.length > 0, 'Free learner must have accessible Apprentice labs');

      const home = (await env.req('/api/home', { cookie })).json;
      const analytics = (await env.req('/api/me/analytics', { cookie })).json;

      assert.ok(home.next, 'home() must recommend a next accessible Free lab');
      assert.equal(unavailableIds.has(home.next.id), false);
      assert.equal(analytics.studyPlan.recommendations[0]?.labId, home.next.id);
      for (const rec of analytics.studyPlan.recommendations) {
        assert.equal(
          unavailableIds.has(rec.labId),
          false,
          `studyPlan recommendation ${rec.labId} must not be locked or proLocked`,
        );
      }
      assert.equal(
        unavailableIds.has(analytics.dailyFeaturedLab.id),
        false,
        'dailyFeaturedLab must not be locked or proLocked for Free learner',
      );

      // Solve every lab (chapters unlock as capstones fall) -> nothing left, nothing paywalled
      let pending = accessibleFree;
      while (pending.length > 0) {
        for (const lab of pending) {
          const sub = await env.req(`/api/labs/${lab.id}/submit`, {
            cookie,
            body: { flag: flagFor(labSecret(MASTER, lab.id), 'u_alice') },
          });
          assert.equal(sub.status, 200);
          assert.equal(sub.json.correct, true);
        }
        const next = (await env.req('/api/labs', { cookie })).json as Array<{
          id: string;
          locked: boolean;
          proLocked: boolean;
          solved: boolean;
        }>;
        assert.equal(
          next.some((l) => l.proLocked),
          false,
        );
        pending = next.filter((l) => !l.locked && !l.solved);
      }

      const homeAfter = (await env.req('/api/home', { cookie })).json;
      const analyticsAfter = (await env.req('/api/me/analytics', { cookie })).json;
      assert.equal(homeAfter.next, null);
      assert.equal(homeAfter.proLockedRemaining, 0);
      assert.equal(analyticsAfter.studyPlan.recommendations.length, 0);
      assert.equal(analyticsAfter.studyPlan.proLockedRemaining, 0);
    } finally {
      await env.close();
    }
  });
});
