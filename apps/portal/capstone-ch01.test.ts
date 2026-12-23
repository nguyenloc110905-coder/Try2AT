import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { INTERNAL_KEY_HEADER } from '../../core/internal-contract.ts';
import { listLabIds, loadLab, validateAllLabs } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { assertNoAdjacentDuplicateThemes } from '../lab-shop/themes/theme.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { sortLabs } from './labs-service.ts';

const MASTER = 'capstone-ch01-test-master-secret-32chars!';
const INTERNAL_KEY = 'capstone-ch01-internal-key-32-chars!!';

const CH01_GUIDED_IDS = [
  'ch01-orders-idor',
  'ch01-info-errors',
  'ch01-admin-access',
  'ch01-checkout-workflow',
  'ch01-price-trust',
] as const;

const CAPSTONE_ID = 'ch01-capstone';
const LATER_CHAPTER_LAB = 'ch05-api-docs';

const testEnv = {
  MASTER_SECRET: MASTER,
  INTERNAL_API_KEY: INTERNAL_KEY,
  ALLOW_UNVERIFIED: '1',
  LAB_PROGRESSION: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test/{lab}',
  INVITES: 's1:u_s1:Learner One,s2:u_s2:Learner Two,t1:u_t1:Instructor:staff',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;
let store: MemoryStore;

async function login(code: string) {
  const c = new Client(base);
  const res = await c.post('/api/login', { code });
  assert.equal(res.status, 200);
  return c;
}

before(() => {
  store = new MemoryStore();
  srv = createApp(loadConfig(testEnv), store).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('Chapter 1 catalog ordering, theme distinctness & contract integrity', () => {
  it('orders Chapter 1 labs by guided order 1..5 followed by capstone and passes assertNoAdjacentDuplicateThemes', async () => {
    const validation = validateAllLabs();
    assert.equal(
      validation.ok,
      true,
      `validateAllLabs must pass cleanly: ${JSON.stringify(validation.globalErrors)}`,
    );

    const allSpecs = listLabIds().map((id) => loadLab(id));
    const ch01Specs = sortLabs(allSpecs.filter((l) => l.chapter === 1));
    assert.deepEqual(
      ch01Specs.map((l) => l.id),
      [...CH01_GUIDED_IDS, CAPSTONE_ID],
    );

    // Adjacent labs within Chapter 1 (and across the full catalog) must never share a theme.
    assert.doesNotThrow(() =>
      assertNoAdjacentDuplicateThemes(
        ch01Specs.map((l) => ({
          id: l.id,
          chapter: l.chapter,
          order: l.order,
          theme: l.theme,
        })),
      ),
    );
    assert.doesNotThrow(() =>
      assertNoAdjacentDuplicateThemes(
        allSpecs.map((l) => ({
          id: l.id,
          chapter: l.chapter,
          order: l.order,
          theme: l.theme,
        })),
      ),
    );

    // Confirm API list preserves exact Chapter 1 catalog order.
    const staff = await login('t1');
    const listRes = await staff.get('/api/labs');
    assert.equal(listRes.status, 200);
    const labs = listRes.json() as Array<{ id: string; chapter: number }>;
    const ch01Ids = labs.filter((l) => l.chapter === 1).map((l) => l.id);
    assert.deepEqual(ch01Ids, [...CH01_GUIDED_IDS, CAPSTONE_ID]);
  });
});

describe('CAPSTONE prerequisite gating, staff override & cross-chapter unlock', () => {
  it('locks ch01-capstone until all 5 Chapter 1 guided prerequisites are solved and supports staff override', async () => {
    const s1 = await login('s1');
    const s2 = await login('s2');
    const staff = await login('t1');

    // Fresh learner sees ch01-capstone and later chapter lab as locked.
    const listBefore = await s1.get('/api/labs');
    assert.equal(listBefore.status, 200);
    const itemsBefore = listBefore.json() as Array<{
      id: string;
      mode: string;
      locked: boolean;
      tags: string[];
      class?: string;
    }>;
    const capItem = itemsBefore.find((x) => x.id === CAPSTONE_ID);
    const ch05Item = itemsBefore.find((x) => x.id === LATER_CHAPTER_LAB);
    assert.ok(capItem);
    assert.ok(ch05Item);
    assert.equal(capItem.locked, true);
    assert.equal(ch05Item.locked, true);

    // Capstone summary hides class and exposes zero tags even while locked.
    assert.equal('class' in capItem, false, 'capstone list item must omit class');
    assert.deepEqual(capItem.tags, []);

    // Direct access to locked capstone returns 403 lab_locked with all 5 prerequisites listed.
    const lockedDetail = await s1.get(`/api/labs/${CAPSTONE_ID}`);
    assert.equal(lockedDetail.status, 403);
    const lockedBody = lockedDetail.json() as {
      code: string;
      requiredPrerequisites?: Array<{ id: string }>;
    };
    assert.equal(lockedBody.code, 'lab_locked');
    assert.deepEqual(
      (lockedBody.requiredPrerequisites ?? []).map((p) => p.id),
      [...CH01_GUIDED_IDS],
    );

    // Staff automatically bypasses prerequisite and chapter locks.
    const staffDetail = await staff.get(`/api/labs/${CAPSTONE_ID}`);
    assert.equal(staffDetail.status, 200);

    // Staff can grant a temporary unlock override for learner s2 without affecting s1.
    const grantRes = await staff.post(`/api/admin/labs/${CAPSTONE_ID}/unlock-override`, {
      uid: 'u_s2',
      unlocked: true,
    });
    assert.equal(grantRes.status, 200);
    assert.deepEqual(grantRes.json(), { uid: 'u_s2', labId: CAPSTONE_ID, unlocked: true });

    const s2Detail = await s2.get(`/api/labs/${CAPSTONE_ID}`);
    assert.equal(s2Detail.status, 200);
    const s1StillLocked = await s1.get(`/api/labs/${CAPSTONE_ID}`);
    assert.equal(s1StillLocked.status, 403);

    // Revoking override re-locks s2 immediately.
    const revokeRes = await staff.post(`/api/admin/labs/${CAPSTONE_ID}/unlock-override`, {
      uid: 'u_s2',
      unlocked: false,
    });
    assert.equal(revokeRes.status, 200);
    assert.equal((await s2.get(`/api/labs/${CAPSTONE_ID}`)).status, 403);

    // Audit log captured staff unlock override actions.
    const auditLogs = (await store.listAuditLogs?.(50))?.filter(
      (entry) => entry.action === 'admin_capstone_unlock_override',
    );
    assert.ok((auditLogs?.length ?? 0) >= 2);
  });
});

describe('CAPSTONE zero-tags, zero-class, zero-hints & numeric step counter (0/3 -> 3/3)', () => {
  it('omits class/tags/hints, enforces numeric-only steps with anti-spoofing, and unlocks writeup & next chapter on solve', async () => {
    const s1 = await login('s1');
    await store.saveEntitlement({
      uid: 'u_s1',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: Date.now(),
    });

    // Solve all 5 Chapter 1 guided prerequisites for s1.
    for (const labId of CH01_GUIDED_IDS) {
      const flag = flagFor(labSecret(MASTER, labId), 'u_s1');
      const sub = await s1.post(`/api/labs/${labId}/submit`, { flag });
      assert.equal(sub.status, 200);
      assert.equal((sub.json() as { correct: boolean; solved: boolean }).solved, true);
    }

    // Capstone is now unlocked for s1, while Chapter 5 remains locked until capstone is solved.
    const detailRes = await s1.get(`/api/labs/${CAPSTONE_ID}`);
    assert.equal(detailRes.status, 200);
    const detail = detailRes.json() as Record<string, unknown>;
    assert.equal(detail.id, CAPSTONE_ID);
    assert.equal(detail.mode, 'capstone');
    assert.equal('class' in detail, false, 'capstone detail must omit class');
    assert.deepEqual(detail.tags, []);
    assert.equal(detail.unlockedHintLevel, -1);

    const ch05Locked = await s1.get(`/api/labs/${LATER_CHAPTER_LAB}`);
    assert.equal(ch05Locked.status, 403);
    assert.equal((ch05Locked.json() as { code: string }).code, 'lab_locked');

    // Zero guided hints enforced across GET /hints, GET/POST /hints/0..3, and GET /writeup before solve.
    const hintsRes = await s1.get(`/api/labs/${CAPSTONE_ID}/hints`);
    assert.equal(hintsRes.status, 200);
    assert.deepEqual(hintsRes.json(), { capstone: true, level: -1, levels: [] });

    for (const lv of [0, 1, 2, 3]) {
      const rGet = await s1.get(`/api/labs/${CAPSTONE_ID}/hints/${lv}`);
      assert.equal(rGet.status, 403);
      assert.equal((rGet.json() as { code: string }).code, 'capstone_no_hints');

      const rPost = await s1.post(`/api/labs/${CAPSTONE_ID}/hints/${lv}`, {});
      assert.equal(rPost.status, 403);
      assert.equal((rPost.json() as { code: string }).code, 'capstone_no_hints');
    }

    const writeupLocked = await s1.get(`/api/labs/${CAPSTONE_ID}/writeup`);
    assert.equal(writeupLocked.status, 403);
    assert.equal((writeupLocked.json() as { code: string }).code, 'writeup_locked');

    const l4Locked = await s1.post(`/api/labs/${CAPSTONE_ID}/hints/4`, {});
    assert.equal(l4Locked.status, 403);
    assert.equal((l4Locked.json() as { code: string }).code, 'writeup_locked');

    // Initial step counter returns numeric-only keys (0/0 before first signal).
    const steps0 = await s1.get(`/api/labs/${CAPSTONE_ID}/steps`);
    assert.equal(steps0.status, 200);
    assert.deepEqual(Object.keys(steps0.json() as Record<string, unknown>).sort(), [
      'completedCount',
      'labId',
      'totalSteps',
    ]);
    assert.deepEqual(steps0.json(), { labId: CAPSTONE_ID, completedCount: 0, totalSteps: 0 });

    // Spoofing /api/internal/capstone-step without X-Internal-Key or with wrong key fails.
    const spoofMissing = await fetch(`${base}/api/internal/capstone-step`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ uid: 'u_s1', labId: CAPSTONE_ID, stepIndex: 0, totalSteps: 3 }),
    });
    assert.equal(spoofMissing.status, 401);

    const spoofWrong = await fetch(`${base}/api/internal/capstone-step`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: 'wrong-internal-key',
      },
      body: JSON.stringify({ uid: 'u_s1', labId: CAPSTONE_ID, stepIndex: 0, totalSteps: 3 }),
    });
    assert.equal(spoofWrong.status, 403);

    // Server-to-server step reporting advances 1/3 -> deduplicates duplicate step 0 -> 2/3 -> 3/3.
    const postStep = async (stepIndex: number) =>
      fetch(`${base}/api/internal/capstone-step`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
        },
        body: JSON.stringify({ uid: 'u_s1', labId: CAPSTONE_ID, stepIndex, totalSteps: 3 }),
      });

    const step1Res = await postStep(0);
    assert.equal(step1Res.status, 200);
    assert.equal(((await step1Res.json()) as { completedCount: number }).completedCount, 1);

    // Duplicate step 0 must not increment completedCount.
    const step1Dup = await postStep(0);
    assert.equal(step1Dup.status, 200);
    const step1DupBody = (await step1Dup.json()) as {
      completedCount: number;
      recorded: boolean;
      duplicate: boolean;
    };
    assert.equal(step1DupBody.completedCount, 1);
    assert.equal(step1DupBody.recorded, false);
    assert.equal(step1DupBody.duplicate, true);

    assert.equal((await postStep(1)).status, 200);
    assert.equal((await postStep(2)).status, 200);

    const steps3 = await s1.get(`/api/labs/${CAPSTONE_ID}/steps`);
    assert.equal(steps3.status, 200);
    assert.deepEqual(steps3.json(), { labId: CAPSTONE_ID, completedCount: 3, totalSteps: 3 });

    // Completing steps 3/3 must NOT mark the capstone solved until a valid flag is submitted.
    assert.equal((await store.getProgress('u_s1', CAPSTONE_ID)).solvedAt, undefined);

    // Submit the valid per-user capstone flag.
    const capFlag = flagFor(labSecret(MASTER, CAPSTONE_ID), 'u_s1');
    const solveRes = await s1.post(`/api/labs/${CAPSTONE_ID}/submit`, { flag: capFlag });
    assert.equal(solveRes.status, 200);
    assert.deepEqual(solveRes.json(), { correct: true, solved: true });

    // Official post-solve writeup & L4 unlock now succeed.
    const writeupRes = await s1.get(`/api/labs/${CAPSTONE_ID}/writeup`);
    assert.equal(writeupRes.status, 200);
    const writeupBody = writeupRes.json() as { labId: string; writeup: string };
    assert.equal(writeupBody.labId, CAPSTONE_ID);
    assert.ok(writeupBody.writeup.includes('Stage 1') && writeupBody.writeup.includes('Stage 3'));

    const l4Res = await s1.post(`/api/labs/${CAPSTONE_ID}/hints/4`, {});
    assert.equal(l4Res.status, 200);
    assert.ok(((l4Res.json() as { text: string }).text ?? '').length > 100);

    // Later chapter lab (ch05-api-docs) unlocks after solving ch01-capstone.
    const ch05Unlocked = await s1.get(`/api/labs/${LATER_CHAPTER_LAB}`);
    assert.equal(ch05Unlocked.status, 200);

    // Analytics awards Capstone Completion Certificate & capstone-champion badge.
    const analyticsRes = await s1.get('/api/me/analytics');
    assert.equal(analyticsRes.status, 200);
    const analytics = analyticsRes.json() as {
      certificates: Array<{ pathId: string }>;
      badges: Array<{ id: string; unlocked: boolean }>;
    };
    assert.ok(
      analytics.certificates.some((c) => c.pathId === `capstone-${CAPSTONE_ID}`),
      'capstone completion certificate must be auto-issued',
    );
    const capBadge = analytics.badges.find((b) => b.id === 'capstone-champion');
    assert.equal(capBadge?.unlocked, true);
  });
});
