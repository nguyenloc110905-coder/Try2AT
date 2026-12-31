import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import { Client } from '../../cli/harness.ts';
import { computeTotp, generateTotpSecret } from '../../core/mfa.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { effectivePlanFor } from './entitlements.ts';
import { ADMIN_REASON_HEADER } from './admin-local.ts';

const DAY = 86_400_000;
const REASON = 'Learner asked by email';
const ENV = {
  INTERNAL_API_KEY: 'k'.repeat(32),
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'boss:u_boss:Boss:staff,helper:u_helper:Helper:staff,stu:u_stu:Stu,stu2:u_stu2:Stu Two',
};
const localEnv = {
  ...ENV,
  MASTER_SECRET: 'l'.repeat(40),
  ADMIN_API: 'local',
  ADMIN_UIDS: 'u_boss',
};

let store: MemoryStore;
let live: Server;
let local: Server;
let secret: string;
let backupDir: string;
const base = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
const listen = (env: Record<string, string>) =>
  new Promise<Server>((ok) => {
    const s = createApp(loadConfig(env), store).listen(0, '127.0.0.1', () => ok(s));
  });

/** A signed-in operator that sends a reason with every change unless told otherwise. */
class Operator extends Client {
  reason: string | null = REASON;
  override req(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.reason !== null) headers.set(ADMIN_REASON_HEADER, encodeURIComponent(this.reason));
    return super.req(path, { ...init, headers });
  }
  put(p: string, body: unknown) {
    return this.req(p, { method: 'PUT', body: JSON.stringify(body) });
  }
}

let step = 0;
/** Codes work once, so each unlock moves to the next 30-second window. */
async function unlocked(): Promise<Operator> {
  const op = new Operator(base(local));
  assert.equal((await op.post('/api/login', { code: 'boss' })).status, 200);
  const code = computeTotp(secret, Date.now() + 30_000 * ((step++ % 3) - 1));
  assert.equal((await op.post('/api/admin-session/unlock', { code })).status, 200);
  return op;
}
async function learner(code = 'stu'): Promise<Client> {
  const c = new Client(base(live));
  assert.equal((await c.post('/api/login', { code })).status, 200);
  return c;
}
const audits = async (action: string) =>
  (await store.listAuditLogs!(500)).filter((e) => e.action === action);

before(() => {
  backupDir = mkdtempSync(join(tmpdir(), 'try2at-admin-'));
  process.env.ADMIN_BACKUP_DIR = backupDir;
});
after(() => {
  delete process.env.ADMIN_BACKUP_DIR;
  rmSync(backupDir, { recursive: true, force: true });
});

beforeEach(async () => {
  store = new MemoryStore();
  secret = generateTotpSecret(20);
  await store.putUser({
    id: 'u_boss',
    name: 'Boss',
    role: 'staff',
    mfaEnabled: true,
    mfaSecret: secret,
  });
  live = await listen({ ...ENV, MASTER_SECRET: 'p'.repeat(40), ADMIN_API: 'off' });
  local = await listen(localEnv);
});
afterEach(() => {
  live.close();
  local.close();
});

describe('admin surface switch', () => {
  it('is off in production unless asked for, and rejects unknown values', () => {
    const env = { MASTER_SECRET: 'x'.repeat(40), LAB_URL_TEMPLATE: 'http://l' };
    assert.equal(loadConfig(env).adminSurface, 'hosted');
    assert.equal(
      loadConfig({ ...env, NODE_ENV: 'production', INTERNAL_API_KEY: 'k'.repeat(32) }).adminSurface,
      'off',
    );
    assert.throws(() => loadConfig({ ...env, ADMIN_API: 'yes' }), /ADMIN_API/);
    assert.throws(() => loadConfig({ ...env, ADMIN_API: 'local' }), /ADMIN_UIDS/);
    assert.throws(
      () =>
        loadConfig({
          ...env,
          ADMIN_API: 'local',
          ADMIN_UIDS: 'u',
          STORE: 'firestore',
          ADMIN_REQUIRE_MFA: '0',
        }),
      /demo store/,
    );
  });

  it('answers 404 to staff on the live site for every admin route', async () => {
    const staff = await learner('boss');
    for (const p of [
      '/api/admin/overview',
      '/api/admin/users',
      '/api/admin/metrics',
      '/api/admin/site',
      '/api/staff/suspicious',
      '/api/admin-session',
    ])
      assert.equal((await staff.get(p)).status, 404, p);
    assert.equal((await staff.patch('/api/admin/users/u_stu/role', { role: 'staff' })).status, 404);
  });
});

