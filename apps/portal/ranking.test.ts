import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { ProgressEntry, User } from '../../core/store.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import {
  ELO_BASE,
  ELO_MAX,
  FIRST_BLOOD_BONUS,
  LEAGUES,
  PRECISION_BONUS,
  SPEED_BONUS,
  computeEloRating,
  computeFirstBloodMap,
  computeLeaderboard,
  leagueForPoints,
  isUserRanked,
  scoreSolve,
  buildRollingQuarterlySeasons,
} from './ranking.ts';

const MOCK_LABS = [
  {
    id: 'ch01-orders-idor',
    title: 'Customer Orders IDOR',
    mode: 'guided' as const,
    tags: ['idor'],
  },
  {
    id: 'ch01-checkout-workflow',
    title: 'Checkout Workflow Skip',
    mode: 'guided' as const,
    tags: ['business-logic'],
  },
  { id: 'ch03-sqli-filter', title: 'Catalog SQLi Filter', mode: 'guided' as const, tags: ['sqli'] },
  {
    id: 'ch03-sqli-union',
    title: 'UNION SQLi Extraction',
    mode: 'guided' as const,
    tags: ['sqli'],
  },
  { id: 'ch04-xss-reflected', title: 'Reflected XSS', mode: 'guided' as const, tags: ['xss'] },
  {
    id: 'ch06-llm-agency',
    title: 'LLM Excessive Agency',
    mode: 'capstone' as const,
    tags: ['llm'],
  },
];

const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const DAY = 86_400_000;

