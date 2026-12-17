import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { LabSpec } from '@try2at/lab-contract';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { MissionsService } from './missions.ts';
import { scrubFlagTokens, LOCK_REASON } from './routes/community.ts';

function makeCatalog(): LabSpec[] {
  const mk = (id: string, chapter: number, title: string, tags: string[]): LabSpec =>
    ({
      id,
      chapter,
      title,
      mode: 'guided',
      class: 'A',
      tags,
      brief: `Brief for ${title}`,
      hints: [],
      runtime: { type: 'hub', route: `/${id}` },
    }) as unknown as LabSpec;

  return [
    mk('ch01-orders-idor', 1, 'Customer Orders IDOR', ['idor', 'access-control', 'apprentice']),
    mk('ch01-admin-access', 1, 'Hidden Admin Route', ['access-control', 'apprentice']),
    mk('ch02-jwt-unverified', 2, 'Unverified JWT Claims', ['jwt', 'apprentice']),
    mk('ch03-sqli-filter', 3, 'Catalog Filter SQLi', ['sqli', 'apprentice']),
  ];
}

function makeConfig() {
  return loadConfig({
    MASTER_SECRET: 'test-master-secret-for-missions-community-unit-tests-48chars',
    INTERNAL_API_KEY: 'test-internal-key-for-missions-community-unit-tests',
  });
}

