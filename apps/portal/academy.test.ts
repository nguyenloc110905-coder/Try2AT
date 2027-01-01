import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { flagFor, labSecret } from '../../core/crypto.ts';
import type { IdentityVerifier } from '../../core/identity.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { buildRollingQuarterlySeasons } from './ranking.ts';

const ORIGIN = 'http://localhost:3001';
const MASTER = 'b'.repeat(64);
const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

let srv: Server;
let base: string;
let store: MemoryStore;

const fakeVerifier: IdentityVerifier = {
  async verify(token) {
    if (token === 'valid-github-token-1234567890') {
      return {
        provider: 'github.com',
        uid: 'gh_42',
        email: 'alex@example.com',
        name: 'Alex Security',
        key: 'github.com_gh_42',
      };
    }
    return null;
  },
};

async function req(
  path: string,
  o: { method?: string; body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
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
    INVITES: 'alice-c:u_alice:Alice,bob-c:u_bob:Bob,staff-c:u_staff:Staff:staff',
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

describe('Commercial academy APIs (Ranking, Progress Analytics, Bookmarks, Profile, Open Social)', () => {
  it('preserves concurrent changes across topics and uses commit order for updates to one field', async () => {
    const first = await req('/api/login', { body: { code: 'alice-c' }, headers: CSRF });
    const second = await req('/api/login', { body: { code: 'alice-c' }, headers: CSRF });
    const change = (cookie: string, slug: string, body: unknown) =>
      req(`/api/me/topic-progress/${slug}`, { method: 'PATCH', body, cookie, headers: CSRF });

    const responses = await Promise.all([
      change(first.cookie, 'access-control', { kind: 'read', read: true }),
      change(second.cookie, 'authentication', { kind: 'read', read: true }),
      change(second.cookie, 'access-control', { kind: 'checklist', index: 1, checked: true }),
    ]);
    assert.deepEqual(
      responses.map((response) => response.status),
      [200, 200, 200],
    );
    let saved = (await req('/api/me/topic-progress', { cookie: first.cookie })).json.topics;
    assert.equal(saved['access-control'].read, true);
    assert.equal(saved.authentication.read, true);
    assert.deepEqual(saved['access-control'].checklistDone, [1]);

    const unread = await change(first.cookie, 'access-control', { kind: 'read', read: false });
    assert.equal(unread.status, 200);
    await change(second.cookie, 'access-control', { kind: 'quiz', score: 2, total: 2 });
    saved = (await req('/api/me/topic-progress', { cookie: second.cookie })).json.topics;
    assert.equal(saved['access-control'].read, false);
    assert.equal(saved['access-control'].readAt, undefined);
    assert.equal(saved['access-control'].quizMastered, true);
    assert.deepEqual(saved['access-control'].checklistDone, [1]);
    assert.equal(saved['access-control'].revision, 4);
    assert.equal(saved.authentication.read, true);
  });

  it('updates profile handle, bio, leaderboard opt-in, and preferred difficulty', async () => {
    const alice = await req('/api/login', { body: { code: 'alice-c' }, headers: CSRF });
    assert.equal(alice.status, 200);
    const updated = await req('/api/me', {
      method: 'PATCH',
      cookie: alice.cookie,
      headers: CSRF,
      body: {
        name: 'Alice Nguyen',
        handle: 'alice_sec',
        bio: 'Web security researcher',
        showOnLeaderboard: true,
        preferredDifficulty: 'practitioner',
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.handle, 'alice_sec');
    assert.equal(updated.json.bio, 'Web security researcher');
    assert.equal(updated.json.preferredDifficulty, 'practitioner');
  });

  it('supports bookmarking and unbookmarking live labs', async () => {
    const alice = await req('/api/login', { body: { code: 'alice-c' }, headers: CSRF });
    const add = await req('/api/labs/ch01-orders-idor/bookmark', {
      method: 'POST',
      cookie: alice.cookie,
      headers: CSRF,
    });
    assert.equal(add.status, 201);
    const list = await req('/api/bookmarks', { cookie: alice.cookie });
    assert.equal(list.status, 200);
    assert.equal(list.json.bookmarks.length, 1);
    assert.equal(list.json.bookmarks[0].labId, 'ch01-orders-idor');

    const del = await req('/api/labs/ch01-orders-idor/bookmark', {
      method: 'DELETE',
      cookie: alice.cookie,
      headers: CSRF,
    });
    assert.equal(del.status, 200);
    const listAfter = await req('/api/bookmarks', { cookie: alice.cookie });
    assert.equal(listAfter.json.bookmarks.length, 0);
  });

  it('computes leaderboard ranking, respects opt-out, and returns learner analytics', async () => {
    const alice = await req('/api/login', { body: { code: 'alice-c' }, headers: CSRF });
    const bob = await req('/api/login', { body: { code: 'bob-c' }, headers: CSRF });

    const beforeOptIn = await req('/api/leaderboard', { cookie: alice.cookie });
    assert.equal(
      beforeOptIn.json.entries.some((entry: any) => entry.uid === 'u_bob'),
      false,
    );
    for (const cookie of [alice.cookie, bob.cookie]) {
      const consent = await req('/api/me', {
        method: 'PATCH',
        cookie,
        headers: CSRF,
        body: { showOnLeaderboard: true },
      });
      assert.equal(consent.status, 200);
    }

    // Alice solves ch01-orders-idor
    const flag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_alice');
    const sub = await req('/api/labs/ch01-orders-idor/submit', {
      cookie: alice.cookie,
      headers: CSRF,
      body: { flag },
    });
    assert.equal(sub.status, 200);
    assert.equal(sub.json.correct, true);

    const lb = await req('/api/leaderboard', { cookie: alice.cookie });
    assert.equal(lb.status, 200);
    assert.ok(lb.json.entries.length >= 2);
    assert.equal(lb.json.entries[0].uid, 'u_alice');
    // 100 base + 75 First Blood + 25 Precision (0 wrongSubmits) + 20 Speed (<=15m) = 220 XP
    assert.equal(lb.json.entries[0].points, 220);
    assert.equal(lb.json.entries[0].firstBloods, 1);
    assert.equal(lb.json.entries[0].league, 'Bronze');
    assert.ok(lb.json.entries[0].eloRating > 1000);
    assert.equal(lb.json.me.rank, 1);
    assert.equal(lb.json.myEntry.rank, 1);
    assert.ok(Array.isArray(lb.json.aroundMe) && lb.json.aroundMe.length >= 1);
    assert.equal(lb.json.season.id, buildRollingQuarterlySeasons()[0]!.id);

    // Bob opts out of leaderboard
    await req('/api/me', {
      method: 'PATCH',
      cookie: bob.cookie,
      headers: CSRF,
      body: { showOnLeaderboard: false },
    });
    const lbAfter = await req('/api/leaderboard', { cookie: alice.cookie });
    assert.equal(
      lbAfter.json.entries.some((e: any) => e.uid === 'u_bob'),
      false,
    );

    const analytics = await req('/api/me/analytics', { cookie: alice.cookie });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.json.totalPoints, 220);
    assert.equal(analytics.json.firstBloods, 1);
    assert.equal(analytics.json.league, 'Bronze');
    assert.ok(analytics.json.eloRating > 1000);
    assert.equal(analytics.json.solvedCount, 1);
    assert.equal(analytics.json.heatmap84Days.length, 84);
    assert.ok(analytics.json.currentStreak >= 1);
    assert.equal(analytics.json.badges.find((b: any) => b.id === 'first-blood')?.unlocked, true);
    assert.ok(analytics.json.dailyFeaturedLab?.id);
  });

  it('allows open Firebase social signup when OPEN_SIGNUP=1', async () => {
    const res = await req('/api/auth/social', {
      headers: CSRF,
      body: { idToken: 'valid-github-token-1234567890' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.name, 'Alex Security');
    assert.equal(res.json.role, 'student');
    assert.equal(res.json.showOnLeaderboard, false);
    assert.ok(res.cookie.includes('psess='));
  });

  it('exposes GET /api/admin/health for staff', async () => {
    const staff = await req('/api/login', { body: { code: 'staff-c' }, headers: CSRF });
    const h = await req('/api/admin/health', { cookie: staff.cookie });
    assert.equal(h.status, 200);
    assert.ok(typeof h.json.total === 'number');
    assert.ok(Array.isArray(h.json.labs));
  });
});
