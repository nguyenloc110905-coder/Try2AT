import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import {
  mapFirebaseRoleToPortalRole,
  mapPortalRoleToFirebaseClaim,
  normalizePortalRole,
  validatePasswordPolicy,
  validateRedirectPath,
  type IdentityVerifier,
} from '../../core/identity.ts';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { hasFirebaseConfig } from '../../core/firebase.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const ORIGIN = 'http://localhost:3001';
const MASTER = 'auth-rbac-master-secret-0123456789abcdef';
const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

let srv: Server;
let base: string;
let store: MemoryStore;

const fakeVerifier: IdentityVerifier = {
  async verify(token) {
    const parts = token.split('|');
    if (parts.length < 3) return null;
    const [provider, uid] = parts;
    if (
      provider === 'google.com' ||
      provider === 'github.com' ||
      provider === 'facebook.com' ||
      provider === 'password'
    ) {
      return {
        key: `${provider}_${uid}`,
        provider,
        firebaseUid: uid,
        email: `${uid}@example.com`,
        name: `User ${uid}`,
      };
    }
    return null;
  },
};

const tok = (provider: string, uid: string) => `${provider}|${uid}|${'p'.repeat(24)}`;

async function req(
  path: string,
  o: {
    method?: string;
    body?: unknown;
    cookie?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const headers: Record<string, string> = { ...o.headers };
  if (o.cookie) headers.cookie = o.cookie;
  if (o.body !== undefined) headers['content-type'] = 'application/json';
  const r = await fetch(base + path, {
    method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  });
  return {
    status: r.status,
    json: (await r.json().catch(() => null)) as any,
    setCookie: r.headers.get('set-cookie') ?? '',
    cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
  };
}

before(async () => {
  store = new MemoryStore();
  const cfg = loadConfig({
    MASTER_SECRET: MASTER,
    ALLOW_UNVERIFIED: '1',
    HEALTH_FILE: '/nonexistent',
    LAB_URL_TEMPLATE: 'http://lab.test',
    WEB_ORIGIN: ORIGIN,
    INVITES:
      'stu1:u_stu1:Student One,stu2:u_stu2:Student Two,staff1:u_staff1:Staff One:staff,staff2:u_staff2:Staff Two:staff',
    FIREBASE_PROJECT_ID: 'demo-try2at',
    SOCIAL_LOGIN: '1',
    OPEN_SIGNUP: '0',
  });
  srv = createApp(cfg, store, fakeVerifier).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

it('does not report a successful logout when session revocation fails', async () => {
  const login = await req('/api/login', { headers: CSRF, body: { code: 'stu1' } });
  assert.equal(login.status, 200);
  const revoke = store.revokeSession;
  try {
    store.revokeSession = async () => {
      throw new Error('store unavailable');
    };
    const failed = await req('/api/logout', { headers: CSRF, cookie: login.cookie, body: {} });
    assert.equal(failed.status, 500);
    assert.doesNotMatch(failed.setCookie, /Max-Age=0/);
  } finally {
    store.revokeSession = revoke;
  }
  const retry = await req('/api/logout', { headers: CSRF, cookie: login.cookie, body: {} });
  assert.equal(retry.status, 200);
  assert.match(retry.setCookie, /Max-Age=0/);
  assert.equal((await req('/api/me', { cookie: login.cookie })).status, 401);
});

it('recovers a verified linked account when deletion failed after removing its profile', async () => {
  const uid = 'u_social_deletion_recovery';
  const key = 'google.com_firebase_recovery';
  await store.putUser({ id: uid, name: 'Recovery learner', role: 'student' });
  await store.linkIdentity(key, uid);
  assert.equal((await store.beginAccountDeletion(uid)).status, 'started');
  await store.deleteUserData(uid, { preserveIdentities: true });
  await store.finishAccountDeletion(uid, false);
  assert.equal(await store.getIdentity(key), uid);
  const login = await req('/api/auth/social', {
    headers: CSRF,
    body: { idToken: tok('google.com', 'firebase_recovery') },
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.id, uid);
  assert.equal(login.json.role, 'student');
  assert.equal((await store.beginAccountDeletion(uid)).status, 'started');
  await store.finishAccountDeletion(uid, false);
});

it(
  'retains a linked account for recovery if Firebase cleanup is unavailable',
  { skip: hasFirebaseConfig() },
  async () => {
    const uid = 'u_social_cleanup_failure';
    const key = 'google.com_remote_cleanup_failure';
    await store.putUser({ id: uid, name: 'Linked learner', role: 'student' });
    await store.linkIdentity(key, uid);
    const signIn = () =>
      req('/api/auth/social', {
        headers: CSRF,
        body: { idToken: tok('google.com', 'remote_cleanup_failure') },
      });
    const initial = await signIn();
    assert.equal(initial.status, 200);
    const deletion = await req('/api/me', {
      method: 'DELETE',
      cookie: initial.cookie,
      headers: CSRF,
    });
    assert.equal(deletion.status, 503);
    assert.equal(deletion.json.code, 'account_deletion_profile_deleted');
    assert.equal(await store.getIdentity(key), uid);
    const recovered = await signIn();
    assert.equal(recovered.status, 200);
    assert.equal(recovered.json.id, uid);
  },
);

it('does not create another account from a linked identity while deletion is in progress', async () => {
  const uid = 'u_social_deletion_in_progress';
  const key = 'google.com_remote_deleting';
  await store.putUser({ id: uid, name: 'Learner', role: 'student' });
  await store.linkIdentity(key, uid);
  assert.equal((await store.beginAccountDeletion(uid)).status, 'started');
  await store.deleteUserData(uid, { preserveIdentities: true });
  try {
    const login = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: tok('google.com', 'remote_deleting') },
    });
    assert.equal(login.status, 409);
    assert.equal(login.json.code, 'account_deletion_in_progress');
    assert.equal(await store.getIdentity(key), uid);
    assert.equal(await store.getUser(uid), null);
  } finally {
    await store.finishAccountDeletion(uid, false);
  }
});

describe('AUT-005 / AUT-015 / AUT-016 / AUT-029..030: Core identity & security helpers', () => {
  it('validates redirect paths and blocks all open-redirect vectors (AUT-015 / AUT-016)', () => {
    assert.equal(validateRedirectPath('/labs/ch01-orders-idor'), '/labs/ch01-orders-idor');
    assert.equal(validateRedirectPath('/labs/ch01?tab=hints#l2'), '/labs/ch01?tab=hints#l2');
    assert.equal(validateRedirectPath('/admin'), '/admin');

    for (const malicious of [
      'https://evil.com/phish',
      'http://evil.com',
      '//evil.com/labs',
      '/\\evil.com',
      'javascript:alert(1)',
      'data:text/html,<script>',
      '/labs\r\nSet-Cookie: a=1',
      '/login?next=/labs',
      '',
      null,
      undefined,
    ]) {
      assert.equal(
        validateRedirectPath(malicious),
        '/labs',
        `Expected malicious redirect "${String(malicious)}" to fall back to /labs`,
      );
    }
  });

  it('enforces minimum password policy (AUT-005)', () => {
    assert.equal(validatePasswordPolicy('short1').valid, false);
    assert.equal(validatePasswordPolicy('onlyletters').valid, false);
    assert.equal(validatePasswordPolicy('123456789').valid, false);
    assert.equal(validatePasswordPolicy('a'.repeat(129) + '1').valid, false);
    assert.equal(validatePasswordPolicy('SecurePass2026!').valid, true);
  });

  it('maps Firebase custom claims cleanly to portal roles', () => {
    assert.equal(mapFirebaseRoleToPortalRole('student'), 'student');
    assert.equal(mapFirebaseRoleToPortalRole('instructor'), 'staff');
    assert.equal(mapFirebaseRoleToPortalRole('admin'), 'staff');
    assert.equal(mapFirebaseRoleToPortalRole(undefined), 'student');
    assert.equal(normalizePortalRole('instructor'), 'staff');
    assert.equal(normalizePortalRole('admin'), 'staff');
    assert.equal(normalizePortalRole('student'), 'student');
    assert.equal(mapPortalRoleToFirebaseClaim('student'), 'student');
    assert.equal(mapPortalRoleToFirebaseClaim('staff'), 'instructor');
    assert.equal(mapPortalRoleToFirebaseClaim('admin'), 'admin');
  });
});

describe('AUT-020..021 / AUT-033 / AUT-036 / AUT-058: Full RBAC Endpoint × Role Matrix', () => {
  it('enforces exact 401/403/200 permissions across anonymous, student, and staff roles', async () => {
    store.d.rate = {};
    const stu = await req('/api/login', { body: { code: 'stu1' }, headers: CSRF });
    const staff = await req('/api/login', { body: { code: 'staff1' }, headers: CSRF });
    assert.equal(stu.status, 200);
    assert.equal(staff.status, 200);

    // 1. Learner-protected routes: anon -> 401, student -> 200, staff -> 200
    const learnerGetEndpoints = [
      '/api/me',
      '/api/me/progress',
      '/api/me/analytics',
      '/api/me/activity',
      '/api/me/tokens',
      '/api/me/sessions',
      '/api/me/security',
      '/api/home',
      '/api/labs',
      '/api/paths',
      '/api/leaderboard',
      '/api/bookmarks',
    ];
    for (const ep of learnerGetEndpoints) {
      assert.equal((await req(ep)).status, 401, `anon GET ${ep} must be 401`);
      assert.equal(
        (await req(ep, { cookie: stu.cookie })).status,
        200,
        `student GET ${ep} must be 200`,
      );
      assert.equal(
        (await req(ep, { cookie: staff.cookie })).status,
        200,
        `staff GET ${ep} must be 200`,
      );
    }

    // 2. Staff & Admin GET routes: anon -> 401, student -> 403, staff -> 200
    const privilegedGetEndpoints = [
      '/api/staff/reviews',
      '/api/staff/submissions',
      '/api/staff/events',
      '/api/admin/users',
      '/api/admin/users/u_stu1',
      '/api/admin/suspicious',
      '/api/admin/stats',
      '/api/admin/invites',
      '/api/admin/hints-history',
      '/api/admin/health',
      '/api/admin/metrics',
    ];
    for (const ep of privilegedGetEndpoints) {
      assert.equal((await req(ep)).status, 401, `anon GET ${ep} must be 401`);
      assert.equal(
        (await req(ep, { cookie: stu.cookie })).status,
        403,
        `student GET ${ep} must be 403`,
      );
      assert.equal(
        (await req(ep, { cookie: staff.cookie })).status,
        200,
        `staff GET ${ep} must be 200`,
      );
    }

    // 3. Privileged mutation routes: anon -> 401, student -> 403
    const privilegedMutations: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'POST', path: '/api/admin/invites', body: { uid: 'u_x', name: 'X' } },
      {
        method: 'POST',
        path: '/api/admin/invites/bulk',
        body: { items: [{ uid: 'u_x', name: 'X' }] },
      },
      { method: 'DELETE', path: '/api/admin/invites/nonexistent' },
      { method: 'POST', path: '/api/admin/users/u_stu2/disable', body: { disabled: true } },
      { method: 'PATCH', path: '/api/admin/users/u_stu2/role', body: { role: 'staff' } },
      { method: 'DELETE', path: '/api/admin/users/u_stu2' },
    ];
    for (const m of privilegedMutations) {
      assert.equal(
        (await req(m.path, { method: m.method, body: m.body, headers: CSRF })).status,
        401,
        `anon ${m.method} ${m.path} must be 401`,
      );
      assert.equal(
        (await req(m.path, { method: m.method, body: m.body, cookie: stu.cookie, headers: CSRF }))
          .status,
        403,
        `student ${m.method} ${m.path} must be 403`,
      );
    }
  });

  it('rejects missing, malformed, and forged tokens/cookies with 401 (AUT-021)', async () => {
    assert.equal((await req('/api/me')).status, 401);
    assert.equal((await req('/api/me', { cookie: 'psess=not-a-valid-token' })).status, 401);
    assert.equal(
      (await req('/api/me', { cookie: 'psess=eyJ1aWQiOiJ1X3N0YWZmMSJ9.badsignature' })).status,
      401,
    );
    assert.equal(
      (await req('/api/me', { headers: { authorization: 'Bearer invalid-format' } })).status,
      401,
    );
    assert.equal(
      (await req('/api/me', { headers: { authorization: `Bearer try2at_${'0'.repeat(32)}` } }))
        .status,
      401,
    );
  });
});