describe('local console gate', () => {
  it('serves no learner API and admits only listed operators', async () => {
    const op = await unlocked();
    for (const p of ['/api/labs', '/api/me/export', '/api/billing/me', '/api/metrics'])
      assert.equal((await op.get(p)).status, 404, p);
    assert.equal((await op.delete('/api/me')).status, 404);

    const helper = new Operator(base(local));
    await helper.post('/api/login', { code: 'helper' });
    assert.equal((await helper.get('/api/admin-session')).status, 403);
    assert.equal((await helper.get('/api/admin/overview')).status, 403);
    assert.equal(
      (await helper.post('/api/admin-session/unlock', { code: '000000' })).json().code,
      'forbidden',
    );
    assert.equal((await new Client(base(local)).get('/api/admin/overview')).status, 401);
  });

  it('stays locked until a fresh authenticator code, which works once', async () => {
    const op = new Operator(base(local));
    await op.post('/api/login', { code: 'boss' });
    assert.equal((await op.get('/api/admin/overview')).json().code, 'admin_locked');
    const code = computeTotp(secret, Date.now());
    assert.equal((await op.post('/api/admin-session/unlock', { code })).status, 200);
    assert.equal((await op.get('/api/admin/overview')).status, 200);
    await op.post('/api/admin-session/lock', {});
    assert.equal((await op.get('/api/admin/overview')).json().code, 'admin_locked');
    assert.equal((await op.post('/api/admin-session/unlock', { code })).status, 401);
  });

  it('stops guessing after five wrong codes, even with the right one', async () => {
    const op = new Operator(base(local));
    await op.post('/api/login', { code: 'boss' });
    const right = computeTotp(secret, Date.now());
    const wrong = right === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++)
      assert.equal((await op.post('/api/admin-session/unlock', { code: wrong })).status, 401);
    assert.equal((await op.post('/api/admin-session/unlock', { code: right })).status, 429);
    assert.equal((await audits('admin_unlock_failed')).length, 5);
  });

  it('locks again after 15 idle minutes', async () => {
    const op = await unlocked();
    const now = Date.now();
    mock.timers.enable({ apis: ['Date'], now: now + 14 * 60_000 });
    try {
      assert.equal((await op.get('/api/admin/overview')).status, 200);
      mock.timers.setTime(now + 30 * 60_000);
      assert.equal((await op.get('/api/admin/overview')).json().code, 'admin_locked');
    } finally {
      mock.timers.reset();
    }
  });

  it('needs a reason for every change and stores it with the audit entry', async () => {
    const op = await unlocked();
    await learner();
    op.reason = null;
    const refused = await op.post('/api/admin/users/u_stu/disable', { disabled: true });
    assert.equal(refused.json().code, 'reason_required');
    assert.ok(!(await store.getUser('u_stu'))!.disabled);
    op.reason = 'Gian lận bài thi';
    assert.equal((await op.post('/api/admin/users/u_stu/disable', { disabled: true })).status, 200);
    const log = (await store.listAuditLogs!(500)).find((e) => e.metadata?.via === 'local');
    assert.equal(log?.metadata?.reason, 'Gian lận bài thi');
  });

  it('does not let an enrolled authenticator be replaced without the old code', async () => {
    const op = await unlocked();
    assert.equal((await op.post('/api/me/mfa/setup', {})).json().code, 'mfa_already_enabled');
    assert.equal((await op.post('/api/admin/users/u_boss/mfa/reset', {})).status, 400);
  });
});

