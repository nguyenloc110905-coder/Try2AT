import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { LabSpec } from '@try2at/lab-contract';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { MemoryStore, type User } from '../../core/store.ts';
import {
  SKILL_DOMAINS,
  computeProcessingAnalytics,
  isoWeekStartUtc,
  type LabProgressPair,
} from './analytics.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { generateCertificatePdf } from './pdf-cert.ts';
import { LEARNING_PATHS } from './routes/academy.ts';

const ORIGIN = 'http://localhost:3001';
const MASTER = 'c'.repeat(64);
const CSRF = { 'x-requested-with': 'fetch', origin: ORIGIN };

function mockLab(id: string, chapter: number, tags: string[], title = id): LabSpec {
  return {
    id,
    chapter,
    title,
    mode: 'guided',
    class: 'A',
    tags,
    dir: '.',
    brief: 'brief.md',
    hints: 'hints.md',
    flagFormat: 'TRY2AT{...}',
  } as unknown as LabSpec;
}

describe('Pure Processing Analytics Engine (analytics.ts)', () => {
  it('computes efficiency telemetry, 8-week velocity, 6-axis skill radar, and adaptive study plan', () => {
    const now = Date.UTC(2026, 11, 16, 12, 0, 0); // Wed Dec 16, 2026
    const thisWeekTs = isoWeekStartUtc(now) + 3600_000;
    const twoWeeksAgoTs = isoWeekStartUtc(now) - 2 * 7 * 86_400_000 + 3600_000;
    const tenWeeksAgoTs = isoWeekStartUtc(now) - 10 * 7 * 86_400_000;

    const user: User = {
      id: 'u_test',
      name: 'Ada Researcher',
      role: 'student',
      preferredDifficulty: 'apprentice',
      preferences: { weeklyGoalLabs: 4 },
    };

    const pairs: LabProgressPair[] = [
      {
        lab: mockLab('ch01-orders-idor', 1, ['idor', 'apprentice'], 'Orders IDOR'),
        progress: {
          firstOpenAt: thisWeekTs - 600_000,
          lastActivityAt: thisWeekTs,
          activeMinutes: 10,
          wrongSubmits: 0,
          solvedAt: thisWeekTs,
        },
      },
      {
        lab: mockLab('ch03-sqli-filter', 3, ['sqli', 'apprentice'], 'SQLi Filter'),
        progress: {
          firstOpenAt: twoWeeksAgoTs - 1_800_000,
          lastActivityAt: twoWeeksAgoTs,
          activeMinutes: 30,
          wrongSubmits: 2,
          solvedAt: twoWeeksAgoTs,
        },
      },
      {
        lab: mockLab('ch04-xss-reflected', 4, ['xss', 'apprentice'], 'Reflected XSS'),
        progress: {
          firstOpenAt: tenWeeksAgoTs - 1_200_000,
          lastActivityAt: tenWeeksAgoTs,
          activeMinutes: 20,
          wrongSubmits: 0,
          solvedAt: tenWeeksAgoTs,
        },
      },
      {
        lab: mockLab('ch02-mfa-bypass', 2, ['mfa', 'apprentice'], 'MFA Bypass'),
        progress: {
          firstOpenAt: thisWeekTs - 300_000,
          lastActivityAt: thisWeekTs,
          activeMinutes: 5,
          wrongSubmits: 1,
        },
      },
      {
        lab: mockLab('ch05-graphql-private', 5, ['graphql', 'apprentice'], 'GraphQL Private'),
        progress: { activeMinutes: 0, wrongSubmits: 0 },
      },
      {
        lab: mockLab('ch06-llm-agency', 6, ['llm', 'expert'], 'LLM Excessive Agency'),
        progress: { activeMinutes: 0, wrongSubmits: 0 },
      },
    ];

    const result = computeProcessingAnalytics({
      user,
      pairs,
      submissions: [
        { uid: 'u_test', labId: 'ch01-orders-idor', value: 'flag', correct: true, ts: thisWeekTs },
        {
          uid: 'u_test',
          labId: 'ch03-sqli-filter',
          value: 'bad',
          correct: false,
          ts: twoWeeksAgoTs - 2000,
        },
        {
          uid: 'u_test',
          labId: 'ch03-sqli-filter',
          value: 'bad2',
          correct: false,
          ts: twoWeeksAgoTs - 1000,
        },
        {
          uid: 'u_test',
          labId: 'ch03-sqli-filter',
          value: 'flag',
          correct: true,
          ts: twoWeeksAgoTs,
        },
        {
          uid: 'u_test',
          labId: 'ch04-xss-reflected',
          value: 'flag',
          correct: true,
          ts: tenWeeksAgoTs,
        },
      ],
      events: [],
      learningPaths: LEARNING_PATHS,
      nowMs: now,
    });

    // Efficiency Telemetry: durations [10, 20, 30] -> median 20, avg 20, fastest 10m
    assert.equal(result.efficiency.medianSolveMinutes, 20);
    assert.equal(result.efficiency.averageSolveMinutes, 20);
    // 2 of 3 solved labs had 0 wrong submits -> 67%
    assert.equal(result.efficiency.firstTryAccuracyPct, 67);
    assert.equal(result.efficiency.totalAttempts, 5);
    assert.equal(result.efficiency.totalActiveMinutes, 65);
    assert.deepEqual(result.efficiency.fastestSolve, {
      labId: 'ch01-orders-idor',
      title: 'Orders IDOR',
      minutes: 10,
    });

    // 8-Week Velocity: exact 8 buckets
    assert.equal(result.weeklyVelocity.length, 8);
    // Current week (index 7) has 1 solve (ch01-orders-idor) + activeMinutes from in-progress ch02-mfa-bypass
    assert.equal(result.weeklyVelocity[7].solves, 1);
    assert.ok(result.weeklyVelocity[7].xpEarned >= 100);
    assert.equal(result.weeklyVelocity[7].activeMinutes, 15);
    // 2 weeks ago (index 5) has 1 solve (ch03-sqli-filter)
    assert.equal(result.weeklyVelocity[5].solves, 1);
    // 10 weeks ago solve is outside the 8-week window
    const total8wSolves = result.weeklyVelocity.reduce((sum, w) => sum + w.solves, 0);
    assert.equal(total8wSolves, 2);

    // 6-Axis Skill Radar
    assert.equal(result.skillRadar.length, 6);
    assert.deepEqual(
      result.skillRadar.map((a) => a.key),
      SKILL_DOMAINS.map((d) => d.key),
    );
    const accessAxis = result.skillRadar.find((a) => a.key === 'access-control')!;
    const apiAxis = result.skillRadar.find((a) => a.key === 'api-cloud')!;
    assert.equal(accessAxis.score, 100);
    assert.equal(apiAxis.score, 0);

    // Adaptive Study Plan
    assert.equal(result.studyPlan.weeklyGoalLabs, 4);
    assert.equal(result.studyPlan.solvesThisWeek, 1);
    assert.equal(result.studyPlan.goalPercent, 25);
    assert.equal(result.studyPlan.goalMet, false);
    assert.equal(result.studyPlan.recommendations.length, 3);
    // First recommendation must be the in-progress lab
    assert.equal(result.studyPlan.recommendations[0].labId, 'ch02-mfa-bypass');
    assert.equal(result.studyPlan.recommendations[0].reasonTag, 'In progress — finish now');
    // Remaining recommendations target 0%-mastery weakest domains
    assert.ok(
      result.studyPlan.recommendations
        .slice(1)
        .every((r) => r.reasonTag.startsWith('Weakest domain:')),
    );
  });

  it('defaults weeklyGoalLabs to 3 when user preferences are omitted', () => {
    const res = computeProcessingAnalytics({
      user: { id: 'u_default', name: 'New Learner', role: 'student' },
      pairs: [],
      submissions: [],
      events: [],
      learningPaths: LEARNING_PATHS,
    });
    assert.equal(res.studyPlan.weeklyGoalLabs, 3);
    assert.equal(res.efficiency.medianSolveMinutes, null);
    assert.equal(res.efficiency.firstTryAccuracyPct, 0);
    assert.equal(res.skillRadar.length, 6);
    assert.equal(res.weeklyVelocity.length, 8);
  });

  it('excludes proLockedLabIds from studyPlan recommendations and reports proLockedRemaining', () => {
    const freeLab = {
      ...mockLab('ch01-orders-idor', 1, ['idor', 'apprentice'], 'Orders IDOR'),
      order: 1,
    } as unknown as LabSpec;
    const freeLab2 = {
      ...mockLab('ch01-admin-access', 1, ['access-control', 'apprentice'], 'Admin Access'),
      order: 3,
    } as unknown as LabSpec;
    const proLab = mockLab(
      'ch01-checkout-workflow',
      1,
      ['business-logic', 'practitioner'],
      'Checkout Workflow',
    );

    const resWithFreeLeft = computeProcessingAnalytics({
      user: { id: 'u_free', name: 'Free Learner', role: 'student' },
      pairs: [
        { lab: freeLab, progress: { activeMinutes: 0, wrongSubmits: 0 } },
        { lab: freeLab2, progress: { activeMinutes: 0, wrongSubmits: 0 } },
        { lab: proLab, progress: { activeMinutes: 0, wrongSubmits: 0 } },
      ],
      submissions: [],
      events: [],
      learningPaths: LEARNING_PATHS,
      proLockedLabIds: new Set(['ch01-checkout-workflow']),
    });

    assert.equal(resWithFreeLeft.studyPlan.recommendations[0]?.labId, 'ch01-orders-idor');
    assert.equal(
      resWithFreeLeft.studyPlan.recommendations.some((r) => r.labId === 'ch01-checkout-workflow'),
      false,
    );
    assert.equal(resWithFreeLeft.studyPlan.proLockedRemaining, 1);

    // When all Free labs are solved, recommendations is empty and proLockedRemaining signals upgrade prompt
    const resAllFreeSolved = computeProcessingAnalytics({
      user: { id: 'u_free', name: 'Free Learner', role: 'student' },
      pairs: [
        { lab: freeLab, progress: { activeMinutes: 5, wrongSubmits: 0, solvedAt: Date.now() } },
        { lab: freeLab2, progress: { activeMinutes: 5, wrongSubmits: 0, solvedAt: Date.now() } },
        { lab: proLab, progress: { activeMinutes: 0, wrongSubmits: 0 } },
      ],
      submissions: [],
      events: [],
      learningPaths: LEARNING_PATHS,
      proLockedLabIds: new Set(['ch01-checkout-workflow']),
    });

    assert.equal(resAllFreeSolved.studyPlan.recommendations.length, 0);
    assert.equal(resAllFreeSolved.studyPlan.proLockedRemaining, 1);
  });
});