describe('AUT-030..039: Anti-escalation, Custom Claims & Admin Role Controls', () => {
  it('ignores client-supplied role/disabled/xp fields in PATCH /api/me (AUT-037..039)', async () => {
    store.d.rate = {};
    const stu = await req('/api/login', { body: { code: 'stu1' }, headers: CSRF });
    const patch = await req('/api/me', {
      method: 'PATCH',
      cookie: stu.cookie,
      headers: CSRF,
      body: {
        name: 'Student One Updated',
        role: 'staff',
        disabled: false,
        xp: 999999,
      },
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.json.role, 'student');
    assert.equal(patch.json.xp, undefined);
    // Still blocked from staff routes
    assert.equal((await req('/api/admin/users', { cookie: stu.cookie })).status, 403);
  });

  it('enforces admin role updates while blocking self-role-demotion/escalation', async () => {
    store.d.rate = {};
    const staff = await req('/api/login', { body: { code: 'staff1' }, headers: CSRF });
    const stu2 = await req('/api/login', { body: { code: 'stu2' }, headers: CSRF });
    assert.equal(stu2.status, 200);

    // Self role change blocked
    const selfChange = await req('/api/admin/users/u_staff1/role', {
      method: 'PATCH',
      cookie: staff.cookie,
      headers: CSRF,
      body: { role: 'student' },
    });
    assert.equal(selfChange.status, 400);
    assert.equal(selfChange.json.code, 'self_role_change_forbidden');

    // Promote stu2 -> instructor (stored as staff, claim instructor)
    const promote = await req('/api/admin/users/u_stu2/role', {
      method: 'PATCH',
      cookie: staff.cookie,
      headers: CSRF,
      body: { role: 'instructor' },
    });
    assert.equal(promote.status, 200);
    assert.equal(promote.json.role, 'staff');
    assert.equal(promote.json.claim, 'instructor');
    assert.equal((await req('/api/admin/users', { cookie: stu2.cookie })).status, 200);

    // Demote stu2 back to student
    const demote = await req('/api/admin/users/u_stu2/role', {
      method: 'PATCH',
      cookie: staff.cookie,
      headers: CSRF,
      body: { role: 'student' },
    });
    assert.equal(demote.status, 200);
    assert.equal(demote.json.role, 'student');
    assert.equal((await req('/api/admin/users', { cookie: stu2.cookie })).status, 403);

    // Audit trail recorded
    const logs = await store.listAuditLogs(20);
    assert.ok(logs.some((l) => l.action === 'admin_update_role' && l.targetId === 'u_stu2'));
  });
});

describe('AUT-023..026 / AUT-049..056: Sessions, Rules Acceptance, Disable & Deletion', () => {
  it('sets hardened cookie attributes, supports logout-all, and tracks rules acceptance', async () => {
    store.d.rate = {};
    const s1 = await req('/api/login', { body: { code: 'stu1' }, headers: CSRF });
    const s2 = await req('/api/login', { body: { code: 'stu1' }, headers: CSRF });
    assert.match(s1.setCookie, /HttpOnly/i);
    assert.match(s1.setCookie, /SameSite=Lax/i);
    assert.match(s1.setCookie, /Path=\//i);
    assert.match(s1.setCookie, /Max-Age=86400/i);

    // Rules acceptance tracking
    const accept = await req('/api/me/accept-rules', {
      cookie: s1.cookie,
      headers: CSRF,
      body: { version: '2026-04' },
    });
    assert.equal(accept.status, 200);
    assert.equal(accept.json.ok, true);
    assert.equal(accept.json.rulesVersion, '2026-04');
    assert.ok(typeof accept.json.rulesAcceptedAt === 'number');

    const me = await req('/api/me', { cookie: s1.cookie });
    assert.equal(me.json.rulesVersion, '2026-04');
    assert.equal(me.json.rulesAcceptedAt, accept.json.rulesAcceptedAt);

    // Logout all devices revokes BOTH s1 and s2
    const logoutAll = await req('/api/logout-all', {
      cookie: s1.cookie,
      headers: CSRF,
      body: {},
    });
    assert.equal(logoutAll.status, 200);
    assert.equal(logoutAll.json.ok, true);
    assert.ok(logoutAll.json.revokedCount >= 2);
    assert.match(logoutAll.setCookie, /Max-Age=0/);

    assert.equal((await req('/api/me', { cookie: s1.cookie })).status, 401);
    assert.equal((await req('/api/me', { cookie: s2.cookie })).status, 401);
  });

  it('disabling user blocks self-disable, revokes sessions immediately, blocks social login, and preserves progress on re-enable', async () => {
    store.d.rate = {};
    const staff = await req('/api/login', { body: { code: 'staff1' }, headers: CSRF });

    // Self-disable blocked
    const selfDisable = await req('/api/admin/users/u_staff1/disable', {
      cookie: staff.cookie,
      headers: CSRF,
      body: { disabled: true },
    });
    assert.equal(selfDisable.status, 400);
    assert.equal(selfDisable.json.code, 'cannot_disable_self');

    // Link a social identity for stu2 and solve a lab
    const socialLogin = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: tok('google.com', 'g_stu2'), code: 'stu2' },
    });
    assert.equal(socialLogin.status, 200);
    const flag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_stu2');
    assert.equal(
      (
        await req('/api/labs/ch01-orders-idor/submit', {
          cookie: socialLogin.cookie,
          headers: CSRF,
          body: { flag },
        })
      ).json.correct,
      true,
    );

    // Disable u_stu2
    const dis = await req('/api/admin/users/u_stu2/disable', {
      cookie: staff.cookie,
      headers: CSRF,
      body: { disabled: true },
    });
    assert.equal(dis.status, 200);
    assert.ok(dis.json.revokedSessions >= 1);

    // Existing session blocked immediately (403 account_disabled)
    assert.equal((await req('/api/me', { cookie: socialLogin.cookie })).status, 403);
    // Social re-login also blocked (403 account_disabled)
    const socialRetry = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: tok('google.com', 'g_stu2') },
    });
    assert.equal(socialRetry.status, 403);
    assert.equal(socialRetry.json.code, 'account_disabled');

    // Re-enable u_stu2 -> old session stays revoked (401), fresh login works and progress is intact
    await req('/api/admin/users/u_stu2/disable', {
      cookie: staff.cookie,
      headers: CSRF,
      body: { disabled: false },
    });
    assert.equal((await req('/api/me', { cookie: socialLogin.cookie })).status, 401);
    const freshLogin = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: tok('google.com', 'g_stu2') },
    });
    assert.equal(freshLogin.status, 200);
    const progress = await req('/api/me/progress', { cookie: freshLogin.cookie });
    assert.equal(progress.json.labs.find((l: any) => l.id === 'ch01-orders-idor')?.solved, true);
  });

  it('enforces non-leaking password reset responses and strict rate limiting (AUT-053 / AUT-054)', async () => {
    store.d.rate = {};
    const r1 = await req('/api/auth/password-reset', {
      headers: CSRF,
      body: { email: 'existing@example.com' },
    });
    const r2 = await req('/api/auth/password-reset', {
      headers: CSRF,
      body: { email: 'never-existed@example.com' },
    });
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.deepEqual(r1.json, r2.json);

    // Exceed IP limit (5 per 15 min)
    for (let i = 0; i < 4; i++) {
      await req('/api/auth/password-reset', {
        headers: CSRF,
        body: { email: `user${i}@example.com` },
      });
    }
    const limited = await req('/api/auth/password-reset', {
      headers: CSRF,
      body: { email: 'another@example.com' },
    });
    assert.equal(limited.status, 429);
    assert.equal(limited.json.code, 'rate_limited');
  });

  it('enforces strict CSRF, Origin, Origin:null, and Referer checks', async () => {
    store.d.rate = {};
    const stu = await req('/api/login', { body: { code: 'stu1' }, headers: CSRF });

    // Missing X-Requested-With -> 403
    assert.equal(
      (await req('/api/me', { method: 'PATCH', cookie: stu.cookie, body: { name: 'X' } })).status,
      403,
    );
    // Origin: null (sandboxed iframe) -> 403
    assert.equal(
      (
        await req('/api/me', {
          method: 'PATCH',
          cookie: stu.cookie,
          headers: { 'x-requested-with': 'fetch', origin: 'null' },
          body: { name: 'X' },
        })
      ).status,
      403,
    );
    // Untrusted Referer without Origin -> 403
    assert.equal(
      (
        await req('/api/me', {
          method: 'PATCH',
          cookie: stu.cookie,
          headers: { 'x-requested-with': 'fetch', referer: 'https://evil.example/attack' },
          body: { name: 'X' },
        })
      ).status,
      403,
    );
    // Valid Referer matching webOrigin without Origin -> 200
    assert.equal(
      (
        await req('/api/me', {
          method: 'PATCH',
          cookie: stu.cookie,
          headers: { 'x-requested-with': 'fetch', referer: `${ORIGIN}/account` },
          body: { name: 'Student One' },
        })
      ).status,
      200,
    );
  });
});