describe('Ranking Engine — Unit Tests (RNK-01..RNK-03)', () => {
  it('requires explicit leaderboard consent and honors either opt-out flag', () => {
    assert.equal(isUserRanked({}), false);
    assert.equal(isUserRanked({ showOnLeaderboard: true }), true);
    assert.equal(isUserRanked({ leaderboardOptIn: true }), true);
    assert.equal(isUserRanked({ showOnLeaderboard: true, leaderboardOptIn: false }), false);
    assert.equal(isUserRanked({ showOnLeaderboard: false, leaderboardOptIn: true }), false);
  });
  it('computes base XP, First Blood (+75), Precision (+25), and Speed (+20) bonuses accurately', () => {
    const perfectFirstBlood = scoreSolve({
      difficulty: 'apprentice',
      wrongSubmits: 0,
      activeMinutes: 8,
      isFirstBlood: true,
    });
    assert.equal(perfectFirstBlood.basePoints, 100);
    assert.equal(perfectFirstBlood.firstBloodBonus, FIRST_BLOOD_BONUS);
    assert.equal(perfectFirstBlood.precisionBonus, PRECISION_BONUS);
    assert.equal(perfectFirstBlood.speedBonus, SPEED_BONUS);
    assert.equal(perfectFirstBlood.totalPoints, 220);

    const slowRetryPractitioner = scoreSolve({
      difficulty: 'practitioner',
      wrongSubmits: 3,
      activeMinutes: 42,
      isFirstBlood: false,
    });
    assert.equal(slowRetryPractitioner.basePoints, 250);
    assert.equal(slowRetryPractitioner.firstBloodBonus, 0);
    assert.equal(slowRetryPractitioner.precisionBonus, 0);
    assert.equal(slowRetryPractitioner.speedBonus, 0);
    assert.equal(slowRetryPractitioner.totalPoints, 250);

    const cleanSlowExpert = scoreSolve({
      difficulty: 'expert',
      wrongSubmits: 0,
      activeMinutes: 20,
      isFirstBlood: false,
    });
    assert.equal(cleanSlowExpert.totalPoints, 525);
  });

  it('awards First Blood strictly to the earliest solver and excludes opted-out/disabled users', () => {
    const users: User[] = [
      { id: 'u_early_optout', name: 'Hidden', role: 'student', leaderboardOptIn: false },
      {
        id: 'u_alice',
        name: 'Alice',
        handle: 'alice_sec',
        role: 'student',
        showOnLeaderboard: true,
      },
      { id: 'u_bob', name: 'Bob', handle: 'bob_ops', role: 'student', showOnLeaderboard: true },
      { id: 'u_disabled', name: 'Banned', role: 'student', disabled: true },
    ];
    const progress: ProgressEntry[] = [
      {
        uid: 'u_early_optout',
        labId: 'ch01-orders-idor',
        progress: { activeMinutes: 5, wrongSubmits: 0, solvedAt: NOW - 5 * DAY },
      },
      {
        uid: 'u_disabled',
        labId: 'ch01-orders-idor',
        progress: { activeMinutes: 5, wrongSubmits: 0, solvedAt: NOW - 4 * DAY },
      },
      {
        uid: 'u_bob',
        labId: 'ch01-orders-idor',
        progress: { activeMinutes: 10, wrongSubmits: 1, solvedAt: NOW - 2 * DAY },
      },
      {
        uid: 'u_alice',
        labId: 'ch01-orders-idor',
        progress: { activeMinutes: 12, wrongSubmits: 0, solvedAt: NOW - 3 * DAY },
      },
    ];

    const fbMap = computeFirstBloodMap(users, progress, MOCK_LABS);
    const winner = fbMap.get('ch01-orders-idor');
    assert.ok(winner);
    assert.equal(winner.uid, 'u_alice');
    assert.equal(winner.bonusXp, 75);

    const lb = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      nowMs: NOW,
    });
    assert.equal(lb.totalRanked, 2); // opt-out & disabled excluded
    assert.equal(lb.items[0].uid, 'u_alice');
    assert.equal(lb.items[0].firstBloods, 1);
    assert.equal(lb.items[0].firstBloodBonus, 75);
    assert.equal(lb.items[0].points, 100 + 75 + 25 + 20);

    assert.equal(lb.items[1].uid, 'u_bob');
    assert.equal(lb.items[1].firstBloods, 0);
    assert.equal(lb.items[1].firstBloodBonus, 0);
    assert.equal(lb.items[1].points, 100 + 20); // wrongSubmits=1 so no precision, activeMinutes=10 so speed +20
  });

  it('computes ELO rating with streak cap and maps competitive leagues + next-league progress', () => {
    const rookie = computeEloRating({
      apprenticeSolved: 0,
      practitionerSolved: 0,
      expertSolved: 0,
      cleanSolves: 0,
      fastSolves: 0,
      firstBloods: 0,
      streak: 0,
    });
    assert.equal(rookie.rating, ELO_BASE);
    assert.equal(rookie.tier, 'Initiate');

    const veteran = computeEloRating({
      apprenticeSolved: 3,
      practitionerSolved: 2,
      expertSolved: 1,
      cleanSolves: 5,
      fastSolves: 4,
      firstBloods: 2,
      streak: 5,
    });
    // 1000 + 3*35 + 2*80 + 1*160 + 5*12 + 4*8 + 2*25 + 5*10 = 1617
    assert.equal(veteran.rating, 1617);
    assert.equal(veteran.tier, 'Specialist');

    const capped = computeEloRating({
      apprenticeSolved: 50,
      practitionerSolved: 50,
      expertSolved: 50,
      cleanSolves: 100,
      fastSolves: 100,
      firstBloods: 50,
      streak: 100,
    });
    assert.equal(capped.rating, ELO_MAX);
    assert.equal(capped.tier, 'Grandmaster');

    const bronze = leagueForPoints(200);
    assert.equal(bronze.current.name, 'Bronze');
    assert.equal(bronze.next?.name, 'Silver');
    assert.equal(bronze.pointsToNext, 200);
    assert.equal(bronze.progressPercent, 50);

    const gold = leagueForPoints(1500);
    assert.equal(gold.current.name, 'Gold');
    assert.equal(gold.next?.name, 'Platinum');
    assert.equal(gold.pointsToNext, 500);
    assert.equal(gold.progressPercent, 50);

    const master = leagueForPoints(6000);
    assert.equal(master.current.name, 'Master');
    assert.equal(master.next, null);
    assert.equal(master.pointsToNext, 0);
    assert.equal(master.progressPercent, 100);
  });

  it('supports time windows (all, season, 30d, 7d), topic filter, league filter, search, pagination, promotion zone, and aroundMe', () => {
    const users: User[] = Array.from({ length: 8 }, (_, i) => ({
      id: `u_${i + 1}`,
      name: `Researcher ${i + 1}`,
      handle: `res_${i + 1}`,
      country: i % 2 === 0 ? 'VN' : 'US',
      role: 'student',
      showOnLeaderboard: true,
    }));

    // Create distinct solve profiles across time windows & topics
    const progress: ProgressEntry[] = [
      // u_1: Expert + SQLi in last 7d -> high points (Gold/Silver)
      {
        uid: 'u_1',
        labId: 'ch06-llm-agency',
        progress: { activeMinutes: 10, wrongSubmits: 0, solvedAt: NOW - 1 * DAY },
      },
      {
        uid: 'u_1',
        labId: 'ch03-sqli-union',
        progress: { activeMinutes: 12, wrongSubmits: 0, solvedAt: NOW - 2 * DAY },
      },
      // u_2: SQLi 20 days ago (inside 30d & season, outside 7d)
      {
        uid: 'u_2',
        labId: 'ch03-sqli-filter',
        progress: { activeMinutes: 10, wrongSubmits: 0, solvedAt: NOW - 20 * DAY },
      },
      // u_3: IDOR 50 days ago (inside Season 1 [Oct 1 - Dec 31], outside 30d)
      {
        uid: 'u_3',
        labId: 'ch01-orders-idor',
        progress: { activeMinutes: 10, wrongSubmits: 0, solvedAt: NOW - 50 * DAY },
      },
      // u_4: XSS in Season 0 (Aug 2026 -> outside Season 1, only in 'all')
      {
        uid: 'u_4',
        labId: 'ch04-xss-reflected',
        progress: {
          activeMinutes: 10,
          wrongSubmits: 0,
          solvedAt: Date.parse('2026-08-15T12:00:00.000Z'),
        },
      },
      // u_5..u_8: various smaller scores in last 7d (all in Bronze)
      {
        uid: 'u_5',
        labId: 'ch01-checkout-workflow',
        progress: { activeMinutes: 30, wrongSubmits: 1, solvedAt: NOW - 3 * DAY },
      },
    ];

    // Window = 7d
    const lb7d = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      window: '7d',
      nowMs: NOW,
    });
    assert.equal(lb7d.items.find((x) => x.uid === 'u_1')?.solvedCount, 2);
    assert.equal(lb7d.items.find((x) => x.uid === 'u_2')?.solvedCount, 0);
    assert.equal(lb7d.items.find((x) => x.uid === 'u_3')?.solvedCount, 0);

    // Window = 30d includes u_2, excludes u_3
    const lb30d = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      window: '30d',
      nowMs: NOW,
    });
    assert.equal(lb30d.items.find((x) => x.uid === 'u_2')?.solvedCount, 1);
    assert.equal(lb30d.items.find((x) => x.uid === 'u_3')?.solvedCount, 0);

    // Window = season includes u_3 (50d ago = Oct 28 2026), excludes u_4 (Aug 15 2026)
    const lbSeason = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      window: 'season',
      nowMs: NOW,
    });
    assert.equal(lbSeason.items.find((x) => x.uid === 'u_3')?.solvedCount, 1);
    assert.equal(lbSeason.items.find((x) => x.uid === 'u_4')?.solvedCount, 0);

    // Window = all includes u_4
    const lbAll = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      window: 'all',
      meUid: 'u_4',
      nowMs: NOW,
    });
    assert.equal(lbAll.items.find((x) => x.uid === 'u_4')?.solvedCount, 1);

    // Topic filter = sql-injection
    const lbSqli = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      topic: 'sql-injection',
      nowMs: NOW,
    });
    assert.equal(lbSqli.items[0].uid, 'u_1');
    assert.equal(lbSqli.items[0].solvedCount, 1); // only ch03-sqli-union, not llm
    assert.equal(lbSqli.items[1].uid, 'u_2');
    assert.equal(lbSqli.items[1].solvedCount, 1);

    // Promotion Zone check in Bronze (top 20% of Bronze players with points > 0)
    const bronzePlayers = lbAll.items.filter((x) => x.league === 'Bronze');
    assert.ok(bronzePlayers.length >= 5);
    assert.equal(bronzePlayers[0].zone, 'promotion');
    assert.equal(bronzePlayers[bronzePlayers.length - 1].zone, 'safe');

    // League filter
    const goldOnly = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      league: 'Gold',
      nowMs: NOW,
    });
    assert.ok(goldOnly.items.length >= 1);
    assert.ok(goldOnly.items.every((x) => x.league === 'Gold'));

    // Search q
    const searched = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      q: 'RES_2',
      nowMs: NOW,
    });
    assert.equal(searched.total, 1);
    assert.equal(searched.items[0].uid, 'u_2');

    // Pagination + aroundMe (2 above + self + 2 below)
    const paged = computeLeaderboard({
      users,
      allProgress: progress,
      visibleLabs: MOCK_LABS,
      meUid: 'u_4',
      page: 2,
      limit: 3,
      nowMs: NOW,
    });
    assert.equal(paged.page, 2);
    assert.equal(paged.limit, 3);
    assert.equal(paged.totalPages, 3);
    assert.equal(paged.items.length, 3);
    assert.equal(paged.items[0].rank, 4);

    // aroundMe must include u_4 plus neighbors around u_4's rank
    assert.ok(paged.aroundMe.length >= 3 && paged.aroundMe.length <= 5);
    assert.ok(paged.aroundMe.some((x) => x.uid === 'u_4' && x.isMe));
  });
});

