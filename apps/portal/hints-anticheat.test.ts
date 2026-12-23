import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { LabSpec } from '@try2at/lab-contract';
import {
  deriveApiKey,
  deriveHiddenAdminEndpoint,
  deriveInternalPath,
  deriveVictimRecordId,
  flagFor,
  labSecret,
} from '../../core/crypto.ts';
import { lintHintsContent, noteIsValid, unlockedLevel, validateNote } from '../../core/hints.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { MemoryStore, type UserSession } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import {
  NEUTRAL_SIGNAL_SUMMARIES,
  detectIdenticalWrongSequence,
  detectSharedSessionAccounts,
  evaluateSolveVelocity,
  evaluateSubmissionBurst,
  isNeutralWording,
} from './anti-cheat.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { scoreSolve } from './ranking.ts';

const MASTER = 'test-master-secret-hints-anticheat-0000';
const LAB = 'ch01-orders-idor';
const OTHER_LAB = 'ch01-admin-access';

const baseEnv = {
  MASTER_SECRET: MASTER,
  ALLOW_UNVERIFIED: '1',
  LAB_PROGRESSION: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An,b:u_b:Bình,c:u_c:Chi,d:u_d:Dũng,t:u_t:Thầy:staff',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

async function loginAs(base: string, code: string) {
  const c = new Client(base);
  const r = await c.post('/api/login', { code });
  assert.equal(r.status, 200);
  return c;
}

describe('HNT-002..003 / HNT-045..047: hints.md parser & anti-spoiler linter', () => {
  it('flags missing levels and exploit payloads in L0..L3 while passing all live labs', () => {
    const missingIssues = lintHintsContent('## L0\nTheory\n## L1\nArea\n', 'demo-lab');
    const missingLevels = missingIssues
      .filter((i) => i.code === 'missing_level')
      .map((i) => i.level);
    assert.deepEqual(missingLevels, ['L2', 'L3', 'L4']);

    const payloadIssues = lintHintsContent(
      [
        '## L0\nSQL injection theory',
        '## L1\nInspect search bar',
        '## L2\nWhat happens when you send a single quote?',
        "## L3\nTry injecting ' OR 1=1-- to dump users",
        '## L4\nFull remediation guide',
      ].join('\n'),
      'demo-sqli',
    );
    assert.ok(payloadIssues.some((i) => i.severity === 'error' && i.code === 'spoiler_payload'));

    // All real labs must pass lint with zero errors (capstone labs enforce zero guided L1..L4 hints)
    for (const id of listLabIds()) {
      const spec = loadLab(id);
      const raw = readFileSync(join(spec.dir, spec.hints), 'utf8');
      if (spec.mode === 'capstone') {
        assert.equal(
          /^##\s+L[1-4]\b/im.test(raw),
          false,
          `Capstone lab ${id} hints.md must not include guided L1..L4 hints`,
        );
        continue;
      }
      const errors = lintHintsContent(raw, id).filter((i) => i.severity === 'error');
      assert.deepEqual(errors, [], `Lab ${id} hints.md must have zero lint errors`);
    }
  });
});

describe('HNT-026..029: anti-spam reflection note validation', () => {
  it('rejects single-char spam, repeated patterns, duplicate lines, too-short, and >16KB', () => {
    assert.equal(validateNote('').code, 'empty');
    assert.equal(validateNote('short note').code, 'too_short');
    assert.equal(validateNote('a'.repeat(180)).code, 'repetitive_spam');
    assert.equal(validateNote('12'.repeat(80)).code, 'repetitive_spam');
    assert.equal(validateNote('aaaa\nbbbb\ncccc').code, 'repetitive_spam');
    assert.equal(
      validateNote('tested order endpoint\ntested order endpoint\ntested order endpoint').code,
      'repetitive_spam',
    );
    assert.equal(validateNote('x '.repeat(90)).code, 'repetitive_spam');
    assert.equal(validateNote('word '.repeat(4000)).code, 'too_large');
  });

  it('accepts >=3 distinct meaningful lines OR >=120-char diverse reflection', () => {
    assert.equal(
      noteIsValid(
        'Observed /api/orders returns sequential ids\nTested /api/orders/1002\nHypothesis: missing ownership check',
      ),
      true,
    );
    const singleParagraph =
      'I signed in as alice on MiniMart and inspected the network requests in DevTools. The /api/orders endpoint returns my order IDs with a noticeable gap, so I tested requesting an adjacent numeric identifier and received an unexpected HTTP 200 response.';
    assert.ok(singleParagraph.length >= 120);
    assert.equal(validateNote(singleParagraph).valid, true);
  });
});

describe('HNT & CHT end-to-end portal workflows', () => {
  let srv: Server;
  let base: string;
  let store: MemoryStore;

  before(() => {
    store = new MemoryStore();
    srv = createApp(loadConfig(baseEnv), store).listen(0);
    base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
  });

  after(() => srv.close());

  it('HNT-015..030: strict locked-hint omission, anti-spam note rejection, revision history, and L3/L4 gating', async () => {
    const a = await loginAs(base, 'a');

    // Locked levels MUST NOT leak text, content, length, or hash
    const initial = (await a.get(`/api/labs/${LAB}/hints`)).json();
    assert.equal(initial.capstone, false);
    assert.equal(initial.level, 1);
    for (const lv of [2, 3, 4]) {
      const item = initial.levels[lv];
      assert.equal(item.unlocked, false);
      assert.equal(item.text, undefined);
      assert.equal(item.content, undefined);
      assert.equal(item.length, undefined);
      assert.equal(item.hash, undefined);
      assert.ok(item.condition?.need);

      // Direct GET and POST to locked hint levels must return 403 hint_locked with no leaked hint text
      const getLocked = await a.get(`/api/labs/${LAB}/hints/${lv}`);
      assert.equal(getLocked.status, 403);
      assert.equal(getLocked.json().code, 'hint_locked');
      assert.equal(getLocked.json().text, undefined);

      const postLocked = await a.post(`/api/labs/${LAB}/hints/${lv}`, {});
      assert.equal(postLocked.status, 403);
      assert.equal(postLocked.json().code, 'hint_locked');
      assert.equal(postLocked.json().text, undefined);
    }

    // Writeup locked before solve & before 7 days
    const wuLocked = await a.get(`/api/labs/${LAB}/writeup`);
    assert.equal(wuLocked.status, 403);
    assert.equal(wuLocked.json().code, 'writeup_locked');
    assert.equal(wuLocked.json().writeup, undefined);

    // Trigger L2 via 5 wrong submits
    for (let i = 0; i < 5; i++) {
      assert.equal((await a.post(`/api/labs/${LAB}/submit`, { flag: `wrong_${i}` })).status, 200);
    }
    const atL2 = (await a.get(`/api/labs/${LAB}/hints`)).json();
    assert.equal(atL2.level, 2);
    assert.equal(atL2.levels[2].unlocked, true);
    assert.equal(atL2.levels[3].unlocked, false);

    // Spam notes MUST be rejected as invalid and MUST NOT unlock L3
    const spam1 = await a.post(`/api/labs/${LAB}/notes`, { text: 'a'.repeat(160) });
    assert.equal(spam1.status, 200);
    assert.equal(spam1.json().valid, false);
    assert.equal(spam1.json().code, 'repetitive_spam');

    const spam2 = await a.post(`/api/labs/${LAB}/notes`, {
      text: 'same line copied\nsame line copied\nsame line copied',
    });
    assert.equal(spam2.json().valid, false);
    assert.equal(spam2.json().code, 'repetitive_spam');
    assert.equal((await a.post(`/api/labs/${LAB}/hints/3`, {})).status, 403);

    // Edit the saved note via PATCH -> preserves revision history & unlocks L3 once valid!
    const noteId = spam2.json().id as string;
    assert.ok(noteId);
    const edited = await a.patch(`/api/labs/${LAB}/notes/${noteId}`, {
      text: 'Observed sequential order IDs for alice\nTested adjacent numeric order ID in /api/orders\nServer returned another user order without 403',
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.json().valid, true);
    assert.equal(edited.json().revisions.length, 2);
    assert.match(edited.json().revisions[0].text, /same line copied/);
    assert.match(edited.json().revisions[1].text, /Observed sequential order IDs/);

    // L3 is now unlocked on server and retrievable
    const l3 = await a.post(`/api/labs/${LAB}/hints/3`, {});
    assert.equal(l3.status, 200);
    assert.equal(l3.json().unlocked, true);
    assert.ok(typeof l3.json().text === 'string' && l3.json().text.length > 10);

    // Stored notes list preserves revision history & timestamps
    const notesList = (await a.get(`/api/labs/${LAB}/notes`)).json();
    const updatedNote = notesList.find((n: { id: string }) => n.id === noteId);
    assert.ok(updatedNote);
    assert.equal(updatedNote.valid, true);
    assert.equal(updatedNote.revisions.length, 2);
    assert.ok(updatedNote.createdAt > 0 && updatedNote.updatedAt >= updatedNote.createdAt);

    // Simulate 7 days elapsed since firstOpenAt -> L4 writeup unlocks even without solving
    const curProg = await store.getProgress('u_a', LAB);
    await store.putProgress('u_a', LAB, {
      ...curProg,
      firstOpenAt: Date.now() - 7 * 86400_000 - 5000,
    });
    const wu7d = await a.get(`/api/labs/${LAB}/writeup`);
    assert.equal(wu7d.status, 200);
    const wuText = wu7d.json().writeup as string;
    assert.ok(typeof wuText === 'string' && wuText.length > 200);
    assert.ok(wuText.includes('CWE-639') && wuText.includes('Remediation Checklist'));
  });

  it('HNT-034..037: staff hint analytics computes avgHintLevel, l3Rate, and high-L3 alerts', async () => {
    const t = await loginAs(base, 't');
    const a = await loginAs(base, 'a');
    assert.equal((await a.get('/api/admin/hints-analytics')).status, 403);

    const analytics = await t.get('/api/admin/hints-analytics?threshold=0.5');
    assert.equal(analytics.status, 200);
    const body = analytics.json();
    const row = body.labs.find((x: { labId: string }) => x.labId === LAB);
    assert.ok(row);
    assert.ok(row.startedCount >= 1);
    assert.ok(row.l3Count >= 1);
    assert.ok(row.l3Rate >= 0.5);
    assert.equal(row.highL3Alert, true);
    assert.ok(body.alerts.some((al: { labId: string }) => al.labId === LAB));
  });

  it('HNT-042..044 / CHT-029..030: community writeup submission & staff moderation', async () => {
    const b = await loginAs(base, 'b');
    const c = await loginAs(base, 'c');
    const t = await loginAs(base, 't');

    // Unsolved learner cannot submit a community writeup
    const deny = await b.post(`/api/labs/${LAB}/community-writeups`, {
      title: 'My writeup',
      content: 'This is a detailed explanation of how I explored the storefront orders endpoint.',
    });
    assert.equal(deny.status, 403);
    assert.equal(deny.json().code, 'solve_required');

    // Solve as u_b, then submit writeup -> starts as pending
    const flagB = flagFor(labSecret(MASTER, LAB), 'u_b');
    assert.equal((await b.post(`/api/labs/${LAB}/submit`, { flag: flagB })).json().correct, true);
    const created = await b.post(`/api/labs/${LAB}/community-writeups`, {
      title: 'IDOR walkthrough on MiniMart',
      content:
        'Context: inspected /api/orders as alice, noticed sequential IDs, confirmed missing ownership check, and verified fix.',
    });
    assert.equal(created.status, 201);
    assert.equal(created.json().status, 'pending');
    const wuId = created.json().id as string;

    // Peer u_c MUST NOT see unapproved writeup yet
    const beforeApprove = (await c.get(`/api/labs/${LAB}/community-writeups`)).json();
    assert.equal(
      beforeApprove.some((w: { id: string }) => w.id === wuId),
      false,
    );

    // Student cannot moderate writeups
    assert.equal(
      (await c.patch(`/api/admin/writeups/${wuId}`, { status: 'approved' })).status,
      403,
    );

    // Staff approves -> now visible to peers and recorded in audit logs
    const approved = await t.patch(`/api/admin/writeups/${wuId}`, {
      status: 'approved',
      reviewNote: 'Clear reasoning and remediation section.',
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.json().status, 'approved');

    const afterApprove = (await c.get(`/api/labs/${LAB}/community-writeups`)).json();
    assert.equal(
      afterApprove.some((w: { id: string }) => w.id === wuId),
      true,
    );
  });

  it('CHT-012..020 / CHT-032..037: silent cross-user/cross-lab detection, velocity anomaly, signal aggregation & staff resolution', async () => {
    store.d.rate = {};
    const c = await loginAs(base, 'c');
    const d = await loginAs(base, 'd');
    const t = await loginAs(base, 't');

    // 1. Cross-lab flag detection (CHT-013 / CHT-037): u_c submits own flag from OTHER_LAB into LAB
    const cOtherLabFlag = flagFor(labSecret(MASTER, OTHER_LAB), 'u_c');
    const crossLabRes = await c.post(`/api/labs/${LAB}/submit`, { flag: cOtherLabFlag });
    assert.equal(crossLabRes.status, 200);
    assert.deepEqual(crossLabRes.json(), { correct: false, solved: false });
    const cSubs = await store.listSubmissions({ uid: 'u_c', labId: LAB });
    assert.equal(cSubs[0].mismatchReason, 'wrong_lab');
    assert.equal(cSubs[0].matchedLabId, OTHER_LAB);

    // 2. Cross-user flag detection (CHT-012 / CHT-014 / CHT-015 / CHT-036): u_c submits u_b's flag silently
    const flagB = flagFor(labSecret(MASTER, LAB), 'u_b');
    const crossUserRes = await c.post(`/api/labs/${LAB}/submit`, { flag: flagB });
    assert.equal(crossUserRes.status, 200);
    assert.deepEqual(crossUserRes.json(), { correct: false, solved: false });

    // CHT-033: Learner account MUST NOT be auto-banned or disabled
    const userC = await store.getUser('u_c');
    assert.equal(Boolean(userC?.disabled), false);

    // 3. CHT-019 / CHT-020: Identical wrong sequence of 3 attempts across u_b and u_c consolidates into ONE pending review item!
    for (const bad of ['wrong-attempt-seq-1', 'wrong-attempt-seq-2', 'wrong-attempt-seq-3']) {
      await store.addSubmission({
        uid: 'u_b',
        labId: LAB,
        value: bad,
        correct: false,
        ts: Date.now() - 5000,
      });
      await c.post(`/api/labs/${LAB}/submit`, { flag: bad });
    }

    // 4. Velocity / impossible-speed anomaly (CHT-016 / CHT-017): u_d opens OTHER_LAB and solves in <10s with 0 activeMinutes
    await store.saveEntitlement({
      uid: 'u_d',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: Date.now(),
    });
    await d.post(`/api/labs/${OTHER_LAB}/open`, {});
    const flagDOther = flagFor(labSecret(MASTER, OTHER_LAB), 'u_d');
    const fastSolveRes = await d.post(`/api/labs/${OTHER_LAB}/submit`, { flag: flagDOther });
    assert.equal(fastSolveRes.status, 200);
    assert.deepEqual(fastSolveRes.json(), { correct: true, solved: true }); // NEVER blocks solve!
    assert.equal(Boolean((await store.getUser('u_d'))?.disabled), false);

    // 5. Staff-only access enforcement
    assert.equal((await c.get('/api/admin/suspicious')).status, 403);
    assert.equal((await c.get('/api/staff/reviews')).status, 403);
    assert.equal((await c.get('/api/admin/anti-cheat/signals')).status, 403);

    const queue = (await t.get('/api/admin/suspicious')).json();
    const cReview = queue.find(
      (r: { uid: string; labId: string }) => r.uid === 'u_c' && r.labId === LAB,
    );
    const dReview = queue.find(
      (r: { uid: string; labId: string }) => r.uid === 'u_d' && r.labId === OTHER_LAB,
    );

    assert.ok(cReview && cReview.id, 'u_c cross-user flag review must exist');
    assert.equal(cReview.ownerUid, 'u_b');
    assert.equal(cReview.signalType, 'cross_user_flag');
    assert.equal(cReview.summary, NEUTRAL_SIGNAL_SUMMARIES.cross_user_flag);
    assert.ok(isNeutralWording(cReview.summary));
    // Consolidated multiple signals (cross_user_flag + identical_wrong_sequence) into ONE review row!
    assert.equal(
      queue.filter((r: { uid: string; labId: string }) => r.uid === 'u_c' && r.labId === LAB)
        .length,
      1,
    );
    assert.ok(cReview.signals.length >= 2);

    assert.ok(dReview && dReview.id, 'u_d impossible-speed review signal must be queued');
    assert.ok(dReview.signalType === 'zero_activity_solve' || dReview.signalType === 'fast_solve');
    assert.ok(isNeutralWording(dReview.summary));

    // 6. Staff resolution workflow via PATCH /api/admin/suspicious/:id AND POST /api/staff/reviews/:id/resolve
    assert.equal(
      (await c.patch(`/api/admin/suspicious/${cReview.id}`, { status: 'dismissed' })).status,
      403,
    );
    const homeBefore = (await t.get('/api/home')).json();
    assert.ok(homeBefore.pendingReviews >= 2);

    const resolved1 = await t.patch(`/api/admin/suspicious/${cReview.id}`, {
      status: 'reviewed',
      resolutionNote: 'Spoke with learners; verified accidental paste on shared desk.',
    });
    assert.equal(resolved1.status, 200);
    assert.equal(resolved1.json().status, 'reviewed');
    assert.equal(resolved1.json().resolvedBy, 'u_t');
    assert.ok(resolved1.json().resolvedAt > 0);
    assert.match(resolved1.json().resolutionNote, /verified accidental paste/);

    const resolved2 = await t.post(`/api/staff/reviews/${dReview.id}/resolve`, {
      status: 'dismissed',
      resolutionNote: 'Learner has prior experience with robots.txt checks.',
    });
    assert.equal(resolved2.status, 200);
    assert.equal(resolved2.json().status, 'dismissed');
    assert.equal(resolved2.json().resolvedBy, 'u_t');

    const homeAfter = (await t.get('/api/home')).json();
    assert.equal(homeAfter.pendingReviews, homeBefore.pendingReviews - 2);

    // Audit trail must include review_resolved entries
    const auditRes = await t.get('/api/admin/audit-logs');
    assert.equal(auditRes.status, 200);
    const resolveLogs = auditRes
      .json()
      .items.filter((e: { action: string }) => e.action === 'review_resolved');
    assert.ok(resolveLogs.length >= 2);
  });

  it('CHT-007 / CHT-008 / CHT-011 / CHT-038: per-user rate limit (10/5m) never throttles classmates on same IP', async () => {
    store.d.rate = {};
    const a = await loginAs(base, 'a');
    const b = await loginAs(base, 'b');
    for (const uid of ['u_a', 'u_b']) {
      await store.saveEntitlement({
        uid,
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
        updatedAt: Date.now(),
      });
    }

    for (let i = 0; i < 10; i++) {
      const r = await a.post(`/api/labs/${OTHER_LAB}/submit`, { flag: `guess_${i}` });
      assert.equal(r.status, 200);
    }
    const blocked = await a.post(`/api/labs/${OTHER_LAB}/submit`, { flag: 'guess_11' });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get('retry-after'));

    // Classmate u_b on the exact same localhost IP is completely unaffected!
    const bRes = await b.post(`/api/labs/${OTHER_LAB}/submit`, { flag: 'b_guess_1' });
    assert.equal(bRes.status, 200);

    // Note rate limit (20 per 5 min)
    for (let i = 0; i < 20; i++) {
      assert.equal(
        (await b.post(`/api/labs/${OTHER_LAB}/notes`, { text: `Note draft ${i}` })).status,
        200,
      );
    }
    assert.equal((await b.post(`/api/labs/${OTHER_LAB}/notes`, { text: 'Note 21' })).status, 429);
  });

  it('supports early L2 hint unlock with transparent XP trade-off on guided labs only (rejects L3/L4)', async () => {
    store.d.rate = {};
    const d = await loginAs(base, 'd');

    // Initially u_d has level 1 on LAB (0 activeMinutes, 0 wrongSubmits)
    const before = (await d.get(`/api/labs/${LAB}/hints`)).json();
    assert.equal(before.level, 1);
    assert.equal(before.levels[2].unlocked, false);

    // Early unlock on L3 must still be rejected with 403 hint_locked
    const earlyL3 = await d.post(`/api/labs/${LAB}/hints`, { level: 3, earlyUnlock: true });
    assert.equal(earlyL3.status, 403);
    assert.equal(earlyL3.json().code, 'hint_locked');

    // Early unlock on L2 via POST /api/labs/:id/hints { earlyUnlock: true } unlocks L2 immediately
    const earlyL2 = await d.post(`/api/labs/${LAB}/hints`, { earlyUnlock: true });
    assert.equal(earlyL2.status, 200);
    assert.equal(earlyL2.json().level, 2);
    assert.equal(earlyL2.json().unlocked, true);
    assert.equal(earlyL2.json().earlyUnlock, true);
    assert.ok(typeof earlyL2.json().text === 'string' && earlyL2.json().text.length > 5);

    // Persisted progress reflects earlyL2Unlocked and subsequent GET /hints shows L2 unlocked
    const prog = await store.getProgress('u_d', LAB);
    assert.equal(prog.earlyL2Unlocked, true);
    const after = (await d.get(`/api/labs/${LAB}/hints`)).json();
    assert.equal(after.level, 2);
    assert.equal(after.levels[2].unlocked, true);

    // XP trade-off reduces basePoints cleanly when earlyL2Unlocked is true
    const normalScore = scoreSolve({
      difficulty: 'apprentice',
      wrongSubmits: 0,
      activeMinutes: 5,
      isFirstBlood: false,
      earlyL2Unlocked: false,
    });
    const earlyScore = scoreSolve({
      difficulty: 'apprentice',
      wrongSubmits: 0,
      activeMinutes: 5,
      isFirstBlood: false,
      earlyL2Unlocked: true,
    });
    assert.ok(earlyScore.basePoints < normalScore.basePoints);
    assert.equal(earlyScore.basePoints, 80);
  });
});

describe('HNT-023 / HNT-040 / HNT-044 / CHT-028 / CHT-030: Capstone zero-hints & locked chapter gating', () => {
  let capSrv: Server;
  let capBase: string;
  let capStore: MemoryStore;

  before(() => {
    const baseSpec = loadLab(LAB);
    const cap1: LabSpec = {
      ...baseSpec,
      id: 'ch01-capstone-zero-hints',
      chapter: 1,
      mode: 'capstone',
      class: 'A',
      tags: ['idor', 'secret-tag'],
    };
    const ch2: LabSpec = {
      ...baseSpec,
      id: 'ch02-next-chapter',
      chapter: 2,
      mode: 'guided',
      class: 'A',
      tags: ['auth'],
    };
    capStore = new MemoryStore();
    capSrv = createApp(loadConfig(baseEnv), capStore, undefined, {
      catalogOverride: () => [cap1, ch2],
    }).listen(0);
    capBase = `http://127.0.0.1:${(capSrv.address() as { port: number }).port}`;
  });

  after(() => capSrv.close());

  it('enforces strict capstone zero-hints, hides tags/class, blocks 7d writeup, and gates chapter 2 writeup', async () => {
    const a = await loginAs(capBase, 'a');
    const b = await loginAs(capBase, 'b');

    // Capstone detail MUST NOT leak tags, class, or hints
    const detail = (await a.get('/api/labs/ch01-capstone-zero-hints')).json();
    assert.deepEqual(detail.tags, []);
    assert.equal(detail.class, undefined);
    assert.equal(detail.unlockedHintLevel, -1);

    // Hints endpoint returns empty disabled payload
    const hints = (await a.get('/api/labs/ch01-capstone-zero-hints/hints')).json();
    assert.deepEqual(hints, { capstone: true, level: -1, levels: [] });

    // Direct L0..L3 requests return 403 capstone_no_hints (even with earlyUnlock: true)
    for (const lv of [0, 1, 2, 3]) {
      const r = await a.post(`/api/labs/ch01-capstone-zero-hints/hints/${lv}`, {
        earlyUnlock: true,
      });
      assert.equal(r.status, 403);
      assert.equal(r.json().code, 'capstone_no_hints');
    }
    const earlyCap = await a.post('/api/labs/ch01-capstone-zero-hints/hints', {
      earlyUnlock: true,
    });
    assert.equal(earlyCap.status, 403);
    assert.equal(earlyCap.json().code, 'capstone_no_hints');

    // Even after 14 days elapsed, unsolved capstone writeup stays locked (403 writeup_locked)!
    await capStore.putProgress('u_a', 'ch01-capstone-zero-hints', {
      firstOpenAt: Date.now() - 14 * 86400_000,
      activeMinutes: 60,
      wrongSubmits: 10,
    });
    assert.equal((await a.get('/api/labs/ch01-capstone-zero-hints/writeup')).status, 403);
    assert.equal((await a.post('/api/labs/ch01-capstone-zero-hints/hints/4', {})).status, 403);

    // Locked chapter 2 lab writeup returns 403 lab_locked (HNT-040 / CHT-028)
    const ch2Writeup = await a.get('/api/labs/ch02-next-chapter/writeup');
    assert.equal(ch2Writeup.status, 403);
    assert.equal(ch2Writeup.json().code, 'lab_locked');

    // Solve capstone as u_a -> u_a can read L4 writeup & submit community writeup, while unsolved u_b is blocked from community writeups!
    const capFlagA = flagFor(labSecret(MASTER, 'ch01-capstone-zero-hints'), 'u_a');
    assert.equal(
      (await a.post('/api/labs/ch01-capstone-zero-hints/submit', { flag: capFlagA })).json()
        .correct,
      true,
    );
    assert.equal((await a.get('/api/labs/ch01-capstone-zero-hints/writeup')).status, 200);
    assert.equal((await a.post('/api/labs/ch01-capstone-zero-hints/hints/4', {})).status, 200);

    // Unsolved u_b MUST NOT access capstone community writeups (HNT-044 / CHT-030)
    const bCapComm = await b.get('/api/labs/ch01-capstone-zero-hints/community-writeups');
    assert.equal(bCapComm.status, 403);
    assert.equal(bCapComm.json().code, 'writeup_locked');
  });
});

describe('CHT-016..024 / CHT-034 / CHT-039..040: anti-cheat unit signals, neutral wording & per-uid target isolation', () => {
  it('all neutral summaries contain zero accusatory language', () => {
    for (const [type, text] of Object.entries(NEUTRAL_SIGNAL_SUMMARIES)) {
      assert.equal(isNeutralWording(text), true, `Signal ${type} must use neutral wording`);
    }
    assert.equal(isNeutralWording('User is a cheater and auto-banned'), false);
    assert.equal(isNeutralWording('Flag match across accounts — needs verification'), true);
  });

  it('empirical median velocity, submission burst, identical wrong sequence, and shared session detection work accurately', () => {
    const now = 1_700_000_500_000;
    // Empirical median = 300s (5 min) -> 20% = 60s -> solving in 25s triggers fast_solve!
    const empSignals = evaluateSolveVelocity({
      uid: 'u_fast',
      labId: LAB,
      progress: { firstOpenAt: now - 25_000, activeMinutes: 1, wrongSubmits: 0 },
      labSolveDurationsMs: [240_000, 300_000, 360_000],
      now,
    });
    assert.ok(empSignals.some((s) => s.type === 'fast_solve'));

    // Normal solve in 280s does NOT trigger any anomaly
    const normalSignals = evaluateSolveVelocity({
      uid: 'u_norm',
      labId: LAB,
      progress: { firstOpenAt: now - 280_000, activeMinutes: 4, wrongSubmits: 1 },
      labSolveDurationsMs: [240_000, 300_000, 360_000],
      now,
    });
    assert.deepEqual(normalSignals, []);

    // Burst submissions: 5 within 10s
    const burst = evaluateSubmissionBurst(
      Array.from({ length: 5 }, (_, i) => ({
        uid: 'u_a',
        labId: LAB,
        value: `w${i}`,
        correct: false,
        ts: now - i * 1000,
      })),
      now,
    );
    assert.ok(burst && burst.type === 'submission_burst');

    // Identical wrong sequence
    const seq = detectIdenticalWrongSequence(
      [
        { uid: 'u_a', labId: LAB, value: 'a1', correct: false, ts: 1 },
        { uid: 'u_a', labId: LAB, value: 'a2', correct: false, ts: 2 },
        { uid: 'u_a', labId: LAB, value: 'a3', correct: false, ts: 3 },
        { uid: 'u_b', labId: LAB, value: 'a1', correct: false, ts: 10 },
        { uid: 'u_b', labId: LAB, value: 'a2', correct: false, ts: 11 },
        { uid: 'u_b', labId: LAB, value: 'a3', correct: false, ts: 12 },
      ],
      'u_b',
      LAB,
    );
    assert.deepEqual(seq, { matchedUid: 'u_a', sequence: ['a1', 'a2', 'a3'] });

    // Shared browser sessions: concurrent within 15m flagged, 2 hours apart NOT flagged
    const sessions: UserSession[] = [
      {
        id: 's1',
        uid: 'u_a',
        ipHash: 'ip1',
        userAgent: 'UA-1',
        createdAt: now,
        lastSeenAt: now,
        revoked: false,
      },
      {
        id: 's2',
        uid: 'u_b',
        ipHash: 'ip1',
        userAgent: 'UA-1',
        createdAt: now + 60_000,
        lastSeenAt: now + 60_000,
        revoked: false,
      },
      {
        id: 's3',
        uid: 'u_c',
        ipHash: 'ip2',
        userAgent: 'UA-2',
        createdAt: now,
        lastSeenAt: now,
        revoked: false,
      },
      {
        id: 's4',
        uid: 'u_d',
        ipHash: 'ip2',
        userAgent: 'UA-2',
        createdAt: now + 7_200_000,
        lastSeenAt: now + 7_200_000,
        revoked: false,
      },
    ];
    const shared = detectSharedSessionAccounts(sessions);
    assert.equal(shared.length, 1);
    assert.deepEqual(shared[0].uids, ['u_a', 'u_b']);
  });

  it('CHT-021..024 / CHT-039..040: uid-derived values and flags differ between learners across every lab', () => {
    for (const labId of listLabIds()) {
      const secret = labSecret(MASTER, labId);
      assert.notEqual(flagFor(secret, 'u_a'), flagFor(secret, 'u_b'));
      assert.notEqual(deriveInternalPath(secret, 'u_a'), deriveInternalPath(secret, 'u_b'));
      assert.notEqual(deriveApiKey(secret, 'u_a'), deriveApiKey(secret, 'u_b'));
      assert.notEqual(deriveVictimRecordId(secret, 'u_a'), deriveVictimRecordId(secret, 'u_b'));
      assert.notEqual(
        deriveHiddenAdminEndpoint(secret, 'u_a'),
        deriveHiddenAdminEndpoint(secret, 'u_b'),
      );
    }

    // Verify unlockedLevel configurable 7-day window works cleanly
    const t0 = 1_700_000_000_000;
    assert.equal(
      unlockedLevel({ firstOpenAt: t0, activeMinutes: 0, wrongSubmits: 0 }, 0, t0 + 6 * 86400_000),
      1,
    );
    assert.equal(
      unlockedLevel({ firstOpenAt: t0, activeMinutes: 0, wrongSubmits: 0 }, 0, t0 + 7 * 86400_000),
      4,
    );
  });
});