describe('Zero-Dependency PDF 1.4 Certificate Generator (pdf-cert.ts)', () => {
  it('generates a valid PDF 1.4 binary buffer embedding certId, recipient name, and verification URL', () => {
    const pdf = generateCertificatePdf({
      certId: 'T2A-OWASPC-9F42A1B3',
      recipientName: 'Nguyễn Minh Quân',
      recipientHandle: 'minhquan_sec',
      pathTitle: 'OWASP Web Security Core',
      issuedAt: Date.UTC(2026, 11, 15, 0, 0, 0),
      solvedCount: 6,
      verificationUrl: '/verify/T2A-OWASPC-9F42A1B3',
    });

    assert.ok(Buffer.isBuffer(pdf));
    assert.equal(pdf.subarray(0, 8).toString('ascii'), '%PDF-1.4');
    const text = pdf.toString('latin1');
    assert.ok(text.trimEnd().endsWith('%%EOF'));
    assert.ok(text.includes('xref\n'));
    assert.ok(text.includes('startxref\n'));
    assert.ok(text.includes('T2A-OWASPC-9F42A1B3'));
    assert.ok(text.includes('Nguyen Minh Quan'));
    assert.ok(text.includes('@minhquan_sec'));
    assert.ok(text.includes('OWASP Web Security Core'));
    assert.ok(text.includes('/verify/T2A-OWASPC-9F42A1B3'));
  });
});

