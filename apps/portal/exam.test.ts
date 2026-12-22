import assert from 'node:assert/strict';
import type express from 'express';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import type { Config } from './config.ts';
import { getExamTier, selectLabsForTier } from './exams.ts';

const MASTER = 'exam-engine-test-master-secret-0123456789abcdef';

async function startServer(app: express.Express) {
  const srv = createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const addr = srv.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve()))),
  };
}

function makePortalClient(baseUrl: string, origin = 'http://localhost:3001') {
  let psess = '';
  const captureCookie = (res: Response) => {
    const raw =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : [res.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
    for (const c of raw) {
      const pair = c.split(';')[0] ?? '';
      if (pair.startsWith('psess=')) {
        psess = pair.slice('psess='.length);
      }
    }
  };

  const request = async (
    method: string,
    path: string,
    body?: unknown,
    opts: { withCsrf?: boolean; withAuth?: boolean } = {},
  ) => {
    const withCsrf = opts.withCsrf ?? true;
    const withAuth = opts.withAuth ?? true;
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (withCsrf) {
      headers['x-requested-with'] = 'fetch';
      headers.origin = origin;
    }
    if (withAuth && psess) {
      headers.cookie = `psess=${psess}`;
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    captureCookie(res);
    const bytes = Buffer.from(await res.arrayBuffer());
    const text = bytes.toString('utf8');
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, bytes, text, json };
  };

  return {
    loginWithCode: (code: string) => request('POST', '/api/login', { code }),
    post: (path: string, body: unknown, opts?: { withCsrf?: boolean; withAuth?: boolean }) =>
      request('POST', path, body, opts),
    get: (path: string, opts?: { withCsrf?: boolean; withAuth?: boolean }) =>
      request('GET', path, undefined, opts),
  };
}

describe('BSCP-Style Practical Certification Exam Engine (/api/exams)', () => {
  it('lists tiers, starts timed exam, blocks duplicate active exam (409), enforces zero-hint guard (403), launches stage, grades tenant flags, issues downloadable PDF 1.4 & public cert', async () => {
    const specs = [
      loadLab('ch01-orders-idor'),
      loadLab('ch02-mfa-step'),
      loadLab('ch03-filter-scope'),
      loadLab('ch04-cors-config'),
    ];
    let nowMs = Date.UTC(2026, 4, 1, 10, 0, 0);

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: 'http://127.0.0.1:4100/lab/{lab}',
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-exam-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        [
          'exam-alice',
          { code: 'exam-alice', id: 'u_exam_alice', name: 'Alice Cert', role: 'student' },
        ],
        ['exam-bob', { code: 'exam-bob', id: 'u_exam_bob', name: 'Bob Other', role: 'student' }],
      ]),
    };

    const app = createApp(cfg, store, undefined, {
      catalogOverride: () => specs,
      examNow: () => nowMs,
    });
    const srv = await startServer(app);

    try {
      const alice = makePortalClient(srv.baseUrl);
      const bob = makePortalClient(srv.baseUrl);

      assert.equal((await alice.loginWithCode('exam-alice')).status, 200);
      assert.equal((await bob.loginWithCode('exam-bob')).status, 200);
      await store.saveEntitlement({
        uid: 'u_exam_alice',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: nowMs,
      });
      await store.saveEntitlement({
        uid: 'u_exam_bob',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
        updatedAt: nowMs,
      });

      // 1. List tiers
      const overview0 = await alice.get('/api/exams');
      assert.equal(overview0.status, 200);
      assert.equal(overview0.json.tiers.length, 3);
      assert.deepEqual(
        overview0.json.tiers.map((t: any) => t.id),
        ['tcwa', 'tcwp', 'tcae'],
      );
      assert.equal(overview0.json.tiers[0].durationMinutes, 45);
      assert.equal(overview0.json.tiers[0].stageCount, 2);
      assert.equal(overview0.json.tiers[1].durationMinutes, 90);
      assert.equal(overview0.json.tiers[1].stageCount, 3);
      assert.equal(overview0.json.tiers[2].durationMinutes, 120);
      assert.equal(overview0.json.tiers[2].stageCount, 4);
      assert.equal(overview0.json.activeAttempt, null);
      assert.deepEqual(overview0.json.history, []);

      // 2. Start TCWA timed exam (2 randomized targets, 45 min)
      const started = await alice.post('/api/exams/start', { tierId: 'tcwa' });
      assert.equal(started.status, 201);
      const attempt = started.json;
      assert.equal(attempt.tierId, 'tcwa');
      assert.equal(attempt.status, 'in_progress');
      assert.equal(attempt.durationMinutes, 45);
      assert.equal(attempt.remainingSeconds, 45 * 60);
      assert.equal(attempt.stages.length, 2);
      assert.equal(attempt.stages[0].label, 'Stage 1 — Live Target');
      assert.equal(attempt.stages[1].label, 'Stage 2 — Live Target');
      assert.match(attempt.stages[0].stageToken, /^stg_[0-9a-f]{16}$/);
      assert.match(attempt.stages[1].stageToken, /^stg_[0-9a-f]{16}$/);
      assert.notEqual(attempt.stages[0].stageToken, attempt.stages[1].stageToken);
      // Zero spoilers in active exam stage payload: labId MUST be omitted while in_progress
      assert.equal(attempt.stages[0].labId, undefined);
      assert.equal(attempt.stages[1].labId, undefined);
      assert.equal(attempt.stages[0].tags, undefined);
      assert.equal(attempt.stages[0].hints, undefined);
      assert.equal(attempt.stages[0].title, undefined);
      assert.equal(attempt.stages[0].labTitle, undefined);

      // 3. Reject concurrent duplicate active exam with 409
      const dup = await alice.post('/api/exams/start', { tierId: 'tcwp' });
      assert.equal(dup.status, 409);
      assert.equal(dup.json.code, 'exam_already_active');

      // 4. Tenant isolation: Bob cannot read Alice's attempt
      const bobPeek = await bob.get(`/api/exams/${attempt.id}`);
      assert.equal(bobPeek.status, 404);

      const storedAttempt = await store.getExamAttempt(attempt.id);
      assert.ok(storedAttempt);
      const stage0LabId: string = storedAttempt.stages[0].labId;
      const stage1LabId: string = storedAttempt.stages[1].labId;
      const stage0Token: string = attempt.stages[0].stageToken;
      assert.notEqual(stage0LabId, stage1LabId);
      assert.ok(!attempt.stages[0].workspaceUrl.includes(stage0LabId));
      assert.equal(
        attempt.stages[0].workspaceUrl,
        `/labs/${stage0Token}/workspace?exam=1&examAttempt=${attempt.id}&stage=0`,
      );

      // 5. Strict Zero-Hint Exam Guard while attempt is in_progress
      const hintsRes = await alice.get(`/api/labs/${stage0LabId}/hints`);
      assert.equal(hintsRes.status, 403);
      assert.equal(hintsRes.json.code, 'exam_mode_no_hints');

      const hintGetLevelRes = await alice.get(`/api/labs/${stage0LabId}/hints/0`);
      assert.equal(hintGetLevelRes.status, 403);
      assert.equal(hintGetLevelRes.json.code, 'exam_mode_no_hints');

      const hintPostLevelRes = await alice.post(`/api/labs/${stage0LabId}/hints/0`, {});
      assert.equal(hintPostLevelRes.status, 403);
      assert.equal(hintPostLevelRes.json.code, 'exam_mode_no_hints');

      const writeupRes = await alice.get(`/api/labs/${stage0LabId}/writeup`);
      assert.equal(writeupRes.status, 403);
      assert.equal(writeupRes.json.code, 'exam_mode_no_hints');

      // Lab detail in Split-Screen Workspace is also sanitized during active exam
      const detailRes = await alice.get(`/api/labs/${stage0LabId}`);
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.json.examMode, true);
      assert.deepEqual(detailRes.json.tags, []);
      assert.equal(detailRes.json.title, 'Active Exam Target');

      // Bob is NOT in an active exam so Bob can still access hints normally
      const bobHints = await bob.get(`/api/labs/${stage0LabId}/hints`);
      assert.equal(bobHints.status, 200);

      // 6. Launch stage target (returns opaque stageToken & anonymized workspaceUrl)
      const launchRes = await alice.post(`/api/exams/${attempt.id}/launch/0`, {});
      assert.equal(launchRes.status, 200);
      assert.equal(launchRes.json.ok, true);
      assert.equal(launchRes.json.labId, undefined);
      assert.equal(launchRes.json.stageToken, stage0Token);
      assert.match(launchRes.json.url, /^http:\/\/127\.0\.0\.1:4100\/lab\/.+\/enter\?token=/);
      assert.equal(
        launchRes.json.workspaceUrl,
        `/labs/${stage0Token}/workspace?exam=1&examAttempt=${attempt.id}&stage=0`,
      );

      // 7. Submit wrong flag & another tenant's flag -> rejected
      const wrongRes = await alice.post(`/api/exams/${attempt.id}/submit`, {
        stageIndex: 0,
        flag: 'wrong-candidate-submission',
      });
      assert.equal(wrongRes.status, 200);
      assert.equal(wrongRes.json.correct, false);
      assert.equal(wrongRes.json.stageSolved, false);

      const bobFlagForStage0 = flagFor(labSecret(MASTER, stage0LabId), 'u_exam_bob');
      const crossUserRes = await alice.post(`/api/exams/${attempt.id}/submit`, {
        stageIndex: 0,
        flag: bobFlagForStage0,
      });
      assert.equal(crossUserRes.status, 200);
      assert.equal(crossUserRes.json.correct, false);
      assert.equal(crossUserRes.json.stageSolved, false);

      // Submit valid Stage 0 tenant flag -> Stage 0 solved, exam still in_progress
      nowMs += 5 * 60_000; // 5 minutes elapsed
      const aliceFlag0 = flagFor(labSecret(MASTER, stage0LabId), 'u_exam_alice');
      const solve0 = await alice.post(`/api/exams/${attempt.id}/submit`, {
        stageIndex: 0,
        flag: aliceFlag0,
      });
      assert.equal(solve0.status, 200);
      assert.equal(solve0.json.correct, true);
      assert.equal(solve0.json.stageSolved, true);
      assert.equal(solve0.json.passed, false);
      assert.equal(solve0.json.attempt.status, 'in_progress');
      assert.equal(solve0.json.attempt.solvedCount, 1);
      assert.equal(solve0.json.attempt.scorePct, 50);

      // Submit valid Stage 1 tenant flag -> ALL stages solved -> PASSED + Official Certificate!
      nowMs += 7 * 60_000; // 12 minutes total elapsed
      const aliceFlag1 = flagFor(labSecret(MASTER, stage1LabId), 'u_exam_alice');
      const solve1 = await alice.post(`/api/exams/${attempt.id}/submit`, {
        stageIndex: 1,
        flag: aliceFlag1,
      });
      assert.equal(solve1.status, 200);
      assert.equal(solve1.json.correct, true);
      assert.equal(solve1.json.stageSolved, true);
      assert.equal(solve1.json.passed, true);
      assert.equal(solve1.json.newlyPassed, true);

      const passedAttempt = solve1.json.attempt;
      assert.equal(passedAttempt.status, 'passed');
      assert.equal(passedAttempt.scorePct, 100);
      assert.equal(passedAttempt.durationSeconds, 12 * 60);
      assert.equal(passedAttempt.stages[0].labId, stage0LabId);
      assert.equal(passedAttempt.stages[1].labId, stage1LabId);
      assert.ok(passedAttempt.stages[0].labTitle, 'Post-exam transcript should reveal lab title');
      assert.ok(passedAttempt.certificateId, 'Expected auto-issued Official Certificate ID');
      assert.match(passedAttempt.certificateId, /^T2A-TCWA-[A-F0-9]{8}$/);
      assert.equal(
        passedAttempt.pdfUrl,
        `/api/certificates/${encodeURIComponent(passedAttempt.certificateId)}/pdf`,
      );
      assert.equal(
        passedAttempt.verifyUrl,
        `/verify/${encodeURIComponent(passedAttempt.certificateId)}`,
      );

      // 8. Download Official PDF 1.4 Certificate
      const pdfRes = await alice.get(passedAttempt.pdfUrl, { withAuth: false, withCsrf: false });
      assert.equal(pdfRes.status, 200);
      assert.match(pdfRes.headers.get('content-type') ?? '', /^application\/pdf/);
      const pdfLatin = pdfRes.bytes.toString('latin1');
      assert.ok(pdfLatin.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4 header');
      assert.ok(pdfLatin.includes('%%EOF'), 'PDF must end with %%EOF');
      assert.ok(pdfLatin.includes(passedAttempt.certificateId));
      assert.ok(pdfLatin.includes('Alice Cert'));

      // 9. Public unauthenticated verification endpoint works
      const verifyRes = await alice.get(
        `/api/public/certificates/${encodeURIComponent(passedAttempt.certificateId)}`,
        { withAuth: false, withCsrf: false },
      );
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.json.valid, true);
      assert.equal(verifyRes.json.certId, passedAttempt.certificateId);
      assert.equal(verifyRes.json.recipientName, 'Alice Cert');
      assert.equal(verifyRes.json.pathId, 'exam-tcwa');
      assert.equal(verifyRes.json.pathTitle, 'Try2AT Certified Web Associate (TCWA)');
      assert.equal(verifyRes.json.solvedCount, 2);

      // 10. Zero-hint guard lifts after passing exam
      const hintsAfterPass = await alice.get(`/api/labs/${stage0LabId}/hints`);
      assert.equal(hintsAfterPass.status, 200);

      // Overview reflects completed transcript & earned tier badge
      const overview1 = await alice.get('/api/exams');
      assert.equal(overview1.status, 200);
      assert.equal(overview1.json.activeAttempt, null);
      assert.equal(overview1.json.history.length, 1);
      assert.equal(overview1.json.history[0].status, 'passed');
      assert.equal(overview1.json.history[0].certificateId, passedAttempt.certificateId);
      assert.equal(overview1.json.tiers[0].earnedCertificateId, passedAttempt.certificateId);
    } finally {
      await srv.close();
    }
  });

  it('enforces exam timer expiration (410 exam_expired) and voluntary early termination (failed)', async () => {
    const specs = [
      loadLab('ch01-orders-idor'),
      loadLab('ch02-mfa-step'),
      loadLab('ch03-filter-scope'),
      loadLab('ch04-cors-config'),
    ];
    let nowMs = Date.UTC(2026, 5, 1, 14, 0, 0);

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: 'http://127.0.0.1:4100/lab/{lab}',
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-exam-expire-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        [
          'exam-charlie',
          { code: 'exam-charlie', id: 'u_exam_charlie', name: 'Charlie', role: 'student' },
        ],
      ]),
    };

    const app = createApp(cfg, store, undefined, {
      catalogOverride: () => specs,
      examNow: () => nowMs,
    });
    const srv = await startServer(app);

    try {
      const charlie = makePortalClient(srv.baseUrl);
      assert.equal((await charlie.loginWithCode('exam-charlie')).status, 200);
      await store.saveEntitlement({
        uid: 'u_exam_charlie',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: nowMs,
      });

      // Start TCWA (45 min) and advance clock 46 minutes -> expired!
      const start1 = await charlie.post('/api/exams/start', { tierId: 'tcwa' });
      assert.equal(start1.status, 201);
      const attempt1 = start1.json;
      assert.equal(attempt1.stages[0].labId, undefined);
      const storedAttempt1 = await store.getExamAttempt(attempt1.id);
      assert.ok(storedAttempt1);
      const stage0Lab = storedAttempt1.stages[0].labId;

      nowMs += 46 * 60_000;

      // Submitting valid flag after expiration MUST return 410 exam_expired
      const validFlag = flagFor(labSecret(MASTER, stage0Lab), 'u_exam_charlie');
      const lateSubmit = await charlie.post(`/api/exams/${attempt1.id}/submit`, {
        stageIndex: 0,
        flag: validFlag,
      });
      assert.equal(lateSubmit.status, 410);
      assert.equal(lateSubmit.json.code, 'exam_expired');

      // Launching target after expiration MUST return 410 exam_expired
      const lateLaunch = await charlie.post(`/api/exams/${attempt1.id}/launch/0`, {});
      assert.equal(lateLaunch.status, 410);
      assert.equal(lateLaunch.json.code, 'exam_expired');

      // Attempt state transitioned to expired with remainingSeconds === 0
      const state1 = await charlie.get(`/api/exams/${attempt1.id}`);
      assert.equal(state1.status, 200);
      assert.equal(state1.json.status, 'expired');
      assert.equal(state1.json.remainingSeconds, 0);
      assert.equal(state1.json.certificateId, null);

      // Zero-hint guard automatically lifted once expired
      const hintsAfterExpire = await charlie.get(`/api/labs/${stage0Lab}/hints`);
      assert.equal(hintsAfterExpire.status, 200);

      // Candidate can now start a new exam and end it early via /finish -> status: 'failed'
      const start2 = await charlie.post('/api/exams/start', { tierId: 'tcwp' });
      assert.equal(start2.status, 201);
      const attempt2 = start2.json;
      assert.equal(attempt2.stages.length, 3);

      nowMs += 3 * 60_000;
      const finished = await charlie.post(`/api/exams/${attempt2.id}/finish`, {});
      assert.equal(finished.status, 200);
      assert.equal(finished.json.status, 'failed');
      assert.equal(finished.json.durationSeconds, 3 * 60);
      assert.equal(finished.json.certificateId, null);

      // Transcript shows both attempts chronologically (newest first)
      const overview = await charlie.get('/api/exams');
      assert.equal(overview.status, 200);
      assert.equal(overview.json.activeAttempt, null);
      assert.equal(overview.json.history.length, 2);
      assert.equal(overview.json.history[0].id, attempt2.id);
      assert.equal(overview.json.history[0].status, 'failed');
      assert.equal(overview.json.history[1].id, attempt1.id);
      assert.equal(overview.json.history[1].status, 'expired');
    } finally {
      await srv.close();
    }
  });

  it('isolates examOnly targets from GET /api/labs and direct launches (403 exam_only_target) while wiring them cleanly into active exams via opaque stageToken', async () => {
    const specs = [
      loadLab('ch01-orders-idor'),
      loadLab('ch02-mfa-step'),
      loadLab('ch03-filter-scope'),
      loadLab('ch04-cors-config'),
      loadLab('ch90-exam-catalog'),
      loadLab('ch90-exam-registry'),
    ];
    let nowMs = Date.UTC(2026, 6, 1, 9, 0, 0);

    // Verify tier selection incorporates isolated examOnly targets across TCWA, TCWP, and TCAE
    const tcwaPick = selectLabsForTier(getExamTier('tcwa')!, specs).map((s) => s.id);
    assert.deepEqual([...tcwaPick].sort(), ['ch90-exam-catalog', 'ch90-exam-registry']);
    const tcwpPick = selectLabsForTier(getExamTier('tcwp')!, specs).map((s) => s.id);
    assert.equal(tcwpPick.length, 3);
    assert.ok(
      tcwpPick.includes('ch90-exam-registry'),
      'TCWP should incorporate dedicated practitioner examOnly target ch90-exam-registry',
    );
    const tcaePick = selectLabsForTier(getExamTier('tcae')!, specs).map((s) => s.id);
    assert.equal(tcaePick.length, 4);
    assert.ok(tcaePick.includes('ch90-exam-catalog'), 'TCAE should incorporate ch90-exam-catalog');
    assert.ok(
      tcaePick.includes('ch90-exam-registry'),
      'TCAE should incorporate ch90-exam-registry',
    );

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: 'http://127.0.0.1:4100/lab/{lab}',
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-exam-only-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['exam-dana', { code: 'exam-dana', id: 'u_exam_dana', name: 'Dana Exam', role: 'student' }],
      ]),
    };

    const app = createApp(cfg, store, undefined, {
      catalogOverride: () => specs,
      examNow: () => nowMs,
    });
    const srv = await startServer(app);

    try {
      const dana = makePortalClient(srv.baseUrl);
      assert.equal((await dana.loginWithCode('exam-dana')).status, 200);
      await store.saveEntitlement({
        uid: 'u_exam_dana',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: nowMs,
      });

      // 1. GET /api/labs strictly excludes examOnly: true targets
      const labsRes = await dana.get('/api/labs');
      assert.equal(labsRes.status, 200);
      const visibleIds = (labsRes.json as Array<{ id: string }>).map((l) => l.id);
      assert.ok(
        !visibleIds.includes('ch90-exam-catalog'),
        'ch90-exam-catalog hidden from /api/labs',
      );
      assert.ok(
        !visibleIds.includes('ch90-exam-registry'),
        'ch90-exam-registry hidden from /api/labs',
      );
      assert.equal(visibleIds.length, 4);

      // 2. Direct launch & detail of examOnly targets without an active exam returns 404 not_found (anti-enumeration)
      const directLaunchCatalog = await dana.post('/api/labs/ch90-exam-catalog/launch', {});
      assert.equal(directLaunchCatalog.status, 404);
      assert.equal(directLaunchCatalog.json.code, 'not_found');

      const directLaunchRegistry = await dana.post('/api/labs/ch90-exam-registry/launch', {});
      assert.equal(directLaunchRegistry.status, 404);
      assert.equal(directLaunchRegistry.json.code, 'not_found');

      const directDetailCatalog = await dana.get('/api/labs/ch90-exam-catalog');
      assert.equal(directDetailCatalog.status, 404);
      assert.equal(directDetailCatalog.json.code, 'not_found');

      // 3. Start TCWA exam -> selects isolated exam-only targets with opaque stageToken & zero labId leak
      const started = await dana.post('/api/exams/start', { tierId: 'tcwa' });
      assert.equal(started.status, 201);
      const attempt = started.json;
      assert.equal(attempt.status, 'in_progress');
      assert.equal(attempt.stages.length, 2);
      assert.ok(
        !started.text.includes('ch90-exam-catalog') && !started.text.includes('ch90-exam-registry'),
        'active exam payload must leak zero examOnly labIds',
      );
      for (const stage of attempt.stages) {
        assert.match(stage.stageToken, /^stg_[0-9a-f]{16}$/);
        assert.equal(stage.labId, undefined);
        assert.equal(stage.labTitle, undefined);
      }

      // Stored attempt holds per-attempt attemptSeed & maps to the isolated exam-only targets
      const stored = await store.getExamAttempt(attempt.id);
      assert.ok(stored);
      assert.match(stored.attemptSeed ?? '', /^[0-9a-f]{32}$/);
      assert.deepEqual(stored.stages.map((s) => s.labId).sort(), [
        'ch90-exam-catalog',
        'ch90-exam-registry',
      ]);

      // 4. Opaque stageToken detail & launch work seamlessly for isolated exam-only targets
      const token0: string = attempt.stages[0].stageToken;
      const detailByToken = await dana.get(`/api/labs/${token0}`);
      assert.equal(detailByToken.status, 200);
      assert.equal(detailByToken.json.id, token0);
      assert.equal(detailByToken.json.examMode, true);
      assert.equal(detailByToken.json.title, 'Active Exam Target');
      assert.deepEqual(detailByToken.json.tags, []);
      assert.ok(
        !detailByToken.text.includes('ch90-exam-catalog') &&
          !detailByToken.text.includes('ch90-exam-registry'),
        'stageToken detail response must not leak underlying examOnly labId',
      );

      const assertOpaqueLaunchToken = (rawUrl: string) => {
        const parsedUrl = new URL(rawUrl);
        const rawTok = parsedUrl.searchParams.get('token') ?? '';
        assert.ok(rawTok.includes('.'), 'launch URL must carry signed ?token=');
        const decoded = Buffer.from(rawTok.split('.')[0], 'base64url').toString('utf8');
        assert.ok(!decoded.includes('ch90-exam'), 'decoded ?token= must leak 0 ch90-exam strings');
        assert.ok(!/graphql/i.test(decoded), 'decoded ?token= must leak 0 graphql strings');
        assert.ok(
          !/catalog|registry/i.test(decoded),
          'decoded ?token= must leak 0 exam slug names',
        );
        const payload = JSON.parse(decoded) as { lab?: string };
        assert.match(payload.lab ?? '', /^s_[0-9a-f]{12}$/);
      };

      const launchStage0 = await dana.post(`/api/exams/${attempt.id}/launch/0`, {});
      assert.equal(launchStage0.status, 200);
      assert.equal(launchStage0.json.ok, true);
      assert.equal(launchStage0.json.labId, undefined);
      assert.equal(launchStage0.json.stageToken, token0);
      assert.match(
        launchStage0.json.url,
        /^http:\/\/127\.0\.0\.1:4100\/stage\/s_[0-9a-f]{12}\/enter\?token=/,
      );
      assert.ok(
        !launchStage0.json.url.includes('ch90-exam'),
        'examOnly launch URL must never expose ch90-exam slug',
      );
      assertOpaqueLaunchToken(launchStage0.json.url);

      const launchByToken = await dana.post(`/api/labs/${token0}/launch`, {});
      assert.equal(launchByToken.status, 200);
      assert.match(
        launchByToken.json.url,
        /^http:\/\/127\.0\.0\.1:4100\/stage\/s_[0-9a-f]{12}\/enter\?token=/,
      );
      assert.ok(
        !launchByToken.json.url.includes('ch90-exam'),
        'opaque stageToken launch URL must never expose ch90-exam slug',
      );
      assertOpaqueLaunchToken(launchByToken.json.url);

      // 5. Submit HMAC flags for both isolated exam-only stages -> validates & passes TCWA
      nowMs += 4 * 60_000;
      const flag0 = flagFor(labSecret(MASTER, stored.stages[0].labId), 'u_exam_dana');
      const sub0 = await dana.post(`/api/exams/${attempt.id}/submit`, {
        stageIndex: 0,
        flag: flag0,
      });
      assert.equal(sub0.status, 200);
      assert.equal(sub0.json.correct, true);
      assert.equal(sub0.json.stageSolved, true);
      assert.equal(sub0.json.passed, false);

      nowMs += 6 * 60_000;
      const flag1 = flagFor(labSecret(MASTER, stored.stages[1].labId), 'u_exam_dana');
      const sub1 = await dana.post(`/api/exams/${attempt.id}/submit`, {
        stageIndex: 1,
        flag: flag1,
      });
      assert.equal(sub1.status, 200);
      assert.equal(sub1.json.correct, true);
      assert.equal(sub1.json.stageSolved, true);
      assert.equal(sub1.json.passed, true);
      assert.equal(sub1.json.newlyPassed, true);
      assert.equal(sub1.json.attempt.status, 'passed');
      assert.match(sub1.json.attempt.certificateId, /^T2A-TCWA-[A-F0-9]{8}$/);
      for (const st of sub1.json.attempt.stages) {
        assert.equal(st.examOnly, true, 'post-exam examOnly stage carries examOnly flag');
        assert.ok(
          typeof st.domainLabel === 'string' && st.domainLabel.length > 0,
          'post-exam examOnly stage includes human-readable competency domain label',
        );
        assert.equal(
          st.workspaceUrl,
          '',
          'post-exam examOnly stage does not expose broken /labs/ch90-exam-* workspace link',
        );
      }

      // After exam completion, direct launch of exam-only target is hidden again (404 not_found anti-enumeration)
      const postExamDirectLaunch = await dana.post('/api/labs/ch90-exam-catalog/launch', {});
      assert.equal(postExamDirectLaunch.status, 404);
      assert.equal(postExamDirectLaunch.json.code, 'not_found');
    } finally {
      await srv.close();
    }
  });

  it('draws TCWA (2), TCWP (3), and TCAE (4) 100% from the 6 isolated examOnly targets while GET /api/labs exposes strictly 141 public practice labs', async () => {
    const allSpecs = listLabIds().map((id) => loadLab(id));
    const publicSpecs = allSpecs.filter((s) => !s.examOnly);
    const examOnlySpecs = allSpecs
      .filter((s) => Boolean(s.examOnly))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    assert.equal(allSpecs.length, 147, 'expected 147 total live labs (141 public + 6 examOnly)');
    assert.equal(publicSpecs.length, 141, 'expected 141 public practice labs');
    assert.equal(examOnlySpecs.length, 6, 'expected 6 isolated examOnly targets');
    assert.deepEqual(
      examOnlySpecs.map((s) => s.id),
      [
        'ch90-exam-catalog',
        'ch90-exam-registry',
        'ch90-exam-directory',
        'ch90-exam-graphql',
        'ch90-exam-router',
        'ch90-exam-rag',
      ],
    );
    for (let i = 1; i < examOnlySpecs.length; i++) {
      assert.notEqual(
        examOnlySpecs[i].theme,
        examOnlySpecs[i - 1].theme,
        `adjacent examOnly targets ${examOnlySpecs[i - 1].id} and ${examOnlySpecs[i].id} must not share theme`,
      );
    }

    const publicIdSet = new Set(publicSpecs.map((s) => s.id));
    const examOnlyIdSet = new Set(examOnlySpecs.map((s) => s.id));

    for (const [tierId, expectedCount] of [
      ['tcwa', 2],
      ['tcwp', 3],
      ['tcae', 4],
    ] as const) {
      const tier = getExamTier(tierId)!;
      for (let trial = 0; trial < 10; trial++) {
        const picked = selectLabsForTier(tier, allSpecs);
        assert.equal(picked.length, expectedCount);
        const pickedIds = picked.map((p) => p.id);
        assert.equal(new Set(pickedIds).size, expectedCount, `${tierId} must pick distinct labs`);
        for (const p of picked) {
          assert.equal(Boolean(p.examOnly), true, `${tierId} picked non-examOnly lab ${p.id}`);
          assert.ok(examOnlyIdSet.has(p.id), `${tierId} picked unexpected lab ${p.id}`);
          assert.ok(!publicIdSet.has(p.id), `${tierId} fell back to public lab ${p.id}`);
        }
      }
    }

    let nowMs = Date.UTC(2026, 7, 1, 10, 0, 0);
    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: 'http://127.0.0.1:4100/lab/{lab}',
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-exam-pool-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        [
          'exam-pool-tester',
          { code: 'exam-pool-tester', id: 'u_exam_pool', name: 'Pool Tester', role: 'student' },
        ],
      ]),
    };

    const app = createApp(cfg, store, undefined, {
      catalogOverride: () => allSpecs,
      examNow: () => nowMs,
    });
    const srv = await startServer(app);

    try {
      const tester = makePortalClient(srv.baseUrl);
      assert.equal((await tester.loginWithCode('exam-pool-tester')).status, 200);
      await store.saveEntitlement({
        uid: 'u_exam_pool',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: nowMs,
      });

      const labsRes = await tester.get('/api/labs');
      assert.equal(labsRes.status, 200);
      const visibleIds = (labsRes.json as Array<{ id: string }>).map((l) => l.id);
      assert.equal(visibleIds.length, 141, 'GET /api/labs must expose strictly 141 public labs');
      assert.equal(
        visibleIds.filter((id) => id.startsWith('ch90-exam-')).length,
        0,
        'GET /api/labs must expose zero ch90-exam-* labs',
      );

      for (const [tierId, expectedCount] of [
        ['tcwa', 2],
        ['tcwp', 3],
        ['tcae', 4],
      ] as const) {
        const started = await tester.post('/api/exams/start', { tierId });
        assert.equal(started.status, 201, `start ${tierId} failed`);
        const attempt = started.json;
        assert.equal(attempt.stages.length, expectedCount);
        assert.ok(
          !started.text.includes('ch90-exam-'),
          `${tierId} start response must contain zero ch90-exam-* spoilers`,
        );
        for (const stage of attempt.stages) {
          assert.match(stage.stageToken, /^stg_[0-9a-f]{16}$/);
          assert.equal(stage.labId, undefined);
          assert.equal(stage.labTitle, undefined);
        }

        const stored = await store.getExamAttempt(attempt.id);
        assert.ok(stored);
        const assignedIds = stored.stages.map((s) => s.labId);
        assert.equal(new Set(assignedIds).size, expectedCount);
        for (const labId of assignedIds) {
          assert.ok(examOnlyIdSet.has(labId), `${tierId} assigned non-examOnly lab ${labId}`);
          assert.ok(!publicIdSet.has(labId), `${tierId} overlapped public lab ${labId}`);
        }

        nowMs += 60_000;
        const finished = await tester.post(`/api/exams/${attempt.id}/finish`, {});
        assert.equal(finished.status, 200);
      }
    } finally {
      await srv.close();
    }
  });
});