describe('AUT-041..048 / AUT-051 / AUT-060: Full Invite Lifecycle & Atomic Single-Use Redemption', () => {
  it('supports dynamic invite creation, atomic single-use redemption, expiration, revocation, provenance & admin deletion', async () => {
    store.d.rate = {};
    const staff = await req('/api/login', { body: { code: 'staff1' }, headers: CSRF });

    // 1. Dynamic single-use invite redeemed via /api/login: 5 concurrent attempts -> exactly 1 succeeds
    const single = await req('/api/admin/invites', {
      cookie: staff.cookie,
      headers: CSRF,
      body: { uid: 'u_single', name: 'Single Use Learner', singleUse: true, ttlHours: 24 },
    });
    assert.equal(single.status, 201);
    assert.equal(single.json.role, 'student');
    const singleCode = single.json.code as string;

    const race = await Promise.all(
      Array.from({ length: 5 }, () =>
        req('/api/login', { headers: CSRF, body: { code: singleCode } }),
      ),
    );
    assert.equal(race.filter((r) => r.status === 200).length, 1);
    const failed = race.filter((r) => r.status !== 200);
    assert.ok(failed.every((r) => r.status === 401 && r.json.code === 'invalid_invite'));

    // Provenance & default role recorded (AUT-044 / AUT-045)
    const createdUser = await store.getUser('u_single');
    assert.equal(createdUser?.role, 'student');
    assert.equal(createdUser?.invitedBy, 'u_staff1');

    // 2. Dynamic invite redeemed via /api/auth/social: second identity rejected 409 invite_taken
    store.d.rate = {};
    const dynSocial = await req('/api/admin/invites', {
      cookie: staff.cookie,
      headers: CSRF,
      body: { uid: 'u_dyn_soc', name: 'Social Invite Learner', ttlHours: 24 },
    });
    assert.equal(dynSocial.status, 201);
    const dynCode = dynSocial.json.code as string;

    const firstRedeem = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: tok('github.com', 'gh_dyn1'), code: dynCode },
    });
    assert.equal(firstRedeem.status, 200);
    assert.equal(firstRedeem.json.id, 'u_dyn_soc');
    assert.equal(firstRedeem.json.invitedBy, 'u_staff1');

    const secondRedeem = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: tok('google.com', 'g_thief'), code: dynCode },
    });
    assert.equal(secondRedeem.status, 409);
    assert.equal(secondRedeem.json.code, 'invite_taken');

    // 3. Expired invite & revoked invite return identical non-leaking 401 as missing invite (AUT-011)
    store.d.rate = {};
    await store.createInvite({
      code: 'expired-code-123',
      uid: 'u_exp',
      name: 'Expired',
      role: 'student',
      expiresAt: Date.now() - 60_000,
      createdAt: Date.now() - 120_000,
      createdBy: 'u_staff1',
    });
    const revInvite = await req('/api/admin/invites', {
      cookie: staff.cookie,
      headers: CSRF,
      body: { uid: 'u_rev', name: 'Revoked' },
    });
    await req(`/api/admin/invites/${revInvite.json.code}`, {
      method: 'DELETE',
      cookie: staff.cookie,
      headers: CSRF,
    });

    const rMissing = await req('/api/login', { headers: CSRF, body: { code: 'nonexistent-code' } });
    const rExpired = await req('/api/login', { headers: CSRF, body: { code: 'expired-code-123' } });
    const rRevoked = await req('/api/login', {
      headers: CSRF,
      body: { code: revInvite.json.code },
    });
    assert.equal(rMissing.status, 401);
    assert.deepEqual(rExpired.json, rMissing.json);
    assert.deepEqual(rRevoked.json, rMissing.json);

    // 4. Admin delete user (AUT-051) + self-delete guard
    const selfDel = await req('/api/admin/users/u_staff1', {
      method: 'DELETE',
      cookie: staff.cookie,
      headers: CSRF,
    });
    assert.equal(selfDel.status, 400);
    assert.equal(selfDel.json.code, 'self_delete_forbidden');

    const delTarget = await req('/api/admin/users/u_dyn_soc', {
      method: 'DELETE',
      cookie: staff.cookie,
      headers: CSRF,
    });
    if (hasFirebaseConfig()) {
      assert.equal(delTarget.status, 200);
    } else {
      assert.equal(delTarget.status, 503);
      assert.equal(delTarget.json.code, 'account_deletion_incomplete');
      assert.equal(await store.canResumeAccountDeletion('u_dyn_soc'), true);
      assert.ok((await store.listUserIdentities!('u_dyn_soc')).length > 0);
    }
    assert.equal(await store.getUser('u_dyn_soc'), null);
    assert.equal((await req('/api/me', { cookie: firstRedeem.cookie })).status, 401);
  });

  it('enforces per-creator active invite cap of 50 (AUT-048)', async () => {
    store.d.rate = {};
    const staff2 = await req('/api/login', { body: { code: 'staff2' }, headers: CSRF });
    const bulk50 = await req('/api/admin/invites/bulk', {
      cookie: staff2.cookie,
      headers: CSRF,
      body: {
        items: Array.from({ length: 50 }, (_, i) => ({
          uid: `u_cap_${i}`,
          name: `Cap User ${i}`,
        })),
      },
    });
    assert.equal(bulk50.status, 201);

    const overCap = await req('/api/admin/invites', {
      cookie: staff2.cookie,
      headers: CSRF,
      body: { uid: 'u_cap_51', name: 'Over Cap' },
    });
    assert.equal(overCap.status, 429);
    assert.equal(overCap.json.code, 'invite_limit');
  });
});
