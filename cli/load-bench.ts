// Load & performance benchmark across Portal + VPS-less Serverless Lab Hub.
// Run: npm run bench
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createPortalApp } from '../apps/portal/app.ts';
import { loadConfig } from '../apps/portal/config.ts';
import { createServerlessLabHandler } from '../apps/lab-shop/serverless.ts';
import { labSecret, sign } from '../core/crypto.ts';
import { MemoryStore } from '../core/store.ts';
import { Client } from './harness.ts';

const MASTER_SECRET = 'qat-load-bench-master-secret-0123456789abcdef';

export interface BenchResult {
  name: string;
  requests: number;
  concurrency: number;
  elapsedMs: number;
  rps: number;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  errors: number;
  errorRate: number;
  p95BudgetMs: number;
  passed: boolean;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function runBenchmark(opts: {
  name: string;
  requests: number;
  concurrency: number;
  p95BudgetMs: number;
  fn: (index: number) => Promise<void>;
}): Promise<BenchResult> {
  const latencies: number[] = [];
  let errors = 0;
  let nextIdx = 0;

  const startedAt = performance.now();
  const workers = Array.from({ length: opts.concurrency }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= opts.requests) break;
      const t0 = performance.now();
      try {
        await opts.fn(idx);
      } catch {
        errors += 1;
      } finally {
        latencies.push(performance.now() - t0);
      }
    }
  });
  await Promise.all(workers);
  const elapsedMs = performance.now() - startedAt;

  latencies.sort((a, b) => a - b);
  const rps = elapsedMs > 0 ? (opts.requests / elapsedMs) * 1000 : 0;
  const minMs = latencies[0] ?? 0;
  const p50Ms = percentile(latencies, 50);
  const p95Ms = percentile(latencies, 95);
  const p99Ms = percentile(latencies, 99);
  const maxMs = latencies[latencies.length - 1] ?? 0;
  const errorRate = opts.requests > 0 ? errors / opts.requests : 0;
  const passed = errors === 0 && p95Ms <= opts.p95BudgetMs;

  return {
    name: opts.name,
    requests: opts.requests,
    concurrency: opts.concurrency,
    elapsedMs: round2(elapsedMs),
    rps: round2(rps),
    minMs: round2(minMs),
    p50Ms: round2(p50Ms),
    p95Ms: round2(p95Ms),
    p99Ms: round2(p99Ms),
    maxMs: round2(maxMs),
    errors,
    errorRate: round2(errorRate * 100),
    p95BudgetMs: opts.p95BudgetMs,
    passed,
  };
}

async function runConcurrentLearnerScenario(opts: {
  name: string;
  learners: readonly { uid: string; portalClient: Client }[];
  labBase: string;
  roundsPerLearner: number;
  p95BudgetMs: number;
}): Promise<BenchResult> {
  const latencies: number[] = [];
  let errors = 0;
  let totalRequests = 0;

  const timed = async (op: () => Promise<void>) => {
    totalRequests += 1;
    const t0 = performance.now();
    try {
      await op();
    } catch {
      errors += 1;
    } finally {
      latencies.push(performance.now() - t0);
    }
  };

  const startedAt = performance.now();
  await Promise.all(
    opts.learners.map(async ({ portalClient }) => {
      const labClient = new Client(opts.labBase);
      for (let round = 0; round < opts.roundsPerLearner; round++) {
        let launchPath = '';
        await timed(async () => {
          const r = await portalClient.post('/api/labs/ch01-orders-idor/launch', {});
          if (r.status !== 200) throw new Error(`launch status ${r.status}`);
          const data = r.json() as { url?: string };
          if (!data.url) throw new Error('missing launch url');
          const u = new URL(data.url);
          launchPath = `${u.pathname}${u.search}`;
        });

        await timed(async () => {
          if (!launchPath) throw new Error('skipped enter due to missing launchPath');
          const enter = await labClient.get(launchPath);
          if (enter.status !== 302) throw new Error(`enter status ${enter.status}`);
        });

        await timed(async () => {
          const status = await labClient.get('/lab/ch01-orders-idor/api/status');
          if (status.status !== 200) throw new Error(`lab status ${status.status}`);
        });

        await timed(async () => {
          const traffic = await portalClient.get('/api/labs/ch01-orders-idor/traffic?after=0');
          if (traffic.status !== 200) throw new Error(`traffic status ${traffic.status}`);
        });

        await timed(async () => {
          const catalog = await portalClient.get('/api/labs');
          if (catalog.status !== 200) throw new Error(`labs status ${catalog.status}`);
        });
      }
    }),
  );
  const elapsedMs = performance.now() - startedAt;

  latencies.sort((a, b) => a - b);
  const rps = elapsedMs > 0 ? (totalRequests / elapsedMs) * 1000 : 0;
  const minMs = latencies[0] ?? 0;
  const p50Ms = percentile(latencies, 50);
  const p95Ms = percentile(latencies, 95);
  const p99Ms = percentile(latencies, 99);
  const maxMs = latencies[latencies.length - 1] ?? 0;
  const errorRate = totalRequests > 0 ? errors / totalRequests : 0;
  const passed = errors === 0 && p95Ms < opts.p95BudgetMs;

  return {
    name: opts.name,
    requests: totalRequests,
    concurrency: opts.learners.length,
    elapsedMs: round2(elapsedMs),
    rps: round2(rps),
    minMs: round2(minMs),
    p50Ms: round2(p50Ms),
    p95Ms: round2(p95Ms),
    p99Ms: round2(p99Ms),
    maxMs: round2(maxMs),
    errors,
    errorRate: round2(errorRate * 100),
    p95BudgetMs: opts.p95BudgetMs,
    passed,
  };
}

