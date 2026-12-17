/**
 * Comprehensive verification suite for Try2AT Lab Instance Orchestrator (`ORC-001`..`ORC-060`).
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { INTERNAL_KEY_HEADER, type InstanceStateRequest } from '../../core/internal-contract.ts';
import {
  ContainerSpecRuntimeAdapter,
  InMemoryContainerEngineDriver,
  InstanceReaper,
  Orchestrator,
  OrchestratorError,
  ServerlessRuntimeAdapter,
  canTransitionState,
  createOrchestratorApp,
  parseResourceSpec,
  renderExpiredInstancePage,
  withTimeout,
  type ContainerEngineDriver,
} from './index.ts';

const TEST_INTERNAL_KEY = 'orc_test_internal_key_0123456789abcdef';
const TEST_MASTER = 'test-master-secret-orchestrator-suite-only';

async function startHttpServer(
  app: ReturnType<typeof createOrchestratorApp>,
): Promise<{ server: Server; baseUrl: string }> {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

describe('ORC-001..ORC-060: Lab Instance Orchestrator Lifecycle, Quota, Reaper & Security', () => {
  it('enforces valid lifecycle state machine transitions and rejects invalid jumps', () => {
    assert.equal(canTransitionState('queued', 'starting'), true);
    assert.equal(canTransitionState('starting', 'running'), true);
    assert.equal(canTransitionState('running', 'stopping'), true);
    assert.equal(canTransitionState('stopping', 'stopped'), true);
    assert.equal(canTransitionState('stopping', 'expired'), true);
    assert.equal(canTransitionState('starting', 'error'), true);
    // Terminal states cannot resurrect
    assert.equal(canTransitionState('stopped', 'running'), false);
    assert.equal(canTransitionState('expired', 'running'), false);
    assert.equal(canTransitionState('queued', 'running'), false);
  });

  it('ORC-011 / ORC-013 / ORC-014: parses lab.yaml resources, passes FLAG & labSecret, never MASTER_SECRET', async () => {
    const parsed = parseResourceSpec({ cpu: '500m', memory: '512Mi', pidsLimit: 120 });
    assert.equal(parsed.cpus, 0.5);
    assert.equal(parsed.memoryMb, 512);
    assert.equal(parsed.pidsLimit, 120);

    const def = parseResourceSpec();
    assert.equal(def.cpus, 0.5);
    assert.equal(def.memoryMb, 256);

    const secret = labSecret(TEST_MASTER, 'ch01-orders-idor');
    const flag = flagFor(secret, 'u_learner_1');
    const orc = new Orchestrator({
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });

    const res = await orc.launch({
      uid: 'u_learner_1',
      labId: 'ch01-orders-idor',
      flag,
      labSecret: secret,
      resources: { cpu: '1', memory: '512Mi' },
    });
    assert.equal(res.state, 'running');
    assert.equal(res.reused, false);
    assert.equal(res.instance.env.FLAG, flag);
    assert.equal(res.instance.env.LAB_SECRET, secret);
    assert.equal(res.instance.env.MASTER_SECRET, undefined);
    assert.equal(res.instance.env.INTERNAL_API_KEY, undefined);
    assert.equal(res.instance.resources.cpus, 1);
    assert.equal(res.instance.resources.memoryMb, 512);

    // Idempotent launch returns same running instance
    const again = await orc.launch({
      uid: 'u_learner_1',
      labId: 'ch01-orders-idor',
      flag,
      labSecret: secret,
    });
    assert.equal(again.state, 'running');
    assert.equal(again.reused, true);
    assert.equal(again.instance.id, res.instance.id);
    await orc.shutdown();
  });

  it('ORC-035 / ORC-059: enforces per-user concurrency limit (evicting prior lab with warning metadata)', async () => {
    const orc = new Orchestrator({
      maxConcurrent: 5,
      maxPerUser: 1,
      evictOldestOnUserLimit: true,
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });

    const first = await orc.launch({ uid: 'u1', labId: 'ch01-orders-idor' });
    assert.equal(first.state, 'running');

    const second = await orc.launch({ uid: 'u1', labId: 'ch02-sql-filter' });
    assert.equal(second.state, 'running');
    assert.equal(second.replacedInstanceId, first.instance.id);
    assert.equal(orc.getInstance(first.instance.id)?.state, 'stopped');
    assert.equal(orc.listUserActiveInstances('u1').length, 1);
    assert.equal(orc.listUserActiveInstances('u1')[0].id, second.instance.id);

    // Non-evicting mode rejects with 409
    const strictOrc = new Orchestrator({
      maxPerUser: 1,
      evictOldestOnUserLimit: false,
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });
    await strictOrc.launch({ uid: 'u1', labId: 'ch01-orders-idor' });
    await assert.rejects(
      () => strictOrc.launch({ uid: 'u1', labId: 'ch02-sql-filter' }),
      (e: unknown) =>
        e instanceof OrchestratorError && e.status === 409 && e.code === 'user_concurrency_limit',
    );
  });

  it('ORC-029..ORC-037 / ORC-054: enforces global pool, fair FIFO queue, position, wait estimate, queue-full 503, leave, and auto-promotion', async () => {
    const orc = new Orchestrator({
      maxConcurrent: 1,
      maxQueue: 2,
      avgDurationMs: 60_000,
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });

    const active = await orc.launch({ uid: 'u1', labId: 'ch01-orders-idor' });
    assert.equal(active.state, 'running');

    const q1 = await orc.launch({ uid: 'u2', labId: 'ch01-orders-idor' });
    assert.equal(q1.state, 'queued');
    assert.equal(q1.position, 1);
    assert.ok(q1.estimatedWaitMs > 0);

    const q2 = await orc.launch({ uid: 'u3', labId: 'ch01-orders-idor' });
    assert.equal(q2.state, 'queued');
    assert.equal(q2.position, 2);

    // Queue full -> 503 polite rejection (`ORC-036`)
    await assert.rejects(
      () => orc.launch({ uid: 'u4', labId: 'ch01-orders-idor' }),
      (e: unknown) => e instanceof OrchestratorError && e.status === 503 && e.code === 'queue_full',
    );

    // u3 leaves queue (`ORC-034`)
    assert.equal(orc.leaveQueue('u3', 'ch01-orders-idor'), true);
    assert.equal(orc.getQueuePosition('u3', 'ch01-orders-idor'), null);

    // Stopping u1's instance automatically promotes u2 (`ORC-033`)
    await orc.stopInstance(active.instance.id);
    const u2Inst = orc.getUserInstance('u2', 'ch01-orders-idor');
    assert.ok(u2Inst);
    assert.equal(u2Inst.state, 'running');
    assert.equal(orc.getMetrics().queued, 0);
  });

  it('ORC-021 / ORC-022: extends TTL up to maxExtensions and hard maxTotalTtlMs cap', async () => {
    const orc = new Orchestrator({
      defaultTtlMs: 30 * 60_000,
      extensionMs: 20 * 60_000,
      maxExtensions: 4,
      maxTotalTtlMs: 60 * 60_000, // 60 min hard cap reached after 2 extensions
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });

    const launched = await orc.launch({ uid: 'u1', labId: 'ch01-orders-idor' });
    assert.equal(launched.state, 'running');

    const e1 = orc.extend(launched.instance.id);
    assert.equal(e1.extensions, 1);
    assert.equal(e1.expiresAt, launched.instance.createdAt + 50 * 60_000);

    const e2 = orc.extend(launched.instance.id);
    assert.equal(e2.extensions, 2);
    // Clamped to maxTotalTtlMs (60 min)
    assert.equal(e2.expiresAt, launched.instance.createdAt + 60 * 60_000);

    // Further extension rejected due to ttl_cap_reached
    assert.throws(
      () => orc.extend(launched.instance.id),
      (err: unknown) => err instanceof OrchestratorError && err.code === 'ttl_cap_reached',
    );
  });

  it('ORC-019 / ORC-020 / ORC-028 / ORC-055: TTL reaper expires instances and emits signed state webhooks to Portal', async () => {
    const webhooks: InstanceStateRequest[] = [];
    const orc = new Orchestrator({
      defaultTtlMs: 60_000,
      internalApiKey: TEST_INTERNAL_KEY,
      notifyPortal: async (payload) => {
        webhooks.push(payload);
      },
      quietLogs: true,
    });

    const launched = await orc.launch({ uid: 'u1', labId: 'ch01-orders-idor' });
    assert.equal(launched.state, 'running');

    const reaper = new InstanceReaper(orc, { intervalMs: 100 });
    const sweep = await reaper.sweepOnce(launched.instance.expiresAt + 500);
    assert.equal(sweep.expiredCount, 1);
    assert.equal(orc.getInstance(launched.instance.id)?.state, 'expired');
    assert.equal(orc.listRunning().length, 0);

    const states = webhooks.map((w) => w.state);
    assert.deepEqual(states, ['starting', 'running', 'stopping', 'expired']);
    reaper.stop();
  });

  it('ORC-007 / ORC-024..ORC-027 / ORC-056: survives Orchestrator restart and prunes runtime orphans', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'try2at-orc-state-'));
    const stateFilePath = join(tmp, 'orchestrator-state.json');
    try {
      const driver = new InMemoryContainerEngineDriver();
      const adapter1 = new ContainerSpecRuntimeAdapter({ driver });
      const orc1 = new Orchestrator({
        adapter: adapter1,
        stateFilePath,
        internalApiKey: TEST_INTERNAL_KEY,
        quietLogs: true,
      });

      const a = await orc1.launch({ uid: 'u1', labId: 'ch01-orders-idor' });
      assert.equal(a.state, 'running');

      // Inject an orphan container, network, volume, and unused image directly into driver
      driver.networks.set('orphan_net_1', {
        instanceId: 'ghost_999',
        subnetCidr: '172.30.99.0/29',
      });
      driver.volumes.set('orphan_vol_1', { instanceId: 'ghost_999', name: 'orphan_vol_1' });
      driver.unusedImagesCount = 2;

      // Simulate restart with fresh Orchestrator instance pointing to same stateFilePath & driver
      const adapter2 = new ContainerSpecRuntimeAdapter({ driver });
      const orc2 = new Orchestrator({
        adapter: adapter2,
        stateFilePath,
        internalApiKey: TEST_INTERNAL_KEY,
        quietLogs: true,
      });

      // Running instance recovered intact!
      const recovered = orc2.getInstance(a.instance.id);
      assert.ok(recovered);
      assert.equal(recovered.state, 'running');
      assert.equal(recovered.uid, 'u1');

      // Reconcile orphans cleans ghost network/volume/images WITHOUT touching recovered instance
      const pruned = await orc2.reconcileOrphans();
      assert.equal(pruned.removedNetworks, 1);
      assert.equal(pruned.removedVolumes, 1);
      assert.equal(pruned.prunedUnusedImages, 2);
      assert.equal(driver.containers.size, 1);
      assert.equal(driver.networks.size, 1);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('ORC-009 / ORC-017 / ORC-057 / ORC-058: handles Docker timeout and disk-full failure with clean rollback and zero ghost instances', async () => {
    // 1. Docker timeout (`ORC-009`, `ORC-057`)
    await assert.rejects(
      () => withTimeout(() => new Promise((r) => setTimeout(r, 200)), 25, 'docker.create'),
      /timed out after 25ms/i,
    );

    // 2. Disk full during startContainer (`ORC-058`) rolls back already-created network cleanly
    const baseDriver = new InMemoryContainerEngineDriver();
    const failingDriver: ContainerEngineDriver = {
      ...baseDriver,
      createNetwork: (net) => baseDriver.createNetwork(net),
      removeNetwork: (name) => baseDriver.removeNetwork(name),
      startContainer: async () => {
        throw new Error('ENOSPC: no space left on device');
      },
      restartContainer: (n) => baseDriver.restartContainer(n),
      stopAndRemoveContainer: (n) => baseDriver.stopAndRemoveContainer(n),
      probeHealth: (s) => baseDriver.probeHealth(s),
      registerRoute: (o, u) => baseDriver.registerRoute(o, u),
      revokeRoute: (o) => baseDriver.revokeRoute(o),
      listManagedResources: () => baseDriver.listManagedResources(),
      removeVolume: (v) => baseDriver.removeVolume(v),
      pruneUnusedImages: () => baseDriver.pruneUnusedImages(),
    };

    const orc = new Orchestrator({
      adapter: new ContainerSpecRuntimeAdapter({ driver: failingDriver }),
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });

    await assert.rejects(
      () => orc.launch({ uid: 'u1', labId: 'ch01-orders-idor' }),
      (e: unknown) =>
        e instanceof OrchestratorError && e.status === 502 && /ENOSPC/i.test(e.message),
    );
    assert.equal(orc.listRunning().length, 0);
    // Network created before ENOSPC was rolled back -> zero leaked networks!
    assert.equal(baseDriver.networks.size, 0);
    assert.equal(baseDriver.containers.size, 0);
    assert.equal(baseDriver.routes.size, 0);
  });

  it('ORC-052 / ORC-053: 50 sequential launch & destroy cycles leak ZERO containers, networks, volumes, or routes', async () => {
    const driver = new InMemoryContainerEngineDriver();
    const orc = new Orchestrator({
      adapter: new ContainerSpecRuntimeAdapter({ driver }),
      maxConcurrent: 5,
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });

    for (let i = 0; i < 50; i++) {
      const res = await orc.launch({
        uid: `soak_user_${i}`,
        labId: 'ch01-orders-idor',
        resources: { cpu: '0.5', memory: '256Mi' },
      });
      assert.equal(res.state, 'running');
      assert.ok(res.instance.handle?.containerSpec);
      await orc.stopInstance(res.instance.id);
    }

    assert.equal(orc.listRunning().length, 0);
    assert.equal(driver.containers.size, 0);
    assert.equal(driver.networks.size, 0);
    assert.equal(driver.volumes.size, 0);
    assert.equal(driver.routes.size, 0);
    assert.equal(orc.getMetrics().totalCreated, 50);
    assert.equal(orc.getMetrics().totalStopped, 50);
  });

  it('ORC-043: enforces per-instance owner access token blocking cross-user URL access', async () => {
    const orc = new Orchestrator({
      internalApiKey: TEST_INTERNAL_KEY,
      quietLogs: true,
    });
    const res = await orc.launch({ uid: 'alice', labId: 'ch01-orders-idor' });
    assert.equal(res.state, 'running');
    assert.ok(res.instance.accessToken);

    assert.equal(
      orc.verifyInstanceAccess(res.instance.id, res.instance.accessToken, 'alice'),
      true,
    );
    // Bob knowing Alice's instance URL / token cannot pass as Bob
    assert.equal(orc.verifyInstanceAccess(res.instance.id, res.instance.accessToken, 'bob'), false);
    // Missing or tampered token fails
    assert.equal(orc.verifyInstanceAccess(res.instance.id, undefined, 'alice'), false);
    assert.equal(orc.verifyInstanceAccess(res.instance.id, 'forged.token', 'alice'), false);
  });

  it('ORC-004 / ORC-042 / ORC-045..ORC-049 / ORC-060: HTTP API auth, endpoints, reset, maintenance, stop-all, metrics alerts & expired page', async () => {
    const orc = new Orchestrator({
      maxConcurrent: 4,
      maxQueue: 10,
      queueDepthAlertThreshold: 2,
      failureRateAlertThreshold: 0.2,
      internalApiKey: TEST_INTERNAL_KEY,
      portalOrigin: 'https://portal.try2at.local',
      quietLogs: true,
    });
    const app = createOrchestratorApp(orc, {
      internalApiKey: TEST_INTERNAL_KEY,
      portalOrigin: 'https://portal.try2at.local',
    });
    const { server, baseUrl } = await startHttpServer(app);

    try {
      // 1. /healthz is open without X-Internal-Key
      const health = await fetch(`${baseUrl}/healthz`);
      assert.equal(health.status, 200);
      const healthJson = (await health.json()) as { ok: boolean; mode: string };
      assert.equal(healthJson.ok, true);
      assert.equal(healthJson.mode, 'serverless');

      // 2. Protected endpoints reject missing or invalid X-Internal-Key with 401 (`ORC-004`)
      for (const [method, path] of [
        ['GET', '/instances'],
        ['POST', '/instances'],
        ['GET', '/metrics'],
        ['POST', '/instances/stop-all'],
      ] as const) {
        const noKey = await fetch(`${baseUrl}${path}`, { method });
        assert.equal(noKey.status, 401, `${method} ${path} without key must be 401`);
        const badKey = await fetch(`${baseUrl}${path}`, {
          method,
          headers: { [INTERNAL_KEY_HEADER]: 'wrong-key' },
        });
        assert.equal(badKey.status, 401, `${method} ${path} with wrong key must be 401`);
      }

      const authHeaders = {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: TEST_INTERNAL_KEY,
      };

      // 3. POST /instances (create + idempotent reuse)
      const create1 = await fetch(`${baseUrl}/instances`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ uid: 'u1', labId: 'ch01-orders-idor' }),
      });
      assert.equal(create1.status, 201);
      const body1 = (await create1.json()) as { state: string; instance: { id: string } };
      assert.equal(body1.state, 'running');
      const instId = body1.instance.id;

      const createIdempotent = await fetch(`${baseUrl}/instances`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ uid: 'u1', labId: 'ch01-orders-idor' }),
      });
      assert.equal(createIdempotent.status, 200);

      // 4. GET /instances/:id, POST /instances/:id/extend, POST /instances/:id/reset
      const getRes = await fetch(`${baseUrl}/instances/${instId}`, { headers: authHeaders });
      assert.equal(getRes.status, 200);

      const extRes = await fetch(`${baseUrl}/instances/${instId}/extend`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(extRes.status, 200);

      const resetRes = await fetch(`${baseUrl}/instances/${instId}/reset`, {
        method: 'POST',
        headers: authHeaders,
      });
      assert.equal(resetRes.status, 200);
      const resetJson = (await resetRes.json()) as { instance: { resetCount: number } };
      assert.equal(resetJson.instance.resetCount, 1);

      // 5. Concurrent load burst (`ORC-060`) triggers queue depth alert (`ORC-047`)
      await Promise.all(
        ['u2', 'u3', 'u4', 'u5', 'u6', 'u7'].map((uid) =>
          fetch(`${baseUrl}/instances`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ uid, labId: 'ch01-orders-idor' }),
          }),
        ),
      );
      const metricsRes = await fetch(`${baseUrl}/metrics`, { headers: authHeaders });
      assert.equal(metricsRes.status, 200);
      const metrics = (await metricsRes.json()) as {
        running: number;
        queued: number;
        avgProvisionMs: number;
        alerts: Array<{ code: string }>;
      };
      assert.equal(metrics.running, 4);
      assert.equal(metrics.queued, 3);
      assert.ok(metrics.avgProvisionMs >= 0);
      assert.ok(metrics.alerts.some((a) => a.code === 'queue_depth_high'));

      // 6. Maintenance mode (`ORC-048`): rejects new launches while keeping existing 4 running
      const maintOn = await fetch(`${baseUrl}/maintenance`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(maintOn.status, 200);
      const blockedLaunch = await fetch(`${baseUrl}/instances`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ uid: 'u99', labId: 'ch01-orders-idor' }),
      });
      assert.equal(blockedLaunch.status, 503);
      assert.equal(orc.listRunning().length, 4);

      // 7. Emergency stop-all kill switch (`ORC-049`) stops all active & clears queue
      const stopAllRes = await fetch(`${baseUrl}/instances/stop-all`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ reason: 'security_drill' }),
      });
      assert.equal(stopAllRes.status, 200);
      const stopAllJson = (await stopAllRes.json()) as {
        ok: boolean;
        stoppedCount: number;
        clearedQueueCount: number;
      };
      assert.equal(stopAllJson.ok, true);
      assert.equal(stopAllJson.stoppedCount, 4);
      assert.equal(stopAllJson.clearedQueueCount, 3);
      assert.equal(orc.listRunning().length, 0);

      // 8. Expired Instance HTML page (`ORC-042`) renders safely & escapes XSS
      const expRes = await fetch(
        `${baseUrl}/expired?labId=ch01-orders-idor&instanceId=${encodeURIComponent('<script>alert(1)</script>')}`,
      );
      assert.equal(expRes.status, 410);
      const expHtml = await expRes.text();
      assert.ok(expHtml.includes('Return to Portal &amp; Launch New Instance'));
      assert.ok(!expHtml.includes('<script>alert(1)</script>'));
      assert.ok(expHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
      assert.equal(expRes.headers.get('cross-origin-opener-policy'), 'same-origin');
      assert.equal(expRes.headers.get('cross-origin-resource-policy'), 'same-origin');
    } finally {
      await closeServer(server);
      await orc.shutdown();
    }
  });

  it('Serverless in-process adapter routes directly to apps/lab-shop/serverless.ts (VPS-less mode)', async () => {
    const adapter = new ServerlessRuntimeAdapter({
      serverlessOptions: {
        secrets: { 'ch01-orders-idor': labSecret(TEST_MASTER, 'ch01-orders-idor') },
        labIds: ['ch01-orders-idor'],
        dataDir: ':memory:',
      },
    });
    try {
      const mounted = await adapter.getServerlessHandler().getMountedLabs();
      assert.equal(mounted.length, 1);
      assert.equal(mounted[0].id, 'ch01-orders-idor');
    } finally {
      await adapter.close();
    }
  });

  it('renders expired page safely with fallback portal URL against javascript: scheme', () => {
    const html = renderExpiredInstancePage({
      portalUrl: 'javascript:alert(1)',
      labId: 'ch01-orders-idor',
      reason: 'expired',
    });
    assert.ok(!html.includes('javascript:alert(1)'));
    assert.ok(html.includes('href="/labs/ch01-orders-idor"'));
  });
});