describe('plans, progress and certificates', () => {
  it('lists every account with its email, sign-in methods and plan', async () => {
    const stu = await learner();
    const op = await unlocked();
    await store.linkIdentity('google.com_1', 'u_stu');
    await store.linkIdentity('google.com_2', 'u_stu');
    await store.linkIdentity('password_3', 'u_stu');
    const until = Date.now() + 86_400_000;
    await op.put('/api/admin/users/u_stu/plan', { plan: 'pro', until });
    const { accounts } = (await op.get('/api/admin/accounts')).json();
    const by = (uid: string) => accounts.find((a: { uid: string }) => a.uid === uid);
    assert.deepEqual(by('u_stu').signInMethods, ['google.com', 'password']);
    assert.equal(by('u_stu').plan.effectivePlan, 'pro');
    assert.equal(by('u_stu').plan.currentPeriodEnd, until);
    assert.deepEqual(by('u_boss').signInMethods, []);
    assert.equal(by('u_boss').plan.plan, 'free');
    assert.equal((await stu.get('/api/admin/accounts')).status, 404);
  });

  it('sets a plan with an end date that really ends', async () => {
    const op = await unlocked();
    const stu = await learner();
    const until = Date.now() + 10 * DAY;
    const res = await op.put('/api/admin/users/u_stu/plan', { plan: 'pro', until });
    assert.equal(res.status, 200, res.text);
    assert.equal((await stu.get('/api/billing/me')).json().plan, 'pro');
    const saved = await store.getEntitlement('u_stu');
    assert.equal(effectivePlanFor(saved, until - 1), 'pro');
    assert.equal(effectivePlanFor(saved, until), 'free');
    assert.equal(
      (await op.put('/api/admin/users/u_stu/plan', { plan: 'pro', until: Date.now() - 1 })).status,
      400,
    );
    await op.put('/api/admin/users/u_stu/plan', { plan: 'free', until: null });
    assert.equal((await store.getEntitlement('u_stu'))!.currentPeriodEnd, undefined);
    assert.equal((await op.get('/api/admin/subscriptions')).json().rows.length, 1);
  });

  it('protects a running Stripe subscription and never expires it by date', async () => {
    const op = await unlocked();
    await learner();
    await store.saveEntitlement({
      uid: 'u_stu',
      plan: 'pro',
      status: 'active',
      provider: 'stripe',
      subscriptionId: 'sub_1',
      currentPeriodEnd: Date.now() - DAY,
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: 1,
    });
    assert.equal(effectivePlanFor(await store.getEntitlement('u_stu')), 'pro');
    const body = { plan: 'free', until: null };
    assert.equal(
      (await op.put('/api/admin/users/u_stu/plan', body)).json().code,
      'stripe_subscription_active',
    );
    assert.equal((await store.getEntitlement('u_stu'))!.plan, 'pro');
    assert.equal(
      (await op.put('/api/admin/users/u_stu/plan', { ...body, overrideStripe: true })).status,
      200,
    );
  });

  it('adds and removes vouchers without going below zero', async () => {
    const op = await unlocked();
    await learner();
    const url = '/api/admin/users/u_stu/vouchers';
    assert.equal((await op.post(url, { tier: 'tcwa', delta: 2 })).json().vouchers.tcwa, 2);
    assert.equal((await op.post(url, { tier: 'tcwa', delta: -3 })).status, 409);
    assert.equal((await store.getEntitlement('u_stu'))!.vouchers.tcwa, 2);
  });

  it('changes progress, issues, revokes and restores a certificate', async () => {
    const op = await unlocked();
    const stu = await learner();
    const labId = (await stu.get('/api/labs')).json()[0].id as string;
    const url = `/api/admin/users/u_stu/progress/${labId}`;
    await op.patch(url, { action: 'solve' });
    assert.ok((await store.getProgress('u_stu', labId)).solvedAt);
    await op.patch(url, { action: 'unsolve' });
    assert.ok(!(await store.getProgress('u_stu', labId)).solvedAt);
    await op.patch(url, { action: 'solve' });
    const all = '/api/admin/users/u_stu/progress/reset-all';
    assert.equal((await op.post(all, { confirm: 'nope' })).status, 400);
    assert.equal((await op.post(all, { confirm: 'u_stu' })).json().reset, 1);
    assert.ok(!(await store.getProgress('u_stu', labId)).firstOpenAt);

    const issued = await op.post('/api/admin/users/u_stu/certificates', { pathId: 'owasp-core' });
    assert.equal(issued.status, 201, issued.text);
    const { id } = issued.json();
    assert.equal(
      (await op.post('/api/admin/users/u_stu/certificates', { pathId: 'owasp-core' })).status,
      409,
    );
    await op.post(`/api/admin/certificates/${id}/revoke`, { reason: 'Issued by mistake' });
    assert.equal((await store.findCertificateById(id))!.revoked, true);
    assert.equal((await op.post(`/api/admin/certificates/${id}/restore`, {})).status, 200);
    const cert = (await store.findCertificateById(id))!;
    assert.ok(!cert.revoked && !cert.revokedReason);
    assert.equal((await op.get('/api/admin/certificates')).json().certificates.length, 1);
  });

  it('shows the account, ends its sessions on the live site and refuses a taken handle', async () => {
    const op = await unlocked();
    const stu = await learner();
    await learner('stu2');
    await op.patch('/api/admin/users/u_stu2/profile', { handle: 'taken' });
    assert.equal(
      (await op.patch('/api/admin/users/u_stu/profile', { handle: 'Taken' })).status,
      409,
    );
    const view = (await op.get('/api/admin/users/u_stu/control')).json();
    assert.equal(view.sessions.length, 1);
    assert.ok(!JSON.stringify(view).includes('mfaSecret'));
    assert.equal((await stu.get('/api/me')).status, 200);
    await op.post('/api/admin/users/u_stu/sessions/revoke', {});
    assert.equal((await stu.get('/api/me')).status, 401);
  });

  it('saves a copy before deleting an account', async () => {
    const op = await unlocked();
    await learner();
    const existing = (await store.getUser('u_stu'))!;
    await store.putUser({
      ...existing,
      mfaSecret: 'backup-secret',
      mfaPendingSecret: 'pending-secret',
      mfaBackupCodeHashes: ['backup-hash'],
    });
    const res = await op.delete('/api/admin/users/u_stu');
    assert.ok(res.status < 300, res.text);
    assert.equal(await store.getUser('u_stu'), null);
    const file = readdirSync(backupDir).find((f) => f.startsWith('u_stu-'))!;
    const backup = JSON.parse(readFileSync(join(backupDir, file), 'utf8'));
    assert.equal(backup.user.id, 'u_stu');
    assert.equal(Object.hasOwn(backup.user, 'mfaSecret'), false);
    assert.equal(Object.hasOwn(backup.user, 'mfaPendingSecret'), false);
    assert.equal(Object.hasOwn(backup.user, 'mfaBackupCodeHashes'), false);
  });

  it('finishes an interrupted deletion and keeps its fence when a recovery attempt fails', async () => {
    const op = await unlocked();
    await learner();
    assert.equal((await store.beginAccountDeletion('u_stu')).status, 'started');
    const original = store.deleteUserData.bind(store);
    let fail = true;
    store.deleteUserData = async (uid, options) => {
      if (fail) {
        fail = false;
        throw new Error('injected recovery failure');
      }
      return original(uid, options);
    };
    const path = '/api/admin/users/u_stu/complete-deletion';
    assert.equal((await op.post(path, {})).status, 503);
    await store.finishAccountDeletion('u_stu', false); // A late original worker must not release the fence.
    assert.notEqual((await new Client(base(live)).post('/api/login', { code: 'stu' })).status, 200);
    assert.equal((await op.post(path, {})).status, 200);
    assert.equal(await store.getUser('u_stu'), null);
    await store.finishAccountDeletion('u_stu', false);
    assert.notEqual((await new Client(base(live)).post('/api/login', { code: 'stu' })).status, 200);
    assert.equal((await op.post(path, {})).status, 404);
  });

  it('keeps the deletion fence when a delayed self-delete finishes after staff recovery', async () => {
    const op = await unlocked();
    const stu = await learner();
    const original = store.deleteUserData.bind(store);
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    let first = true;
    store.deleteUserData = async (uid, options) => {
      if (first) {
        first = false;
        entered();
        await wait;
      }
      return original(uid, options);
    };
    const selfDeletion = stu.delete('/api/me');
    try {
      await started;
      assert.equal((await op.post('/api/admin/users/u_stu/complete-deletion', {})).status, 200);
    } finally {
      release();
    }
    assert.equal((await selfDeletion).status, 200);
    assert.equal(await store.getUser('u_stu'), null);
    await assert.rejects(
      store.putUser({ id: 'u_stu', name: 'Late login', role: 'student' }),
      /already been deleted/,
    );
  });
});