describe('Processing, Paths, Activity, PDF & Public Certificate APIs', () => {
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
    const contentType = r.headers.get('content-type') ?? '';
    const buf = Buffer.from(await r.arrayBuffer());
    const json = contentType.includes('application/json')
      ? (JSON.parse(buf.toString('utf8')) as any)
      : null;
    return {
      status: r.status,
      contentType,
      contentDisposition: r.headers.get('content-disposition') ?? '',
      buf,
      json,
      cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  }

  before(async () => {
    store = new MemoryStore();
    const cfg = loadConfig({
      MASTER_SECRET: MASTER,
      INVITES: 'alice-c:u_alice:Alice Nguyen',
      ALLOW_UNVERIFIED: '1',
      WEB_ORIGIN: ORIGIN,
      LAB_URL_TEMPLATE: 'http://localhost:3100/{lab}',
    });
    srv = createApp(cfg, store).listen(0);
    base = `http://127.0.0.1:${(srv.address() as any).port}`;
  });

  after(() => srv.close());

  it('serves /api/paths, /api/paths/:pathId, /api/me/activity, weekly goal updates, PDF download, and public verification', async () => {
    const login = await req('/api/login', { body: { code: 'alice-c' }, headers: CSRF });
    assert.equal(login.status, 200);
    const cookie = login.cookie;
    await store.saveEntitlement({
      uid: 'u_alice',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: Date.now(),
    });

    // Update handle & weeklyGoalLabs via PATCH /api/me
    const patched = await req('/api/me', {
      method: 'PATCH',
      cookie,
      headers: CSRF,
      body: { handle: 'alice_sec', preferences: { weeklyGoalLabs: 5 } },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.preferences.weeklyGoalLabs, 5);

    // Launch + solve every live lab in the owasp-core path to trigger automatic certificate issuance
    const owaspPath = LEARNING_PATHS.find((p) => p.id === 'owasp-core')!;
    const pathBefore = await req('/api/paths/owasp-core', { cookie });
    assert.equal(pathBefore.status, 200);
    assert.equal(pathBefore.json.id, 'owasp-core');
    assert.equal(pathBefore.json.completed, false);
    assert.ok(
      Array.isArray(pathBefore.json.steps) &&
        pathBefore.json.steps.length === owaspPath.labIds.length,
    );
    assert.equal(pathBefore.json.steps[0].availability, 'live');
    assert.equal(pathBefore.json.steps[0].status, 'not_started');

    const missingPath = await req('/api/paths/does-not-exist', { cookie });
    assert.equal(missingPath.status, 404);

    // Launch first lab and solve all live labs in owasp-core
    const liveIds = pathBefore.json.steps
      .filter((s: any) => s.availability === 'live')
      .map((s: any) => s.labId as string);
    assert.ok(liveIds.length > 0);

    const launchRes = await req(`/api/labs/${liveIds[0]}/launch`, {
      method: 'POST',
      cookie,
      headers: CSRF,
    });
    assert.equal(launchRes.status, 200);

    for (const labId of liveIds) {
      const flag = flagFor(labSecret(MASTER, labId), 'u_alice');
      const sub = await req(`/api/labs/${labId}/submit`, {
        method: 'POST',
        cookie,
        headers: CSRF,
        body: { flag },
      });
      assert.equal(sub.status, 200);
      assert.equal(sub.json.correct, true);
    }

    // Verify GET /api/paths & GET /api/paths/owasp-core reflect 100% completion + issued cert
    const allPaths = await req('/api/paths', { cookie });
    assert.equal(allPaths.status, 200);
    assert.equal(allPaths.json.paths.length, LEARNING_PATHS.length);

    const pathAfter = await req('/api/paths/owasp-core', { cookie });
    assert.equal(pathAfter.status, 200);
    assert.equal(pathAfter.json.completed, true);
    assert.equal(pathAfter.json.percent, 100);
    assert.equal(pathAfter.json.certificateEligible, true);
    assert.ok(
      typeof pathAfter.json.certificateId === 'string' &&
        pathAfter.json.certificateId.startsWith('T2A-'),
    );
    const certId: string = pathAfter.json.certificateId;

    // Verify GET /api/me/analytics exposes new processing telemetry + updated weekly goal
    const analytics = await req('/api/me/analytics', { cookie });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.json.studyPlan.weeklyGoalLabs, 5);
    assert.equal(analytics.json.studyPlan.solvesThisWeek, liveIds.length);
    assert.equal(analytics.json.studyPlan.goalMet, liveIds.length >= 5);
    assert.equal(analytics.json.skillRadar.length, 6);
    assert.equal(analytics.json.weeklyVelocity.length, 8);
    assert.equal(analytics.json.efficiency.firstTryAccuracyPct, 100);
    assert.ok(analytics.json.efficiency.fastestSolve !== null);

    // Verify GET /api/me/activity?type=solve filters properly
    const solveActivity = await req('/api/me/activity?type=solve&limit=20', { cookie });
    assert.equal(solveActivity.status, 200);
    assert.equal(solveActivity.json.type, 'solve');
    assert.equal(solveActivity.json.items.length, liveIds.length);
    assert.ok(
      solveActivity.json.items.every(
        (i: any) => i.type === 'solve' && i.labTitle && i.xpAwarded > 0,
      ),
    );

    const allActivity = await req('/api/me/activity?type=all&limit=50', { cookie });
    assert.equal(allActivity.status, 200);
    assert.ok(allActivity.json.items.some((i: any) => i.type === 'login'));
    assert.ok(allActivity.json.items.some((i: any) => i.type === 'launch'));
    assert.ok(allActivity.json.items.some((i: any) => i.type === 'solve'));

    // Verify GET /api/certificates/:certId/pdf returns valid PDF binary
    const pdfRes = await req(`/api/certificates/${encodeURIComponent(certId)}/pdf`, { cookie });
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.contentType.includes('application/pdf'));
    assert.ok(pdfRes.contentDisposition.includes(`Try2AT-Certificate-${certId}.pdf`));
    assert.equal(pdfRes.buf.subarray(0, 8).toString('ascii'), '%PDF-1.4');
    const pdfStr = pdfRes.buf.toString('latin1');
    assert.ok(pdfStr.trimEnd().endsWith('%%EOF'));
    assert.ok(pdfStr.includes(certId));
    assert.ok(pdfStr.includes('Alice Nguyen'));

    // Verify UNAUTHENTICATED public verification endpoint GET /api/public/certificates/:certId
    const pub = await req(`/api/public/certificates/${encodeURIComponent(certId)}`); // NO cookie!
    assert.equal(pub.status, 200);
    assert.equal(pub.json.valid, true);
    assert.equal(pub.json.certId, certId);
    assert.equal(pub.json.recipientName, 'Alice Nguyen');
    assert.equal(pub.json.recipientHandle, 'alice_sec');
    assert.equal(pub.json.pathTitle, 'OWASP Web Security Core');
    assert.equal(pub.json.solvedCount, liveIds.length);
    assert.equal('email' in pub.json, false);
    assert.equal('role' in pub.json, false);
    assert.equal('preferences' in pub.json, false);
    assert.equal('sessions' in pub.json, false);

    // Unknown cert returns 404 without auth
    const pubMissing = await req('/api/public/certificates/T2A-UNKNOWN-00000000');
    assert.equal(pubMissing.status, 404);
  });
});