describe('Ranking HTTP Endpoints — Integration Tests (RNK-02..RNK-04)', () => {
  const ORIGIN = 'http://localhost:3001';
  const MASTER = 'c'.repeat(64);
  const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

  let srv: Server;
  let base: string;
  let store: MemoryStore;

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
      INVITES: 'a-code:u_a:Alice Cyber,b-code:u_b:Bob Recon,c-code:u_c:Carol OptOut',
      ALLOW_UNVERIFIED: '1',
      WEB_ORIGIN: ORIGIN,
    });
    srv = createApp(cfg, store).listen(0);
    base = `http://127.0.0.1:${(srv.address() as any).port}`;

    // Seed users + solves directly via store
    await store.putUser({
      id: 'u_a',
      name: 'Alice Cyber',
      handle: 'alice_fb',
      country: 'VN',
      role: 'student',
      leaderboardOptIn: true,
    });
    await store.putUser({
      id: 'u_b',
      name: 'Bob Recon',
      handle: 'bob_recon',
      country: 'US',
      role: 'student',
      leaderboardOptIn: true,
    });
    await store.putUser({
      id: 'u_c',
      name: 'Carol OptOut',
      handle: 'carol_hidden',
      role: 'student',
      leaderboardOptIn: false,
    });

    // Keep both solves inside the current season, even in the first days of a quarter.
    const seasonStart = buildRollingQuarterlySeasons()[0]!.startsAt;
    const t1 = Math.max(Date.now() - 2 * DAY, seasonStart + 1);
    const t2 = Math.max(Date.now() - 1 * DAY, seasonStart + 2);
    await store.putProgress('u_a', 'ch01-orders-idor', {
      activeMinutes: 6,
      wrongSubmits: 0,
      solvedAt: t1,
    });
    await store.putProgress('u_b', 'ch01-orders-idor', {
      activeMinutes: 25,
      wrongSubmits: 2,
      solvedAt: t2,
    });
    await store.putProgress('u_b', 'ch01-checkout-workflow', {
      activeMinutes: 10,
      wrongSubmits: 0,
      solvedAt: t2,
    });
    // Carol solved earlier, but opted out so must not appear in leaderboard or first-bloods
    await store.putProgress('u_c', 'ch01-checkout-workflow', {
      activeMinutes: 3,
      wrongSubmits: 0,
      solvedAt: t1 - DAY,
    });
  });

  after(() => srv.close());

  it('serves enhanced GET /api/leaderboard with filters, search, pagination, and aroundMe', async () => {
    const login = await req('/api/login', { body: { code: 'a-code' }, headers: CSRF });
    assert.equal(login.status, 200);

    const res = await req('/api/leaderboard?window=season&page=1&limit=10', {
      cookie: login.cookie,
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.window, 'season');
    assert.equal(res.json.total, 2); // u_c excluded due to leaderboardOptIn=false
    assert.equal(res.json.items.length, 2);
    assert.equal(res.json.season.id, buildRollingQuarterlySeasons()[0]!.id);
    assert.ok(typeof res.json.season.remainingDays === 'number');
    assert.equal(res.json.leagueSummary.length, LEAGUES.length);
    assert.ok(res.json.availableTopics.length > 0);
    assert.equal(res.json.myEntry.uid, 'u_a');
    assert.equal(res.json.myEntry.firstBloods, 1);
    assert.equal(res.json.aroundMe.length, 2);

    // Search query filter
    const qRes = await req('/api/leaderboard?q=bob_recon', { cookie: login.cookie });
    assert.equal(qRes.status, 200);
    assert.equal(qRes.json.total, 1);
    assert.equal(qRes.json.items[0].uid, 'u_b');

    // Topic filter
    const tRes = await req('/api/leaderboard?topic=business-logic', { cookie: login.cookie });
    assert.equal(tRes.status, 200);
    assert.equal(tRes.json.items[0].uid, 'u_b');
    assert.equal(tRes.json.items[0].firstBloods, 1);
  });

  it('serves GET /api/leaderboard/first-bloods sorted newest-first and privacy-safe', async () => {
    const login = await req('/api/login', { body: { code: 'a-code' }, headers: CSRF });
    const fb = await req('/api/leaderboard/first-bloods?limit=10', { cookie: login.cookie });
    assert.equal(fb.status, 200);
    assert.equal(fb.json.total, 2);
    assert.equal(fb.json.items[0].labId, 'ch01-checkout-workflow');
    assert.equal(fb.json.items[0].handle, 'bob_recon');
    assert.equal(fb.json.items[0].bonusXp, 75);
    assert.equal(fb.json.items[1].labId, 'ch01-orders-idor');
    assert.equal(fb.json.items[1].handle, 'alice_fb');
    assert.equal(
      fb.json.items.some((x: any) => x.uid === 'u_c'),
      false,
    );
  });

  it('serves GET /api/leaderboard/seasons with active season, archived season, and 6 leagues', async () => {
    const login = await req('/api/login', { body: { code: 'a-code' }, headers: CSRF });
    const s = await req('/api/leaderboard/seasons', { cookie: login.cookie });
    assert.equal(s.status, 200);
    assert.equal(s.json.active.status, 'active');
    assert.equal(s.json.active.id, buildRollingQuarterlySeasons()[0]!.id);
    assert.ok(s.json.seasons.length >= 2);
    assert.ok(s.json.seasons.some((x: any) => x.status === 'archived'));
    assert.equal(s.json.leagues.length, 6);
    assert.deepEqual(
      s.json.leagues.map((l: any) => l.name),
      ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master'],
    );
  });
});
