import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { INTERNAL_KEY_HEADER } from '../../core/internal-contract.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { isNeutralWording } from './anti-cheat.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER = 'admin-console-master-secret-0123456789ab';
const INTERNAL_KEY = 'admin-console-internal-key-0123456789';
const LAB_ID = 'ch01-orders-idor';

const env = {
  MASTER_SECRET: MASTER,
  INTERNAL_API_KEY: INTERNAL_KEY,
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'stuA:u_a:An Learner,stuB:u_b:Binh Learner,staff1:u_staff:Instructor One:staff',
  FIREBASE_PROJECT_ID: 'demo-try2at',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;
let store: MemoryStore;

before(() => {
  store = new MemoryStore();
  srv = createApp(loadConfig(env), store, undefined, {
    verifyLab: async () => ({
      ok: true,
      durationMs: 5,
      stages: [
        { stage: 'intended', ok: true },
        { stage: 'negative-isolation', ok: true },
      ],
    }),
  }).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('ADM-001 / ADM-027 / ADM-047 / ADM-050: Security Guardrails, 404 Frontend & Neutral Language', () => {
  it('frontend admin layout and staff page enforce strict notFound() 404 for non-staff and neutral wording', () => {
    const repoRoot = join(import.meta.dirname, '..', '..');
    const adminLayout = readFileSync(join(repoRoot, 'apps/web/app/(app)/admin/layout.tsx'), 'utf8');
    const staffPage = readFileSync(join(repoRoot, 'apps/web/app/(app)/staff/page.tsx'), 'utf8');
    const suspPage = readFileSync(
      join(repoRoot, 'apps/web/app/(app)/admin/suspicious/page.tsx'),
      'utf8',
    );

    // ADM-001: Non-staff receives 404 notFound(), never a leaky 403 notice
    assert.match(adminLayout, /\bnotFound\(\)/);
    assert.doesNotMatch(adminLayout, /chỉ dành cho người đứng lớp/i);
    assert.match(staffPage, /\bnotFound\(\)/);

    // ADM-027: Review queue UI contains zero accusatory terms
    assert.equal(isNeutralWording(suspPage), true);
  });

  it('rejects unauthenticated (401) and student (403) requests across EVERY /api/admin/* endpoint', async () => {
    const anon = new Client(base);
    const stu = new Client(base);
    assert.equal((await stu.post('/api/login', { code: 'stuA' })).status, 200);

    const getEndpoints = [
      '/api/admin/overview',
      '/api/admin/maintenance',
      '/api/admin/labs',
      '/api/admin/instances',
      '/api/admin/users',
      '/api/admin/users/export.csv',
      '/api/admin/users/u_a',
      '/api/admin/users/u_a/export.csv',
      '/api/admin/suspicious',
      '/api/admin/suspicious/rev_missing',
      '/api/admin/anti-cheat/signals',
      '/api/admin/writeups',
      '/api/admin/feedback',
      '/api/admin/audit-logs',
      '/api/admin/stats',
      '/api/admin/invites',
      '/api/admin/hints-history',
      '/api/admin/hints-analytics',
      '/api/admin/health',
      '/api/admin/metrics',
    ];

    for (const ep of getEndpoints) {
      assert.equal((await anon.get(ep)).status, 401, `anon GET ${ep} must be 401`);
      assert.equal((await stu.get(ep)).status, 403, `student GET ${ep} must be 403`);
    }

    const mutations: { method: 'post' | 'patch' | 'delete'; path: string; body?: unknown }[] = [
      { method: 'post', path: '/api/admin/maintenance', body: { enabled: true } },
      { method: 'post', path: '/api/admin/labs/stop-all', body: {} },
      { method: 'patch', path: `/api/admin/labs/${LAB_ID}/publish`, body: { published: false } },
      { method: 'post', path: `/api/admin/labs/${LAB_ID}/verify`, body: {} },
      { method: 'post', path: '/api/admin/instances/inst_1/stop', body: {} },
      { method: 'post', path: '/api/admin/instances/inst_1/extend', body: { minutes: 15 } },
      { method: 'patch', path: '/api/admin/users/u_b/role', body: { role: 'staff' } },
      { method: 'post', path: '/api/admin/users/u_b/disable', body: { disabled: true } },
      { method: 'delete', path: '/api/admin/users/u_b' },
      { method: 'patch', path: '/api/admin/suspicious/rev_1', body: { status: 'reviewed' } },
      { method: 'patch', path: '/api/admin/writeups/wu_1', body: { status: 'approved' } },
      { method: 'patch', path: '/api/admin/feedback/fb_1', body: { resolved: true } },
      { method: 'post', path: '/api/admin/invites', body: { uid: 'u_x', name: 'X' } },
    ];

    for (const m of mutations) {
      const rAnon =
        m.method === 'delete'
          ? await anon.delete(m.path)
          : m.method === 'patch'
            ? await anon.patch(m.path, m.body)
            : await anon.post(m.path, m.body);
      assert.equal(rAnon.status, 401, `anon ${m.method.toUpperCase()} ${m.path} must be 401`);

      const rStu =
        m.method === 'delete'
          ? await stu.delete(m.path)
          : m.method === 'patch'
            ? await stu.patch(m.path, m.body)
            : await stu.post(m.path, m.body);
      assert.equal(rStu.status, 403, `student ${m.method.toUpperCase()} ${m.path} must be 403`);
    }
  });
});

describe('ADM-002..ADM-048: Full Admin & Instructor Command Center E2E Workflows', () => {
  it('supports overview health, maintenance toggle, lab publish override, verifier trigger, and instance stop-all', async () => {
    const staff = new Client(base);
    const stuA = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);
    assert.equal((await stuA.post('/api/login', { code: 'stuA' })).status, 200);

    // 1. Overview KPIs
    const ov1 = await staff.get('/api/admin/overview');
    assert.equal(ov1.status, 200);
    assert.ok(ov1.json().metrics.publishedLabs > 0);
    assert.equal(ov1.json().cohortTimeline.length, 14);
    assert.equal(ov1.json().maintenance.enabled, false);

    // 2. Maintenance mode toggle ON -> visible at public /api/maintenance -> toggle OFF
    const mOn = await staff.post('/api/admin/maintenance', {
      enabled: true,
      message: 'Scheduled cluster upgrade',
      eta: '15 mins',
    });
    assert.equal(mOn.status, 200);
    assert.equal(mOn.json().enabled, true);
    assert.equal(mOn.json().eta, '15 mins');

    const publicMaint = await fetch(`${base}/api/maintenance`).then((r) => r.json() as any);
    assert.equal(publicMaint.enabled, true);
    assert.equal(publicMaint.message, 'Scheduled cluster upgrade');

    const mOff = await staff.post('/api/admin/maintenance', { enabled: false, message: '' });
    assert.equal(mOff.status, 200);
    assert.equal(mOff.json().enabled, false);

    // 3. Lab catalog, publish override, and on-demand verifier check
    const labsList = await staff.get('/api/admin/labs');
    assert.equal(labsList.status, 200);
    assert.ok(labsList.json().labs.some((l: any) => l.id === LAB_ID));
    assert.ok(labsList.json().chapters.length > 0);

    // Unpublish LAB_ID -> student immediately gets 404
    const unpub = await staff.patch(`/api/admin/labs/${LAB_ID}/publish`, { published: false });
    assert.equal(unpub.status, 200);
    assert.equal(unpub.json().published, false);
    assert.equal((await stuA.get(`/api/labs/${LAB_ID}`)).status, 404);

    // Re-publish LAB_ID -> student gets 200
    const repub = await staff.patch(`/api/admin/labs/${LAB_ID}/publish`, { published: true });
    assert.equal(repub.status, 200);
    assert.equal(repub.json().published, true);
    assert.equal((await stuA.get(`/api/labs/${LAB_ID}`)).status, 200);

    // Trigger on-demand verifier check
    const ver = await staff.post(`/api/admin/labs/${LAB_ID}/verify`, {});
    assert.equal(ver.status, 200);
    assert.equal(ver.json().verifierStatus, 'healthy');
    assert.equal(ver.json().steps.intended, 'pass');
    assert.equal(ver.json().steps.negative, 'pass');

    // 4. Active instances & queue + extend + stop + emergency stop-all
    const now = Date.now();
    for (const payload of [
      {
        instanceId: 'inst_run_1',
        uid: 'u_a',
        labId: LAB_ID,
        state: 'running',
        url: 'http://lab.test/inst1',
        expiresAt: now + 20 * 60_000,
      },
      {
        instanceId: 'inst_run_2',
        uid: 'u_b',
        labId: LAB_ID,
        state: 'running',
        url: 'http://lab.test/inst2',
        expiresAt: now + 25 * 60_000,
      },
      {
        instanceId: 'inst_queue_1',
        uid: 'u_staff',
        labId: LAB_ID,
        state: 'queued',
      },
    ]) {
      const r = await fetch(`${base}/api/internal/instance-state`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
        },
        body: JSON.stringify(payload),
      });
      assert.equal(r.status, 200);
    }

    const instList = await staff.get('/api/admin/instances');
    assert.equal(instList.status, 200);
    assert.equal(instList.json().totalRunning, 2);
    assert.equal(instList.json().totalQueued, 1);

    const ext = await staff.post('/api/admin/instances/inst_run_1/extend', { minutes: 15 });
    assert.equal(ext.status, 200);
    assert.ok(ext.json().instance.remainingSeconds > 20 * 60);

    const stopOne = await staff.post('/api/admin/instances/inst_run_1/stop', {});
    assert.equal(stopOne.status, 200);
    assert.equal(stopOne.json().instance.state, 'stopped');

    const stopAll = await staff.post('/api/admin/labs/stop-all', {});
    assert.equal(stopAll.status, 200);
    assert.equal(stopAll.json().stoppedCount, 2); // inst_run_2 + inst_queue_1

    const instAfter = await staff.get('/api/admin/instances');
    assert.equal(instAfter.json().totalRunning, 0);
    assert.equal(instAfter.json().totalQueued, 0);
  });

  it('runs end-to-end instructor workflow: invite rotate, learner detail, CSV formula safety, role/disable guards, neutral review resolution, feedback & audit trail', async () => {
    const staff = new Client(base);
    const stuA = new Client(base);
    const stuB = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);
    assert.equal((await stuA.post('/api/login', { code: 'stuA' })).status, 200);
    assert.equal((await stuB.post('/api/login', { code: 'stuB' })).status, 200);

    // 1. Invite creation + resend with code rotation (ADM-020 / ADM-023)
    const invRes = await staff.post('/api/admin/invites', {
      uid: 'u_formula',
      name: '=CMD("calc")',
      ttlHours: 24,
      singleUse: true,
    });
    assert.equal(invRes.status, 201);
    const oldCode = invRes.json().code as string;

    const rotated = await staff.post(`/api/admin/invites/${oldCode}/resend`, {
      rotateCode: true,
      ttlHours: 48,
    });
    assert.equal(rotated.status, 200);
    const newCode = rotated.json().code as string;
    assert.notEqual(newCode, oldCode);
    // Old code invalid, new code works
    assert.equal((await new Client(base).post('/api/login', { code: oldCode })).status, 401);
    assert.equal((await new Client(base).post('/api/login', { code: newCode })).status, 200);

    // 2. Learner reflection note + edit (revision history), flag solve, cross-user flag signal, feedback
    await stuA.post(`/api/labs/${LAB_ID}/launch`, {});
    const noteRes = await stuA.post(`/api/labs/${LAB_ID}/notes`, {
      text: 'Tested /api/orders/1002 and observed missing ownership check on orderId parameter.',
    });
    assert.equal(noteRes.status, 200);
    const noteId = noteRes.json().id as string;
    await stuA.patch(`/api/labs/${LAB_ID}/notes/${noteId}`, {
      text: 'Confirmed IDOR on /api/orders/1002; retrieved invoice metadata for another tenant.',
    });

    const flagA = flagFor(labSecret(MASTER, LAB_ID), 'u_a');
    assert.equal(
      (await stuA.post(`/api/labs/${LAB_ID}/submit`, { flag: flagA })).json().correct,
      true,
    );
    // stuB submits stuA's flag -> creates neutral review item
    assert.equal(
      (await stuB.post(`/api/labs/${LAB_ID}/submit`, { flag: flagA })).json().correct,
      false,
    );

    // Learner submits lab feedback (ADM-045)
    const fbRes = await stuA.post(`/api/labs/${LAB_ID}/feedback`, {
      category: 'clarity',
      rating: 5,
      message: 'Great lab! Could clarify the order ID range in the brief.',
    });
    assert.equal(fbRes.status, 201);
    const fbId = fbRes.json().id as string;

    // 3. Learner detail includes noteEntries with revisions & sanitized user (ADM-012 / ADM-050)
    const detail = await staff.get('/api/admin/users/u_a');
    assert.equal(detail.status, 200);
    assert.equal(detail.json().noteEntries[LAB_ID][0].revisions.length, 2);
    assert.equal(detail.json().user.preferences, undefined);
    assert.equal(detail.json().user.xp, undefined);

    // 4. CSV export works and neutralizes formula injection (ADM-018)
    const csvAll = await staff.get('/api/admin/users/export.csv');
    assert.equal(csvAll.status, 200);
    assert.match(csvAll.text, /uid,name,role,status,solved_count/);
    assert.ok(csvAll.text.includes(`"'=CMD(""calc"")"`));

    const csvOne = await staff.get('/api/admin/users/u_a/export.csv');
    assert.equal(csvOne.status, 200);
    assert.match(csvOne.text, /lab_id,chapter,title,status/);
    assert.ok(csvOne.text.includes(LAB_ID));

    // 5. Role toggle & self-change guard (ADM-015)
    const selfRole = await staff.patch('/api/admin/users/u_staff/role', { role: 'student' });
    assert.equal(selfRole.status, 400);
    assert.equal(selfRole.json().code, 'self_role_change_forbidden');

    const promoteB = await staff.patch('/api/admin/users/u_b/role', { role: 'instructor' });
    assert.equal(promoteB.status, 200);
    assert.equal(promoteB.json().role, 'staff');
    await staff.patch('/api/admin/users/u_b/role', { role: 'student' });

    // 6. Disable + revoke sessions & status filter (ADM-009 / ADM-016)
    const dis = await staff.post('/api/admin/users/u_b/disable', { disabled: true });
    assert.equal(dis.status, 200);
    assert.equal(dis.json().disabled, true);
    const onlyDisabled = await staff.get('/api/admin/users?status=disabled');
    assert.equal(onlyDisabled.status, 200);
    assert.ok(onlyDisabled.json().some((u: any) => u.id === 'u_b'));
    await staff.post('/api/admin/users/u_b/disable', { disabled: false });

    // 7. Side-by-side suspicious detail & neutral resolution (ADM-024..028)
    const openQueue = await staff.get('/api/admin/suspicious?status=open');
    assert.equal(openQueue.status, 200);
    const rev = openQueue.json().find((r: any) => r.uid === 'u_b' && r.labId === LAB_ID);
    assert.ok(rev && rev.id);
    assert.equal(isNeutralWording(rev.summary), true);

    const revDetail = await staff.get(`/api/admin/suspicious/${rev.id}`);
    assert.equal(revDetail.status, 200);
    assert.equal(revDetail.json().submitter.id, 'u_b');
    assert.equal(revDetail.json().owner.id, 'u_a');
    assert.ok(revDetail.json().submitterSubmissions.length >= 1);
    assert.ok(revDetail.json().ownerSubmissions.length >= 1);

    const resolved = await staff.patch(`/api/admin/suspicious/${rev.id}`, {
      status: 'dismissed',
      resolutionNote: 'Verified learners were working side-by-side on a classroom lab station.',
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.json().status, 'dismissed');
    assert.equal(resolved.json().resolvedBy, 'u_staff');

    // 8. Resolve learner feedback (ADM-046)
    const fbOpen = await staff.get('/api/admin/feedback?resolved=false');
    assert.equal(fbOpen.status, 200);
    assert.ok(fbOpen.json().some((f: any) => f.id === fbId));

    const fbResolved = await staff.patch(`/api/admin/feedback/${fbId}`, {
      resolved: true,
      resolutionNote: 'Added order ID hint to lab brief.',
    });
    assert.equal(fbResolved.status, 200);
    assert.equal(fbResolved.json().resolved, true);

    // 9. Audit trail recorded all administrative actions & supports action filtering
    const allAudit = await staff.get('/api/admin/audit-logs?limit=100');
    assert.equal(allAudit.status, 200);
    const actions = new Set(allAudit.json().items.map((x: any) => x.action));
    for (const expected of [
      'admin_maintenance_toggled',
      'admin_lab_publish_toggled',
      'admin_lab_verify_triggered',
      'admin_stop_all_labs',
      'admin_invite_created',
      'admin_invite_resent',
      'admin_update_role',
      'admin_disable_user',
      'review_resolved',
      'admin_feedback_resolved',
    ]) {
      assert.ok(actions.has(expected), `Expected audit log to contain action "${expected}"`);
    }

    const filteredAudit = await staff.get('/api/admin/audit-logs?action=review_resolved');
    assert.equal(filteredAudit.status, 200);
    assert.ok(filteredAudit.json().items.length >= 1);
    assert.ok(filteredAudit.json().items.every((x: any) => x.action === 'review_resolved'));
  });
});
