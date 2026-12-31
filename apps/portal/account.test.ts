import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { flagFor, labSecret } from '../../core/crypto.ts';
import type { IdentityVerifier } from '../../core/identity.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const ORIGIN = 'http://localhost:3001';
const MASTER = 'c'.repeat(64);
const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

let srv: Server;
let base: string;
let store: MemoryStore;

const fakeVerifier: IdentityVerifier = {
  async verify(token) {
    if (token === 'valid-google-token-1234567890') {
      return {
        provider: 'google.com',
        email: 'grace@example.com',
        name: 'Grace Hopper',
        key: 'google.com_grace_01',
      };
    }
    return null;
  },
};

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
    cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
  };
}

before(async () => {
  store = new MemoryStore();
  const cfg = loadConfig({
    MASTER_SECRET: MASTER,
    INVITES: 'alice-k:u_alice:Alice,bob-k:u_bob:Bob,charlie-k:u_charlie:Charlie',
    ALLOW_UNVERIFIED: '1',
    WEB_ORIGIN: ORIGIN,
    SOCIAL_LOGIN: '1',
    OPEN_SIGNUP: '1',
    FIREBASE_PROJECT_ID: 'demo-try2at',
  });
  srv = createApp(cfg, store, fakeVerifier).listen(0);
  base = `http://127.0.0.1:${(srv.address() as any).port}`;
});

after(() => srv.close());