async function listenLoopback(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return (server.address() as AddressInfo).port;
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}

async function main() {
  const concurrentOnly = process.argv.includes('--concurrent');
  const store = new MemoryStore();
  const now = Date.now();
  const learnerCount = 25;

  // Seed 25 learners with realistic solve history & accepted rules so /api/leaderboard and concurrent launches work cleanly.
  const invites: string[] = [];
  for (let i = 1; i <= learnerCount; i++) {
    const uid = `u_bench_${i}`;
    invites.push(`bench_code_${i}:${uid}:Bench Learner ${i}`);
    await store.putUser({
      id: uid,
      name: `Bench Learner ${i}`,
      handle: `bench_user_${i}`,
      role: 'student',
      showOnLeaderboard: true,
      rulesAcceptedAt: now - 86_400_000,
      rulesVersion: '2026-01',
      createdAt: now - i * 86_400_000,
    });
    if (i % 2 === 0) {
      await store.putProgress(uid, 'ch01-orders-idor', {
        firstOpenAt: now - 3_600_000,
        lastActivityAt: now - 600_000,
        activeMinutes: 12 + (i % 10),
        wrongSubmits: i % 3,
        solvedAt: now - i * 60_000,
      });
    }
    if (i % 3 === 0) {
      await store.putProgress(uid, 'ch01-admin-access', {
        firstOpenAt: now - 2_400_000,
        lastActivityAt: now - 300_000,
        activeMinutes: 8 + (i % 7),
        wrongSubmits: 0,
        solvedAt: now - i * 45_000,
      });
    }
  }

  const benchLabIds = ['ch01-orders-idor', 'ch01-admin-access'];
  const labHandler = createServerlessLabHandler({
    secrets: Object.fromEntries(benchLabIds.map((id) => [id, labSecret(MASTER_SECRET, id)])),
    dataDir: ':memory:',
    portalOrigin: 'http://127.0.0.1:3001',
    labIds: benchLabIds,
  });
  const labServer = createServer((req, res) => {
    void labHandler(req, res);
  });
  const labPort = await listenLoopback(labServer);
  const labBase = `http://127.0.0.1:${labPort}`;

  const cfg = loadConfig({
    MASTER_SECRET,
    ALLOW_UNVERIFIED: '1',
    TRUST_PROXY: '1',
    LAB_URL_TEMPLATE: `${labBase}/lab/{lab}`,
    WEB_ORIGIN: 'http://127.0.0.1:3001',
    INVITES: invites.join(','),
  });

  const portalServer = createServer(createPortalApp(cfg, store));
  const portalPort = await listenLoopback(portalServer);
  const portalBase = `http://127.0.0.1:${portalPort}`;

  try {
    // Warm up lazy initialization & establish 25 authenticated learner sessions from distinct simulated IPs.
    const learners = await Promise.all(
      Array.from({ length: learnerCount }, async (_, idx) => {
        const i = idx + 1;
        const uid = `u_bench_${i}`;
        const portalClient = new Client(portalBase);
        const loginRes = await portalClient.req('/api/login', {
          method: 'POST',
          headers: { 'x-forwarded-for': `10.24.0.${i}` },
          body: JSON.stringify({ code: `bench_code_${i}` }),
        });
        if (loginRes.status !== 200) {
          throw new Error(`Benchmark login failed for ${uid} with status ${loginRes.status}`);
        }
        return { uid, portalClient };
      }),
    );
    const authCookie = `psess=${learners[0]!.portalClient.jar.get('psess')}`;
    const warmPortal = await fetch(`${portalBase}/api/healthz`);
    if (!warmPortal.ok) {
      throw new Error(`Portal healthz warmup failed with status ${warmPortal.status}`);
    }
    const warmLab = await fetch(`${labBase}/healthz`);
    if (!warmLab.ok) {
      throw new Error(`Lab hub warmup failed with status ${warmLab.status}`);
    }

    const idorSecret = labSecret(MASTER_SECRET, 'ch01-orders-idor');
    const tenantIds = Array.from({ length: 16 }, (_, i) => `u_bench_tenant_${i + 1}`);

    const results: BenchResult[] = [];

    if (!concurrentOnly) {
      results.push(
        await runBenchmark({
          name: 'portal GET /api/healthz',
          requests: 200,
          concurrency: 25,
          p95BudgetMs: 250,
          async fn() {
            const r = await fetch(`${portalBase}/api/healthz`);
            if (r.status !== 200) throw new Error(`status ${r.status}`);
            await r.text();
          },
        }),
      );

      results.push(
        await runBenchmark({
          name: 'portal GET /api/labs',
          requests: 150,
          concurrency: 20,
          p95BudgetMs: 500,
          async fn() {
            const r = await fetch(`${portalBase}/api/labs`, {
              headers: { Cookie: authCookie },
            });
            if (r.status !== 200) throw new Error(`status ${r.status}`);
            await r.text();
          },
        }),
      );

      results.push(
        await runBenchmark({
          name: 'portal GET /api/leaderboard',
          requests: 100,
          concurrency: 15,
          p95BudgetMs: 500,
          async fn() {
            const r = await fetch(`${portalBase}/api/leaderboard`, {
              headers: { Cookie: authCookie },
            });
            if (r.status !== 200) throw new Error(`status ${r.status}`);
            await r.text();
          },
        }),
      );

      results.push(
        await runBenchmark({
          name: 'lab-shop multi-tenant /enter + storefront',
          requests: 80,
          concurrency: 16,
          p95BudgetMs: 1000,
          async fn(index) {
            const uid = tenantIds[index % tenantIds.length];
            const tok = sign(idorSecret, { uid, lab: 'ch01-orders-idor' }, 300);
            const client = new Client(labBase);
            const enter = await client.get(
              `/lab/ch01-orders-idor/enter?token=${encodeURIComponent(tok)}`,
            );
            if (enter.status !== 302) throw new Error(`enter status ${enter.status}`);
            const home = await client.get('/lab/ch01-orders-idor/');
            if (home.status !== 200) throw new Error(`home status ${home.status}`);
            const status = await client.get('/lab/ch01-orders-idor/api/status');
            if (status.status !== 200) throw new Error(`status ${status.status}`);
          },
        }),
      );
    }

    // 25 concurrent learners launching labs, polling status/traffic, and listing /api/labs in parallel
    results.push(
      await runConcurrentLearnerScenario({
        name: '25-user concurrent launch+status+traffic+labs',
        learners,
        labBase,
        roundsPerLearner: 2,
        p95BudgetMs: 500,
      }),
    );

    console.log('\n=== Try2AT Load & Performance Benchmark ===');
    console.log(
      [
        'Workload'.padEnd(45),
        'Reqs'.padStart(5),
        'Conc'.padStart(5),
        'Req/s'.padStart(9),
        'p50ms'.padStart(8),
        'p95ms'.padStart(8),
        'p99ms'.padStart(8),
        'Err%'.padStart(7),
        'Status'.padStart(8),
      ].join(' | '),
    );
    console.log('-'.repeat(125));

    let allPassed = true;
    for (const r of results) {
      if (!r.passed) allPassed = false;
      console.log(
        [
          r.name.padEnd(45),
          String(r.requests).padStart(5),
          String(r.concurrency).padStart(5),
          r.rps.toFixed(1).padStart(9),
          r.p50Ms.toFixed(2).padStart(8),
          r.p95Ms.toFixed(2).padStart(8),
          r.p99Ms.toFixed(2).padStart(8),
          `${r.errorRate.toFixed(2)}%`.padStart(7),
          (r.passed ? 'PASS' : 'FAIL').padStart(8),
        ].join(' | '),
      );
    }
    console.log('');

    if (!allPassed) {
      console.error('Benchmark FAILED: error rate > 0% or p95 exceeded budget.');
      process.exitCode = 1;
    } else {
      console.log(
        'Benchmark PASSED: 0.00% error rate across all workloads within latency budgets.',
      );
    }
  } finally {
    await Promise.all([closeServer(portalServer), closeServer(labServer)]);
    await labHandler.close();
  }
}

void main();