describe('the live site follows the local console', () => {
  it('locks for learners only, keeps public checks open, and reopens', async () => {
    const op = await unlocked();
    const stu = await learner();
    const staff = await learner('helper');
    const save = (body: object) => op.post('/api/admin/maintenance', body);
    await save({ enabled: true, mode: 'banner', message: 'Soon' });
    assert.equal((await stu.get('/api/labs')).status, 200);
    await save({ enabled: true, mode: 'lock', message: 'Upgrading' });
    const blocked = await stu.get('/api/labs');
    assert.equal(blocked.status, 503);
    assert.equal(blocked.json().code, 'maintenance');
    assert.equal(blocked.json().error, 'Upgrading');
    assert.equal((await staff.get('/api/labs')).status, 200);
    assert.equal((await stu.get('/api/maintenance')).json().mode, 'lock');
    assert.equal((await stu.get('/healthz')).status, 200);
    assert.notEqual((await stu.get('/api/verify/T2A-NONE-00000000')).status, 503);
    assert.notEqual((await stu.post('/api/billing/webhooks/stripe', {})).status, 503);
    await save({ enabled: false });
    assert.equal((await stu.get('/api/labs')).status, 200);
  });

  it('pauses one feature at a time', async () => {
    const op = await unlocked();
    const stu = await learner();
    const labId = (await stu.get('/api/labs')).json()[0].id as string;
    const set = (feature: string, paused: boolean) =>
      op.patch('/api/admin/site/features', { feature, paused });
    await set('labLaunch', true);
    await set('billing', true);
    assert.equal((await stu.post(`/api/labs/${labId}/launch`, {})).json().code, 'feature_paused');
    assert.equal(
      (await stu.post('/api/billing/checkout', { planId: 'pro' })).json().code,
      'feature_paused',
    );
    assert.equal((await stu.get('/api/labs')).status, 200);
    await set('labLaunch', false);
    assert.notEqual(
      (await stu.post(`/api/labs/${labId}/launch`, {})).json().code,
      'feature_paused',
    );
    assert.deepEqual((await op.get('/api/admin/site')).json().paused, ['billing']);
    assert.equal((await set('everything', true)).status, 400);
  });

  it('takes a hidden lab out of the learning paths, so they can still be finished', async () => {
    const op = await unlocked();
    const stu = await learner();
    const steps = async () =>
      (
        (await stu.get('/api/paths')).json() as {
          paths: { totalSteps: number; upcomingSteps: number; steps: { labId: string }[] }[];
        }
      ).paths.filter((p) => p.steps.some((x) => x.labId === 'ch01-orders-idor')).length;
    assert.ok((await steps()) > 0);
    await op.patch('/api/admin/labs/ch01-orders-idor/publish', { published: false });
    assert.equal(await steps(), 0);
  });

  it('says so when it cannot run a lab check, instead of reporting a pass', async () => {
    const op = await unlocked();
    const res = await op.post('/api/admin/labs/ch01-orders-idor/verify', {});
    assert.equal(res.status, 501);
  });

  it('keeps lab visibility and feedback changes made by both sides', async () => {
    const op = await unlocked();
    const stu = await learner();
    const labs = (await stu.get('/api/labs')).json() as { id: string }[];
    await op.patch(`/api/admin/labs/${labs[0]!.id}/publish`, { published: false });
    const seen = (await stu.get('/api/labs')).json() as { id: string }[];
    assert.ok(!seen.some((l) => l.id === labs[0]!.id));

    const send = (message: string) => stu.post(`/api/labs/${labs[1]!.id}/feedback`, { message });
    await send('The first feedback text');
    const [first] = (await store.getPlatformState<{ id: string }[]>('feedback_items'))!;
    await op.patch(`/api/admin/feedback/${first!.id}`, { resolved: true });
    await send('The second feedback text');
    const items =
      (await store.getPlatformState<{ id: string; resolved: boolean }[]>('feedback_items'))!;
    assert.equal(items.length, 2);
    assert.equal(items.find((f) => f.id === first!.id)!.resolved, true);
  });
});