async function startTestServer(opts?: { nowMs?: number }) {
  const store = new MemoryStore();
  let currentNow = opts?.nowMs ?? Date.parse('2026-12-16T12:00:00.000Z'); // Wednesday UTC
  const app = createApp(makeConfig(), store, undefined, {
    catalogOverride: makeCatalog,
    missionsNow: () => currentNow,
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(method: string, path: string, options?: { cookie?: string; body?: unknown }) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'x-requested-with': 'fetch',
        ...(options?.cookie ? { cookie: options.cookie } : {}),
        ...(options?.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    const setCookie = res.headers.get('set-cookie') ?? '';
    return { status: res.status, json, setCookie };
  }

  async function loginAs(code: string, name: string) {
    await store.createInvite({
      code,
      role: 'student',
      createdAt: Date.now(),
      maxUses: 5,
      uses: 0,
    } as never);
    const loginRes = await req('POST', '/api/login', { body: { code, name } });
    if (loginRes.status !== 200) {
      throw new Error(`Code login failed (${loginRes.status}): ${JSON.stringify(loginRes.json)}`);
    }
    const cookie = loginRes.setCookie.split(';')[0];
    const meRes = await req('GET', '/api/me', { cookie });
    return { cookie, uid: meRes.json.id as string };
  }

  return {
    store,
    req,
    loginAs,
    setNow: (ms: number) => {
      currentNow = ms;
    },
    getNow: () => currentNow,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test('scrubFlagTokens strips accidental flag tokens case-insensitively', () => {
  const tokenA = ['FL', 'AG{abc_123_secret}'].join('');
  const tokenB = ['try', '2at{xyz-987}'].join('');
  const result = scrubFlagTokens(`Found ${tokenA} and also ${tokenB} in response.`);
  assert.equal(result.scrubbed, true);
  assert.equal(result.text.includes('abc_123_secret'), false);
  assert.equal(result.text.includes('xyz-987'), false);
  assert.equal(result.text, 'Found [REDACTED_FLAG] and also [REDACTED_FLAG] in response.');
});

test('Daily & Weekly Missions: computation, claim validation, XP award, and duplicate rejection', async () => {
  const now = Date.parse('2026-12-16T12:00:00.000Z'); // Wed
  const env = await startTestServer({ nowMs: now });
  try {
    const { cookie, uid } = await env.loginAs('MISSION-CODE-1', 'Alice Quest');

    // Initial missions state: 0 progress across daily and weekly
    const initRes = await env.req('GET', '/api/me/missions', { cookie });
    assert.equal(initRes.status, 200);
    assert.equal(initRes.json.daily.length, 3);
    assert.equal(initRes.json.weekly.length, 3);
    assert.equal(initRes.json.claimedXpTotal, 0);
    assert.equal(initRes.json.daily[0].completed, false);

    // Claiming uncompleted mission -> 400
    const badClaim = await env.req('POST', '/api/me/missions/daily-launch/claim', { cookie });
    assert.equal(badClaim.status, 400);
    assert.equal(badClaim.json.code, 'mission_incomplete');

    // Claiming unknown mission -> 404
    const unknownClaim = await env.req('POST', '/api/me/missions/not-a-mission/claim', { cookie });
    assert.equal(unknownClaim.status, 404);

    // Baseline analytics totalPoints
    const baseAnalytics = await env.req('GET', '/api/me/analytics', { cookie });
    assert.equal(baseAnalytics.status, 200);
    const basePoints = baseAnalytics.json.totalPoints as number;

    // Record a launch today -> completes daily-launch (+25 XP)
    await env.store.addEvent({ uid, type: 'launch', labId: 'ch01-orders-idor', ts: now - 60_000 });
    const afterLaunch = await env.req('GET', '/api/me/missions', { cookie });
    const dailyLaunch = afterLaunch.json.daily.find((m: { id: string }) => m.id === 'daily-launch');
    assert.equal(dailyLaunch.current, 1);
    assert.equal(dailyLaunch.completed, true);
    assert.equal(dailyLaunch.claimed, false);

    // Claim daily-launch -> 200 + 25 XP awarded
    const claimRes = await env.req('POST', '/api/me/missions/daily-launch/claim', { cookie });
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.json.ok, true);
    assert.equal(claimRes.json.awardedXp, 25);
    assert.equal(claimRes.json.claimedXpTotal, 25);
    const claimedItem = claimRes.json.daily.find((m: { id: string }) => m.id === 'daily-launch');
    assert.equal(claimedItem.claimed, true);

    // Analytics totalPoints reflects claimed mission bonus XP
    const boostedAnalytics = await env.req('GET', '/api/me/analytics', { cookie });
    assert.equal(boostedAnalytics.json.totalPoints, basePoints + 25);
    assert.equal(boostedAnalytics.json.missionBonusXp, 25);

    // Duplicate claim -> 409
    const dupClaim = await env.req('POST', '/api/me/missions/daily-launch/claim', { cookie });
    assert.equal(dupClaim.status, 409);
    assert.equal(dupClaim.json.code, 'already_claimed');

    // Solve 3 distinct labs across 3 consecutive days (Mon, Tue, Wed of same ISO week) across 3 chapters
    const dayMs = 86_400_000;
    await env.store.putProgress(uid, 'ch01-orders-idor', {
      activeMinutes: 8,
      wrongSubmits: 0,
      solvedAt: now - 2 * dayMs,
      firstOpenAt: now - 2 * dayMs - 300_000,
    });
    await env.store.putProgress(uid, 'ch02-jwt-unverified', {
      activeMinutes: 10,
      wrongSubmits: 1,
      solvedAt: now - dayMs,
      firstOpenAt: now - dayMs - 300_000,
    });
    await env.store.putProgress(uid, 'ch03-sqli-filter', {
      activeMinutes: 6,
      wrongSubmits: 0,
      solvedAt: now - 10_000,
      firstOpenAt: now - 200_000,
    });

    const fullState = await env.req('GET', '/api/me/missions', { cookie });
    const byId = new Map<string, { current: number; target: number; completed: boolean }>(
      [...fullState.json.daily, ...fullState.json.weekly].map(
        (m: { id: string; current: number; target: number; completed: boolean }) => [m.id, m],
      ),
    );

    assert.equal(byId.get('daily-solve')?.completed, true);
    assert.equal(byId.get('daily-precision')?.completed, true);
    assert.equal(byId.get('weekly-hat-trick')?.current, 3);
    assert.equal(byId.get('weekly-hat-trick')?.completed, true);
    assert.equal(byId.get('weekly-streak')?.current, 3);
    assert.equal(byId.get('weekly-streak')?.completed, true);
    assert.equal(byId.get('weekly-multi-topic')?.current, 2);
    assert.equal(byId.get('weekly-multi-topic')?.completed, true);

    // Claim weekly-hat-trick (+150 XP)
    const weeklyClaim = await env.req('POST', '/api/me/missions/weekly-hat-trick/claim', {
      cookie,
    });
    assert.equal(weeklyClaim.status, 200);
    assert.equal(weeklyClaim.json.awardedXp, 150);
    assert.equal(weeklyClaim.json.claimedXpTotal, 175);
  } finally {
    await env.close();
  }
});

test('Community Writeups Hub: anti-spoiler gating, solve_required publishing, flag scrubbing, and upvote toggle', async () => {
  const env = await startTestServer();
  try {
    const { cookie, uid } = await env.loginAs('COMM-CODE-1', 'Bob Researcher');

    // Before solving ch01-orders-idor: writeup must be locked with body omitted
    const lockedRes = await env.req(
      'GET',
      '/api/community/writeups?labId=ch01-orders-idor&sort=top',
      { cookie },
    );
    assert.equal(lockedRes.status, 200);
    assert.ok(lockedRes.json.items.length >= 1);
    const lockedItem = lockedRes.json.items[0];
    assert.equal(lockedItem.locked, true);
    assert.equal(lockedItem.lockReason, LOCK_REASON);
    assert.equal('body' in lockedItem, false);
    assert.equal(lockedItem.body, undefined);

    // Authoring before solving -> 403 solve_required
    const longBody =
      '## Methodology\nInspect how the order endpoint validates resource ownership. Always verify the authenticated session subject against the target order owner in the backend repository layer before returning customer records.';
    const deniedPublish = await env.req('POST', '/api/community/writeups', {
      cookie,
      body: {
        labId: 'ch01-orders-idor',
        title: 'Attempting publish before solving lab',
        body: longBody,
      },
    });
    assert.equal(deniedPublish.status, 403);
    assert.equal(deniedPublish.json.code, 'solve_required');

    // Solve ch01-orders-idor
    await env.store.putProgress(uid, 'ch01-orders-idor', {
      activeMinutes: 7,
      wrongSubmits: 0,
      solvedAt: env.getNow(),
    });

    // After solving: writeup unlocks and includes full body
    const unlockedRes = await env.req(
      'GET',
      '/api/community/writeups?labId=ch01-orders-idor&sort=top',
      { cookie },
    );
    assert.equal(unlockedRes.status, 200);
    const unlockedItem = unlockedRes.json.items[0];
    assert.equal(unlockedItem.locked, false);
    assert.equal(unlockedItem.lockReason, null);
    assert.equal(typeof unlockedItem.body, 'string');
    assert.ok(unlockedItem.body.length > 50);

    // Publish writeup with an accidental flag token -> 201 and token automatically scrubbed
    const fakeFlag = ['FL', 'AG{leaked_token_should_be_scrubbed}'].join('');
    const publishRes = await env.req('POST', '/api/community/writeups', {
      cookie,
      body: {
        labId: 'ch01-orders-idor',
        title: 'Clean Ownership Validation Methodology for Order APIs',
        summary: `Verified fix and accidentally pasted ${fakeFlag}`,
        body: `${longBody}\nAccidental token pasted here: ${fakeFlag}. Always scrub secrets before sharing notes.`,
      },
    });
    assert.equal(publishRes.status, 201);
    assert.equal(publishRes.json.flagsScrubbed, true);
    assert.equal(publishRes.json.body.includes('leaked_token_should_be_scrubbed'), false);
    assert.equal(publishRes.json.summary.includes('leaked_token_should_be_scrubbed'), false);
    assert.equal(publishRes.json.body.includes('[REDACTED_FLAG]'), true);
    assert.equal(publishRes.json.locked, false);

    // Validation bounds: short title / short body -> 400
    const invalidRes = await env.req('POST', '/api/community/writeups', {
      cookie,
      body: {
        labId: 'ch01-orders-idor',
        title: 'Short',
        body: 'Too short body.',
      },
    });
    assert.equal(invalidRes.status, 400);

    // Upvote toggle on seeded writeup
    const targetId = unlockedItem.id as string;
    const initialVotes = unlockedItem.upvoteCount as number;

    const upRes = await env.req('POST', `/api/community/writeups/${targetId}/upvote`, { cookie });
    assert.equal(upRes.status, 200);
    assert.equal(upRes.json.upvoted, true);
    assert.equal(upRes.json.upvoteCount, initialVotes + 1);

    const unUpRes = await env.req('POST', `/api/community/writeups/${targetId}/upvote`, { cookie });
    assert.equal(unUpRes.status, 200);
    assert.equal(unUpRes.json.upvoted, false);
    assert.equal(unUpRes.json.upvoteCount, initialVotes);

    // Newest sort returns our newly published writeup first
    const newestRes = await env.req(
      'GET',
      '/api/community/writeups?labId=ch01-orders-idor&sort=newest',
      { cookie },
    );
    assert.equal(newestRes.status, 200);
    assert.equal(newestRes.json.items[0].id, publishRes.json.id);
  } finally {
    await env.close();
  }
});

test('MissionsService exported class exists for direct unit instantiation', () => {
  assert.equal(typeof MissionsService, 'function');
});
