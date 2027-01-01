import assert from 'node:assert/strict';
import type express from 'express';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import {
  BotPolicyViolationError,
  BrowserProcessTracker,
  PlaywrightBotDriver,
  PlaywrightUnavailableError,
  buildDefaultAdminScenario,
  mintScopedBotCookie,
  type PlaywrightModuleLike,
  type PlaywrightRouteLike,
} from '../bot/index.ts';
import {
  ContainerSpecRuntimeAdapter,
  DockerEngineDriver,
  ServerlessRuntimeAdapter,
  assertSafeContainerSpec,
  createRuntimeAdapterFromEnv,
} from '../orchestrator/index.ts';
import { buildHardenedContainerSpec, IsolationViolationError } from '../orchestrator/isolation.ts';
import { createApp } from './app.ts';
import type { Config } from './config.ts';
import { buildRollingQuarterlySeasons, resolveSeasons } from './ranking.ts';

const MASTER = 'phase1-integrity-master-secret-0123456789abcdef';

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

  const request = async (method: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = {
      'x-requested-with': 'fetch',
      origin,
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (psess) headers.cookie = `psess=${psess}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    captureCookie(res);
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, json, text };
  };

  return {
    login: (code: string) => request('POST', '/api/login', { code }),
    get: (path: string) => request('GET', path),
    post: (path: string, body: unknown = {}) => request('POST', path, body),
  };
}

describe('Phase 1A Integrity Suite (Accuracy/Precision, Opaque Exams, Dynamic Seasons, Docker & Playwright Drivers)', () => {
  it('1. Wrong malformed flag TRY2AT{wrong} increments wrongSubmits, drops firstTryAccuracyPct to 0%, and keeps daily-precision incomplete (even after lab reset)', async () => {
    const specs = [loadLab('ch01-orders-idor'), loadLab('ch01-info-errors')];
    const store = new MemoryStore();
    const labServer = createServer((req, res) => {
      const validReset = req.method === 'POST' && req.url === '/lab/ch01-orders-idor/api/reset';
      res.writeHead(validReset ? 200 : 404);
      res.end('{}');
    });
    await new Promise<void>((resolve) => labServer.listen(0, '127.0.0.1', resolve));
    const labAddress = labServer.address();
    assert.ok(labAddress && typeof labAddress === 'object');
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: `http://127.0.0.1:${labAddress.port}/lab/{lab}`,
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-phase1.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['alice-p1', { code: 'alice-p1', id: 'u_p1_alice', name: 'Alice P1', role: 'student' }],
        ['bob-p1', { code: 'bob-p1', id: 'u_p1_bob', name: 'Bob P1', role: 'student' }],
      ]),
    };

    const app = createApp(cfg, store, undefined, { catalogOverride: () => specs });
    const srv = await startServer(app);
    try {
      const alice = makePortalClient(srv.baseUrl);
      assert.equal((await alice.login('alice-p1')).status, 200);

      // Empty whitespace must be rejected with 400 and NEVER count as a submission
      const blank = await alice.post('/api/labs/ch01-orders-idor/submit', { flag: '   ' });
      assert.equal(blank.status, 400);
      assert.equal((await store.getProgress('u_p1_alice', 'ch01-orders-idor')).wrongSubmits, 0);

      // Submit malformed wrong prefix TRY2AT{wrong} -> MUST count as wrongSubmits=1 and addSubmission(correct=false)
      const wrong = await alice.post('/api/labs/ch01-orders-idor/submit', {
        flag: 'TRY2AT{wrong}',
      });
      assert.equal(wrong.status, 200);
      assert.equal(wrong.json.correct, false);

      const progAfterWrong = await store.getProgress('u_p1_alice', 'ch01-orders-idor');
      assert.equal(progAfterWrong.wrongSubmits, 1);
      const subsAfterWrong = await store.listSubmissions({
        uid: 'u_p1_alice',
        labId: 'ch01-orders-idor',
      });
      assert.equal(subsAfterWrong.length, 1);
      assert.equal(subsAfterWrong[0].correct, false);
      assert.equal(subsAfterWrong[0].value, 'TRY2AT{wrong}');

      // Now submit the valid flag
      const validFlag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_p1_alice');
      const solve = await alice.post('/api/labs/ch01-orders-idor/submit', { flag: validFlag });
      assert.equal(solve.status, 200);
      assert.equal(solve.json.correct, true);

      // Analytics MUST report firstTryAccuracyPct === 0 (not 100%)
      const analytics = await alice.get('/api/me/analytics');
      assert.equal(analytics.status, 200);
      assert.equal(analytics.json.efficiency.firstTryAccuracyPct, 0);

      // Missions MUST keep daily-precision INCOMPLETE (and reject claiming it with 400)
      const missions = await alice.get('/api/me/missions');
      assert.equal(missions.status, 200);
      const precision = missions.json.daily.find((m: any) => m.id === 'daily-precision');
      assert.ok(precision);
      assert.equal(precision.completed, false);
      assert.equal(precision.current, 0);
      const claimAttempt = await alice.post('/api/me/missions/daily-precision/claim', {});
      assert.equal(claimAttempt.status, 400);

      // Edge case: Bob submits TRY2AT{wrong}, resets the lab (wiping wrongSubmits), then submits valid flag.
      // Because analytics & missions ALSO check submissions for correct: false, firstTryAccuracyPct stays 0 & daily-precision stays incomplete!
      const bob = makePortalClient(srv.baseUrl);
      assert.equal((await bob.login('bob-p1')).status, 200);
      assert.equal(
        (await bob.post('/api/labs/ch01-orders-idor/submit', { flag: 'TRY2AT{wrong}' })).status,
        200,
      );
      const reset = await bob.post('/api/labs/ch01-orders-idor/reset', {});
      assert.equal(reset.status, 200);
      assert.equal(reset.json.runtimeReset, true);
      assert.equal((await store.getProgress('u_p1_bob', 'ch01-orders-idor')).wrongSubmits, 0);

      const bobFlag = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_p1_bob');
      assert.equal(
        (await bob.post('/api/labs/ch01-orders-idor/submit', { flag: bobFlag })).json.correct,
        true,
      );

      const bobAnalytics = await bob.get('/api/me/analytics');
      assert.equal(bobAnalytics.json.efficiency.firstTryAccuracyPct, 0);
      const bobMissions = await bob.get('/api/me/missions');
      const bobPrecision = bobMissions.json.daily.find((m: any) => m.id === 'daily-precision');
      assert.equal(bobPrecision.completed, false);
    } finally {
      await srv.close();
      await new Promise<void>((resolve, reject) =>
        labServer.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('2. Active exam hides labId behind opaque stageToken (stg_<16-hex>), proxies/captures traffic without spoilers, and reveals titles only after exam finishes', async () => {
    const specs = [
      loadLab('ch01-orders-idor'),
      loadLab('ch02-mfa-step'),
      loadLab('ch03-filter-scope'),
    ];
    // Ephemeral loopback mock lab server for opaque proxy & traffic verification
    const mockLabServer = createServer((req, res) => {
      const url = req.url ?? '/';
      if (url.includes('/enter?token=')) {
        res.writeHead(302, {
          location: '/',
          'set-cookie': 'sess=exam_tenant_cookie; Path=/; HttpOnly',
        });
        res.end();
        return;
      }
      if (url.includes('/api/traffic')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            entries: [
              {
                id: 1,
                ts: Date.now(),
                method: 'GET',
                path: '/account',
                httpVersion: '1.1',
                source: 'repeater',
                requestHeaders: { host: '127.0.0.1' },
                requestBody: '',
                requestTruncated: false,
                status: 200,
                statusText: 'OK',
                responseHeaders: { 'content-type': 'application/json' },
                responseBody: '{"ok":true}',
                responseLength: 11,
                responseTruncated: false,
                contentType: 'application/json',
                durationMs: 2,
                rawRequest: 'GET /account HTTP/1.1\r\n\r\n',
                rawResponse: 'HTTP/1.1 200 OK\r\n\r\n{"ok":true}',
              },
            ],
            latestId: 1,
          }),
        );
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ targetAlive: true, path: url }));
    });
    await new Promise<void>((resolve) => mockLabServer.listen(0, '127.0.0.1', resolve));
    const labAddr = mockLabServer.address();
    assert.ok(labAddr && typeof labAddr === 'object');

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: `http://127.0.0.1:${labAddr.port}/lab/{lab}`,
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-phase1-exam.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['exam-op', { code: 'exam-op', id: 'u_exam_op', name: 'Exam Op', role: 'student' }],
      ]),
    };

    const app = createApp(cfg, store, undefined, { catalogOverride: () => specs });
    const srv = await startServer(app);
    try {
      const client = makePortalClient(srv.baseUrl);
      assert.equal((await client.login('exam-op')).status, 200);
      await store.saveEntitlement({
        uid: 'u_exam_op',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 2, tcwp: 2, tcae: 2 },
        updatedAt: Date.now(),
      });

      const started = await client.post('/api/exams/start', { tierId: 'tcwa' });
      assert.equal(started.status, 201);
      const attempt = started.json;

      const stored = await store.getExamAttempt(attempt.id);
      assert.ok(stored);
      const realLabIds = stored.stages.map((s) => s.labId);

      // Zero spoilers in POST /api/exams/start or GET /api/exams/:id while in_progress
      const startText = JSON.stringify(attempt);
      for (const realId of realLabIds) {
        assert.ok(!startText.includes(realId), `Active start payload leaked labId "${realId}"`);
      }

      const fetched = await client.get(`/api/exams/${attempt.id}`);
      assert.equal(fetched.status, 200);
      const fetchedText = JSON.stringify(fetched.json);
      for (const realId of realLabIds) {
        assert.ok(!fetchedText.includes(realId), `Active GET payload leaked labId "${realId}"`);
      }

      const stageToken: string = attempt.stages[0].stageToken;
      assert.match(stageToken, /^stg_[0-9a-f]{16}$/);

      // Opaque workspace API resolves stageToken cleanly without revealing real labId
      const detailViaToken = await client.get(`/api/labs/${stageToken}`);
      assert.equal(detailViaToken.status, 200);
      assert.equal(detailViaToken.json.id, stageToken);
      assert.equal(detailViaToken.json.title, 'Active Exam Target');
      assert.equal(detailViaToken.json.examMode, true);
      assert.ok(!JSON.stringify(detailViaToken.json).includes(realLabIds[0]));

      // Hints via stageToken are strictly blocked with 403 exam_mode_no_hints
      const hintsViaToken = await client.get(`/api/labs/${stageToken}/hints`);
      assert.equal(hintsViaToken.status, 403);
      assert.equal(hintsViaToken.json.code, 'exam_mode_no_hints');

      // Opaque exam stage proxy & traffic endpoints work with zero labId leak
      const stageProxy = await client.post(`/api/exams/${attempt.id}/stage/0/proxy`, {
        method: 'GET',
        path: '/account',
      });
      assert.equal(stageProxy.status, 200);
      assert.equal(stageProxy.json.status, 200);

      const stageTraffic = await client.get(`/api/exams/${attempt.id}/stage/0/traffic`);
      assert.equal(stageTraffic.status, 200);
      assert.equal(stageTraffic.json.labId, stageToken);
      assert.equal(stageTraffic.json.entries.length, 1);

      // Finish exam -> post-exam transcript reveals solved/assigned labId & labTitle
      const finished = await client.post(`/api/exams/${attempt.id}/finish`, {});
      assert.equal(finished.status, 200);
      assert.equal(finished.json.status, 'failed');
      assert.equal(finished.json.stages[0].labId, realLabIds[0]);
      assert.ok(finished.json.stages[0].labTitle && finished.json.stages[0].labTitle.length > 0);
    } finally {
      await srv.close();
      await new Promise<void>((resolve) => mockLabServer.close(() => resolve()));
    }
  });

  it('3. Dynamic seasons roll over quarterly and load custom seasons from PortalStore', async () => {
    // Rolling quarterly fallback in 2027 Q1 -> Season 2 (2027-01-01 .. 2027-03-31)
    const q1_2027 = Date.parse('2027-02-15T12:00:00.000Z');
    const rolling = buildRollingQuarterlySeasons(q1_2027);
    assert.equal(rolling.length, 2);
    assert.equal(rolling[0].id, 'season-2-2027-q1');
    assert.equal(rolling[0].status, 'active');
    assert.equal(new Date(rolling[0].startsAt).toISOString(), '2027-01-01T00:00:00.000Z');
    assert.equal(new Date(rolling[0].endsAt).toISOString(), '2027-03-31T23:59:59.999Z');
    assert.equal(rolling[1].id, 'season-1-2026-q4');
    assert.equal(rolling[1].status, 'archived');

    // resolveSeasons uses persisted records when present
    const customResolved = resolveSeasons(
      [
        {
          id: 'season-custom-2027',
          title: 'Custom Enterprise Cup 2027',
          startsAt: Date.parse('2027-01-01T00:00:00.000Z'),
          endsAt: Date.parse('2027-06-30T23:59:59.999Z'),
          active: true,
          number: 9,
          shortName: 'Season 9',
          theme: 'Enterprise Cup',
        },
      ],
      q1_2027,
    );
    assert.equal(customResolved[0].id, 'season-custom-2027');
    assert.equal(customResolved[0].status, 'active');
    assert.equal(customResolved[0].number, 9);

    // End-to-end API test: custom season in PortalStore overrides default in /api/leaderboard & /api/leaderboard/seasons
    const specs = [loadLab('ch01-orders-idor')];
    const store = new MemoryStore();
    const now = Date.now();
    await store.saveSeason({
      id: 'season-custom-live',
      title: 'Season 42 — Dynamic Store Season',
      startsAt: now - 10 * 86_400_000,
      endsAt: now + 60 * 86_400_000,
      active: true,
      number: 42,
      shortName: 'Season 42',
      theme: 'Dynamic Store Season',
    });

    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: 'http://127.0.0.1:4100/lab/{lab}',
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-phase1-seasons.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['season-u', { code: 'season-u', id: 'u_season', name: 'Season User', role: 'student' }],
      ]),
    };

    const app = createApp(cfg, store, undefined, { catalogOverride: () => specs });
    const srv = await startServer(app);
    try {
      const client = makePortalClient(srv.baseUrl);
      assert.equal((await client.login('season-u')).status, 200);

      const seasonsRes = await client.get('/api/leaderboard/seasons');
      assert.equal(seasonsRes.status, 200);
      assert.equal(seasonsRes.json.active.id, 'season-custom-live');
      assert.equal(seasonsRes.json.active.number, 42);

      const lbRes = await client.get('/api/leaderboard?window=season');
      assert.equal(lbRes.status, 200);
      assert.equal(lbRes.json.season.id, 'season-custom-live');
    } finally {
      await srv.close();
    }
  });

  it('opens the current quarter when every stored season has ended', async () => {
    const store = new MemoryStore();
    const now = Date.now();
    const [current] = buildRollingQuarterlySeasons(now);
    await store.saveSeason({
      id: 'season-ended',
      title: 'Season that ran out',
      startsAt: now - 200 * 86_400_000,
      endsAt: now - 86_400_000,
      active: true,
      number: 1,
    });
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: 'http://127.0.0.1:4100/lab/{lab}',
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-phase1-rollover.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['roll-u', { code: 'roll-u', id: 'u_roll', name: 'Roll User', role: 'student' }],
      ]),
    };
    const app = createApp(cfg, store, undefined, {
      catalogOverride: () => [loadLab('ch01-orders-idor')],
    });
    const srv = await startServer(app);
    try {
      const client = makePortalClient(srv.baseUrl);
      assert.equal((await client.login('roll-u')).status, 200);

      const seasonsRes = await client.get('/api/leaderboard/seasons');
      assert.equal(seasonsRes.json.active.id, current!.id);
      assert.equal(seasonsRes.json.active.status, 'active');

      const lbRes = await client.get('/api/leaderboard?window=season');
      assert.equal(lbRes.json.season.id, current!.id);
      assert.ok((await store.listSeasons()).some((season) => season.id === current!.id));
      assert.ok((await store.listSeasons()).some((season) => season.id === 'season-ended'));
    } finally {
      await srv.close();
    }
  });

  it('4. DockerEngineDriver enforces hardened container payloads (ReadonlyRootfs, CapDrop ALL, runsc, zero docker.sock) against loopback mock Docker API', async () => {
    const capturedRequests: Array<{ method: string; url: string; body: any }> = [];
    const mockDocker = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let body: any = null;
        try {
          body = text ? JSON.parse(text) : null;
        } catch {
          body = text;
        }
        const url = req.url ?? '/';
        capturedRequests.push({ method: req.method ?? 'GET', url, body });

        if (req.method === 'POST' && url.includes('/networks/create')) {
          res.writeHead(201, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ Id: 'net_123' }));
          return;
        }
        if (req.method === 'POST' && url.includes('/containers/create')) {
          res.writeHead(201, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ Id: 'ctr_abc123' }));
          return;
        }
        if (req.method === 'GET' && url.includes('/containers/') && url.endsWith('/json')) {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(
            JSON.stringify({
              Id: 'ctr_abc123',
              Name: '/t2a_inst_docker_1',
              State: { Running: true, Status: 'running' },
            }),
          );
          return;
        }
        res.writeHead(204);
        res.end();
      });
    });

    await new Promise<void>((resolve) => mockDocker.listen(0, '127.0.0.1', resolve));
    const addr = mockDocker.address();
    assert.ok(addr && typeof addr === 'object');

    try {
      const driver = new DockerEngineDriver({
        dockerHost: `tcp://127.0.0.1:${addr.port}`,
        gvisorEnabled: true,
        isolatedNetworkName: 'try2at_lab_isolated',
        forceSharedIsolatedNetwork: true,
      });

      const spec = buildHardenedContainerSpec({
        instanceId: 'inst_docker_1',
        labId: 'ch01-orders-idor',
        image: 'try2at/lab-shop:1.0.0',
        memoryMb: 256,
        cpus: 0.5,
        pidsLimit: 100,
      });

      await driver.createNetwork(spec.network);
      const created = await driver.createContainer(spec);
      assert.equal(created.id, 'ctr_abc123');
      await driver.startContainerById(created.id);
      const inspected = await driver.inspectContainer(spec.name);
      assert.ok(inspected?.running);
      await driver.stopContainer(created.id);
      await driver.removeContainer(created.id);

      const createReq = capturedRequests.find((r) => r.url.includes('/containers/create'));
      assert.ok(createReq, 'Expected POST /containers/create request');
      assert.equal(createReq.body.HostConfig.ReadonlyRootfs, true);
      assert.deepEqual(createReq.body.HostConfig.CapDrop, ['ALL']);
      assert.deepEqual(createReq.body.HostConfig.CapAdd, []);
      assert.equal(createReq.body.HostConfig.Runtime, 'runsc');
      assert.ok(createReq.body.HostConfig.SecurityOpt.includes('no-new-privileges:true'));
      assert.equal(createReq.body.HostConfig.PidsLimit, 100);
      assert.equal(createReq.body.HostConfig.Memory, 256 * 1024 * 1024);
      assert.equal(createReq.body.HostConfig.NanoCpus, 0.5 * 1e9);
      assert.equal(createReq.body.HostConfig.NetworkMode, 'try2at_lab_isolated');
      assert.deepEqual(createReq.body.HostConfig.Binds, []);
      assert.ok(!JSON.stringify(createReq.body).includes('docker.sock'));

      // assertSafeContainerSpec MUST reject docker.sock bind mounts & unsafe rootfs
      assert.throws(
        () =>
          assertSafeContainerSpec({
            ...spec,
            bindMounts: ['/var/run/docker.sock:/var/run/docker.sock'],
          }),
        IsolationViolationError,
      );
      assert.throws(
        () =>
          assertSafeContainerSpec({
            ...spec,
            readOnlyRootfs: false,
          }),
        IsolationViolationError,
      );

      // Auto-selection via ORCHESTRATOR_RUNTIME=docker vs default serverless
      const dockerAdapter = createRuntimeAdapterFromEnv({
        ORCHESTRATOR_RUNTIME: 'docker',
        DOCKER_HOST: `tcp://127.0.0.1:${addr.port}`,
      });
      assert.ok(dockerAdapter instanceof ContainerSpecRuntimeAdapter);
      assert.ok(dockerAdapter.driver instanceof DockerEngineDriver);

      const defaultAdapter = createRuntimeAdapterFromEnv({});
      assert.ok(defaultAdapter instanceof ServerlessRuntimeAdapter);
    } finally {
      await new Promise<void>((resolve) => mockDocker.close(() => resolve()));
    }
  });

  it('5. PlaywrightBotDriver enforces --disable-dev-shm-usage, route-abort SSRF guardrails, scoped cookie injection, guaranteed context.close(), and graceful unavailable error', async () => {
    let launchedArgs: string[] = [];
    let contextOpts: Record<string, unknown> = {};
    let addedCookies: any[] = [];
    let routeHandler: ((route: PlaywrightRouteLike) => Promise<void> | void) | null = null;
    let contextClosed = false;
    let browserClosed = false;

    const abortedUrls: string[] = [];
    const continuedUrls: string[] = [];

    const mockPlaywright: PlaywrightModuleLike = {
      chromium: {
        async launch(opts) {
          launchedArgs = opts.args;
          return {
            async newContext(optsCtx) {
              contextOpts = optsCtx;
              return {
                async addCookies(cookies) {
                  addedCookies = cookies;
                },
                async newPage() {
                  return {
                    async route(_pattern, handler) {
                      routeHandler = handler;
                    },
                    async goto(url) {
                      assert.ok(routeHandler, 'page.route must be registered before page.goto');
                      // Simulate navigation + subresource fetches through the installed route handler
                      const testUrls = [
                        url,
                        'http://169.254.169.254/latest/meta-data/',
                        'http://127.0.0.1:3000/api/me',
                        'https://evil.example/steal',
                      ];
                      for (const u of testUrls) {
                        await routeHandler({
                          request: () => ({
                            url: () => u,
                            isNavigationRequest: () => u === url,
                          }),
                          abort: async () => {
                            abortedUrls.push(u);
                          },
                          continue: async () => {
                            continuedUrls.push(u);
                          },
                        });
                      }
                    },
                    async click() {},
                    async fill() {},
                    async waitForTimeout() {},
                    on() {},
                    async close() {},
                  };
                },
                async close() {
                  contextClosed = true;
                },
              };
            },
            async close() {
              browserClosed = true;
            },
          };
        },
      },
    };

    const guardrails = {
      allowedOrigins: ['http://127.0.0.1:4100'],
      allowedLocalTestHosts: ['127.0.0.1:4100'],
      portalOrigins: ['http://127.0.0.1:3000'],
      denyPublicInternet: true,
      maxRedirects: 3,
    };
    const cookie = mintScopedBotCookie({
      secret: 'bot-test-cookie-secret-0123456789abcdef',
      labId: 'ch04-xss-stored',
      tenantId: 'u_p1_alice',
      targetOrigin: 'http://127.0.0.1:4100',
    });

    const driver = new PlaywrightBotDriver({
      loadPlaywright: async () => mockPlaywright,
    });
    const tracker = new BrowserProcessTracker();
    const ctrl = new AbortController();

    await assert.rejects(
      () =>
        driver.visit({
          url: 'http://127.0.0.1:4100/lab/ch04-xss-stored/review',
          labId: 'ch04-xss-stored',
          tenantId: 'u_p1_alice',
          cookie,
          scenario: buildDefaultAdminScenario(0),
          guardrails,
          signal: ctrl.signal,
          tracker,
        }),
      BotPolicyViolationError,
    );

    assert.ok(launchedArgs.includes('--disable-dev-shm-usage'));
    assert.equal(contextOpts.acceptDownloads, false);
    assert.equal(addedCookies.length, 1);
    assert.equal(addedCookies[0].url, 'http://127.0.0.1:4100');
    assert.deepEqual(continuedUrls, ['http://127.0.0.1:4100/lab/ch04-xss-stored/review']);
    assert.deepEqual(abortedUrls, [
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:3000/api/me',
      'https://evil.example/steal',
    ]);
    assert.equal(contextClosed, true, 'context.close() must always execute in finally');
    assert.equal(browserClosed, true, 'browser.close() must always execute in finally');
    assert.equal(tracker.activeCount, 0, 'tracker must release profile in finally');

    // Graceful diagnostic error when Playwright package is unavailable
    const unavailableDriver = new PlaywrightBotDriver({
      loadPlaywright: async () => {
        throw new PlaywrightUnavailableError(new Error('Cannot find package playwright'));
      },
    });
    await assert.rejects(
      () =>
        unavailableDriver.visit({
          url: 'http://127.0.0.1:4100/lab/ch04-xss-stored/review',
          labId: 'ch04-xss-stored',
          tenantId: 'u_p1_alice',
          cookie,
          scenario: buildDefaultAdminScenario(0),
          guardrails,
          signal: ctrl.signal,
          tracker,
        }),
      (err: unknown) =>
        err instanceof PlaywrightUnavailableError &&
        err.code === 'PLAYWRIGHT_UNAVAILABLE' &&
        err.message.includes('playwright'),
    );
  });
});