describe('Commercial Account Center APIs (ACC-01..ACC-05)', () => {
  it('ACC-01: GET /api/auth/config exposes openSignup and multi-provider flags', async () => {
    const res = await req('/api/auth/config');
    assert.equal(res.status, 200);
    assert.equal(res.json.social, true);
    assert.equal(res.json.codeLogin, true);
    assert.equal(res.json.openSignup, true);
    assert.deepEqual(res.json.providers, {
      google: true,
      github: true,
      facebook: true,
      emailPassword: true,
      inviteCode: true,
    });
  });

  it('ACC-02: enforces case-insensitive handle uniqueness (409 HANDLE_TAKEN) and persists extended profile & preferences', async () => {
    const alice = await req('/api/login', { body: { code: 'alice-k' }, headers: CSRF });
    const bob = await req('/api/login', { body: { code: 'bob-k' }, headers: CSRF });
    assert.equal(alice.status, 200);
    assert.equal(bob.status, 200);

    // Invalid short handle rejected
    const badHandle = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { handle: 'ab' },
    });
    assert.equal(badHandle.status, 400);

    // Invalid avatar URL protocol, arbitrary third-party tracker host, and scripted SVG rejected
    const badAvatar = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { avatarUrl: 'javascript:alert(1)' },
    });
    assert.equal(badAvatar.status, 400);

    const trackerAvatar = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { avatarUrl: 'https://evil-tracker.example/pixel.png' },
    });
    assert.equal(trackerAvatar.status, 400);

    const unallowlistedHostAvatar = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { avatarUrl: 'https://avatars.githubusercontent.com/u/1001' },
    });
    assert.equal(unallowlistedHostAvatar.status, 400);

    const xssSvgAvatar = `data:image/svg+xml;base64,${Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64')}`;
    const badSvgRes = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { avatarUrl: xssSvgAvatar },
    });
    assert.equal(badSvgRes.status, 400);

    // Safe local /brand/ path and safe base64 PNG data URI are accepted
    const brandAvatar = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { avatarUrl: '/brand/avatar-default.png' },
    });
    assert.equal(brandAvatar.status, 200);

    const safeDataAvatar = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: {
        avatarUrl:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      },
    });
    assert.equal(safeDataAvatar.status, 200);

    // Invalid non-HTTPS social link rejected
    const badSocial = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { socialLinks: { github: 'http://github.com/alice' } },
    });
    assert.equal(badSocial.status, 400);

    // Valid full profile + preferences update succeeds (allowlisted Google avatar host)
    const updated = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: {
        name: 'Alice Researcher',
        handle: 'Alice_Sec',
        avatarUrl: 'https://lh3.googleusercontent.com/a/alice-1001',
        bio: 'Breaking auth flows and SQLi',
        country: 'VN',
        organization: 'Try2AT Red Team',
        socialLinks: {
          github: 'https://github.com/alicesec',
          linkedin: 'https://linkedin.com/in/alicesec',
          website: 'https://alicesec.dev',
        },
        showOnLeaderboard: true,
        preferredDifficulty: 'practitioner',
        preferences: {
          theme: 'dark',
          defaultLabTtlMinutes: 90,
          mysteryMode: true,
          emailDigest: 'daily',
          weeklyGoalLabs: 7,
        },
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.handle, 'Alice_Sec');
    assert.equal(updated.json.avatarUrl, 'https://lh3.googleusercontent.com/a/alice-1001');
    assert.equal(updated.json.country, 'VN');
    assert.equal(updated.json.organization, 'Try2AT Red Team');
    assert.equal(updated.json.socialLinks.github, 'https://github.com/alicesec');
    assert.equal(updated.json.preferences.defaultLabTtlMinutes, 90);
    assert.equal(updated.json.preferences.mysteryMode, true);
    assert.equal(updated.json.preferences.emailDigest, 'daily');
    assert.equal(updated.json.preferences.weeklyGoalLabs, 7);

    // Relative /avatars/ path also allowed
    const relAvatar = await req('/api/me', {
      method: 'PATCH',
      cookie: bob.cookie,
      headers: CSRF,
      body: { avatarUrl: '/avatars/bob.png', handle: 'bob_ops' },
    });
    assert.equal(relAvatar.status, 200);
    assert.equal(relAvatar.json.avatarUrl, '/avatars/bob.png');

    // Case-insensitive handle collision returns 409 HANDLE_TAKEN
    const conflict = await req('/api/me', {
      method: 'PATCH',
      cookie: bob.cookie,
      headers: CSRF,
      body: { handle: 'alice_sec' },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.code, 'HANDLE_TAKEN');

    // Owner can re-save their own handle with different casing
    const ownUpdate = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { handle: 'alice_sec' },
    });
    assert.equal(ownUpdate.status, 200);
    assert.equal(ownUpdate.json.handle, 'alice_sec');
  });

  it('ACC-03: unauthenticated GET /api/public/users/:handle returns safe portfolio and omits private fields', async () => {
    const alice = await req('/api/login', { body: { code: 'alice-k' }, headers: CSRF });
    const flag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
    const sub = await req('/api/labs/ch01-orders-idor/submit', {
      cookie: alice.cookie,
      headers: CSRF,
      body: { flag },
    });
    assert.equal(sub.status, 200);
    assert.equal(sub.json.correct, true);

    // Unauthenticated lookup (case-insensitive)
    const pub = await req('/api/public/users/ALICE_SEC');
    assert.equal(pub.status, 200);
    assert.equal(pub.json.handle, 'alice_sec');
    assert.equal(pub.json.name, 'Alice Researcher');
    assert.equal(pub.json.country, 'VN');
    assert.equal(pub.json.organization, 'Try2AT Red Team');
    assert.equal(pub.json.socialLinks.github, 'https://github.com/alicesec');
    assert.equal(pub.json.solvedCount, 1);
    assert.equal(pub.json.firstBloods, 1);
    assert.equal(pub.json.tierCounts.apprentice, 1);
    assert.ok(pub.json.xp >= 100);
    assert.ok(pub.json.elo >= 1000);
    assert.equal(typeof pub.json.league, 'string');
    assert.equal(pub.json.rank, 1);
    assert.ok(Array.isArray(pub.json.badges) && pub.json.badges.length > 0);
    assert.ok(Array.isArray(pub.json.certificates));
    assert.ok(Array.isArray(pub.json.recentSolves) && pub.json.recentSolves.length === 1);
    assert.equal(pub.json.recentSolves[0].labId, 'ch01-orders-idor');

    // Verify private fields are NEVER leaked
    assert.equal('email' in pub.json, false);
    assert.equal('ipHash' in pub.json, false);
    assert.equal('sessions' in pub.json, false);
    assert.equal('apiTokens' in pub.json, false);
    assert.equal('preferences' in pub.json, false);
    assert.equal('identities' in pub.json, false);
    assert.equal('lastLoginAt' in pub.json, false);

    // Opting out of leaderboard sets rank to null while keeping portfolio visible
    await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: { showOnLeaderboard: false },
    });
    const pubOptedOut = await req('/api/public/users/alice_sec');
    assert.equal(pubOptedOut.status, 200);
    assert.equal(pubOptedOut.json.rank, null);

    // Unknown or disabled user returns 404
    const missing = await req('/api/public/users/does_not_exist');
    assert.equal(missing.status, 404);

    await store.putUser({ id: 'u_bob', name: 'Bob', role: 'student', disabled: true });
    const disabledPub = await req('/api/public/users/bob_ops');
    assert.equal(disabledPub.status, 404);
  });

  it('ACC-04: API Token lifecycle (create once, Bearer auth, list without hash, revoke -> 401)', async () => {
    const charlie = await req('/api/login', { body: { code: 'charlie-k' }, headers: CSRF });
    assert.equal(charlie.status, 200);

    // Create token
    const created = await req('/api/me/tokens', {
      method: 'POST',
      cookie: charlie.cookie,
      headers: CSRF,
      body: {
        name: 'CLI Automation Key',
        scopes: ['read:profile', 'read:labs', 'cli:full'],
        expiresInDays: 30,
      },
    });
    assert.equal(created.status, 201);
    assert.match(created.json.token, /^try2at_[0-9a-f]{32}$/);
    assert.equal(created.json.name, 'CLI Automation Key');
    assert.equal('tokenHash' in created.json, false);

    const plaintext = created.json.token as string;
    const tokenId = created.json.id as string;

    // List tokens omits plaintext and tokenHash
    const listed = await req('/api/me/tokens', { cookie: charlie.cookie });
    assert.equal(listed.status, 200);
    assert.equal(listed.json.tokens.length, 1);
    assert.equal(listed.json.tokens[0].id, tokenId);
    assert.equal('token' in listed.json.tokens[0], false);
    assert.equal('tokenHash' in listed.json.tokens[0], false);
    assert.equal(listed.json.tokens[0].lastUsedAt, null);

    // Authenticate with Authorization: Bearer try2at_... (GET and PATCH without cookie or CSRF header)
    const bearerMe = await req('/api/me', {
      headers: { authorization: `Bearer ${plaintext}` },
    });
    assert.equal(bearerMe.status, 200);
    assert.equal(bearerMe.json.id, 'u_charlie');

    const bearerPatch = await req('/api/me', {
      method: 'PATCH',
      headers: { authorization: `Bearer ${plaintext}` },
      body: { bio: 'Updated from CLI token' },
    });
    assert.equal(bearerPatch.status, 200);
    assert.equal(bearerPatch.json.bio, 'Updated from CLI token');

    // lastUsedAt is now populated
    const listedAfterUse = await req('/api/me/tokens', { cookie: charlie.cookie });
    assert.ok(typeof listedAfterUse.json.tokens[0].lastUsedAt === 'number');

    // Revoke token
    const revoked = await req(`/api/me/tokens/${tokenId}`, {
      method: 'DELETE',
      cookie: charlie.cookie,
      headers: CSRF,
    });
    assert.equal(revoked.status, 200);
    assert.equal(revoked.json.ok, true);

    // Revoked token is immediately rejected with 401
    const rejected = await req('/api/me', {
      headers: { authorization: `Bearer ${plaintext}` },
    });
    assert.equal(rejected.status, 401);

    // A token does only what its permissions say.
    const readOnly = await req('/api/me/tokens', {
      method: 'POST',
      cookie: charlie.cookie,
      headers: CSRF,
      body: { name: 'Read only', scopes: ['read:labs'] },
    });
    const withToken = (path: string, method = 'GET') =>
      req(path, {
        method,
        headers: { authorization: `Bearer ${readOnly.json.token}` },
        ...(method === 'GET' ? {} : { body: {} }),
      });
    assert.equal((await withToken('/api/labs')).status, 200);
    assert.equal((await withToken('/api/labs/ch01-orders-idor')).status, 200);
    for (const [path, method] of [
      ['/api/me', 'GET'],
      ['/api/me', 'PATCH'],
      ['/api/me', 'DELETE'],
      ['/api/me/tokens', 'POST'],
      ['/api/labs/ch01-orders-idor/launch', 'POST'],
    ] as const) {
      const refused = await withToken(path, method);
      assert.deepEqual([refused.status, refused.json.code], [403, 'token_scope'], path);
    }
  });

  it('ACC-05: records sessions, lists current/others, revokes sessions, and returns security audit overview', async () => {
    const s1 = await req('/api/auth/social', {
      headers: { ...CSRF, 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0' },
      body: { idToken: 'valid-google-token-1234567890' },
    });
    assert.equal(s1.status, 200);

    const s2 = await req('/api/auth/social', {
      headers: { ...CSRF, 'user-agent': 'Mozilla/5.0 (Macintosh) Firefox/131.0' },
      body: { idToken: 'valid-google-token-1234567890' },
    });
    assert.equal(s2.status, 200);

    // List sessions using s2 cookie
    const sessList = await req('/api/me/sessions', { cookie: s2.cookie });
    assert.equal(sessList.status, 200);
    assert.equal(sessList.json.sessions.length, 2);
    assert.equal(sessList.json.sessions.filter((s: any) => s.current === true).length, 1);
    assert.equal('ipHash' in sessList.json.sessions[0], false);

    // Revoke all other sessions from s2
    const revokeOthers = await req('/api/me/sessions/revoke-others', {
      method: 'POST',
      cookie: s2.cookie,
      headers: CSRF,
    });
    assert.equal(revokeOthers.status, 200);
    assert.equal(revokeOthers.json.revokedCount, 1);

    // s1 is now rejected with 401 while s2 remains valid
    const s1Check = await req('/api/me', { cookie: s1.cookie });
    assert.equal(s1Check.status, 401);
    const s2Check = await req('/api/me', { cookie: s2.cookie });
    assert.equal(s2Check.status, 200);

    // Security overview returns linked Google provider and audit log
    const sec = await req('/api/me/security', { cookie: s2.cookie });
    assert.equal(sec.status, 200);
    const googleProv = sec.json.linkedProviders.find((p: any) => p.provider === 'google.com');
    assert.equal(googleProv?.linked, true);
    assert.equal(sec.json.activeSessionsCount, 1);
    assert.ok(Array.isArray(sec.json.auditLog) && sec.json.auditLog.length >= 2);
    assert.ok(sec.json.auditLog.some((ev: any) => ev.type === 'session_revoked'));

    // Revoke current session explicitly
    const currentSess = sessList.json.sessions.find((s: any) => s.current);
    const delCurrent = await req(`/api/me/sessions/${currentSess.id}`, {
      method: 'DELETE',
      cookie: s2.cookie,
      headers: CSRF,
    });
    assert.equal(delCurrent.status, 200);
    const s2After = await req('/api/me', { cookie: s2.cookie });
    assert.equal(s2After.status, 401);
  });
});
