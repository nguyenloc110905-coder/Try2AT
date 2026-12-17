import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { Client } from '../../cli/harness.ts';
import { flagFor, labSecret, sign } from '../../core/crypto.ts';
import { MemoryStore } from '../../core/store.ts';
import { createServerlessLabHandler, type ServerlessLabHandler } from '../lab-shop/serverless.ts';
import { createPortalApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER_SECRET = 'qat-resilience-master-secret-9876543210abcdef';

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

async function createResilienceEnv(studentCount = 12) {
  const store = new MemoryStore();
  const labIds = ['ch01-orders-idor', 'ch01-admin-access'];
  const labHandler: ServerlessLabHandler = createServerlessLabHandler({
    secrets: Object.fromEntries(labIds.map((id) => [id, labSecret(MASTER_SECRET, id)])),
    dataDir: ':memory:',
    portalOrigin: 'http://127.0.0.1:3001',
    labIds,
  });
  const labServer = createServer((req, res) => {
    void labHandler(req, res);
  });
  const labPort = await listenLoopback(labServer);
  const labBase = `http://127.0.0.1:${labPort}`;

  const invites: string[] = [];
  for (let i = 1; i <= studentCount; i++) {
    invites.push(`code_${i}:u_res_${i}:Learner ${i}`);
  }
  invites.push('staff_res:u_res_staff:Staff Resilience:staff');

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

  return {
    store,
    portalBase,
    labBase,
    async close() {
      await Promise.all([closeServer(portalServer), closeServer(labServer)]);
      await labHandler.close();
    },
  };
}

test('QAT Resilience 1: Concurrent parallel valid flag submissions produce idempotent single solve event', async () => {
  const env = await createResilienceEnv(2);
  try {
    const learner = new Client(env.portalBase);
    assert.equal((await learner.post('/api/login', { code: 'code_1' })).status, 200);
    assert.equal((await learner.post('/api/labs/ch01-orders-idor/open', {})).status, 200);

    const validFlag = flagFor(labSecret(MASTER_SECRET, 'ch01-orders-idor'), 'u_res_1');
    const parallelCount = 8;

    const results = await Promise.all(
      Array.from({ length: parallelCount }, () =>
        learner.post('/api/labs/ch01-orders-idor/submit', { flag: validFlag }),
      ),
    );

    for (const r of results) {
      assert.equal(r.status, 200);
      assert.equal(r.json().correct, true);
      assert.equal(r.json().solved, true);
    }

    const events = await env.store.listEvents(200);
    const solveEvents = events.filter(
      (e) => e.type === 'solve' && e.uid === 'u_res_1' && e.labId === 'ch01-orders-idor',
    );
    assert.equal(
      solveEvents.length,
      1,
      `expected exactly 1 solve event under ${parallelCount} parallel submissions, got ${solveEvents.length}`,
    );

    const prog = await env.store.getProgress('u_res_1', 'ch01-orders-idor');
    assert.ok(typeof prog.solvedAt === 'number' && prog.solvedAt > 0);
  } finally {
    await env.close();
  }
});

test('QAT Resilience 2: Concurrent parallel wrong flag submissions enforce exact rate limit & accurate wrongSubmits count', async () => {
  const env = await createResilienceEnv(2);
  try {
    const learner = new Client(env.portalBase);
    assert.equal((await learner.post('/api/login', { code: 'code_2' })).status, 200);

    const totalRequests = 15;
    const results = await Promise.all(
      Array.from({ length: totalRequests }, (_, idx) =>
        learner.post('/api/labs/ch01-orders-idor/submit', {
          flag: `FLAG{00000000000000${String(idx).padStart(2, '0')}}`,
        }),
      ),
    );

    const okCount = results.filter((r) => r.status === 200 && r.json().correct === false).length;
    const limited = results.filter((r) => r.status === 429);

    assert.equal(okCount, 10, `expected exactly 10 allowed attempts, got ${okCount}`);
    assert.equal(
      limited.length,
      5,
      `expected exactly 5 rate-limited responses, got ${limited.length}`,
    );
    for (const r of limited) {
      assert.equal(r.json().code, 'rate_limited');
      assert.ok(Number(r.headers.get('retry-after')) >= 1);
      assert.equal(r.headers.get('x-ratelimit-remaining'), '0');
    }

    const prog = await env.store.getProgress('u_res_2', 'ch01-orders-idor');
    assert.equal(
      prog.wrongSubmits,
      10,
      `expected exact wrongSubmits=10 without lost updates, got ${prog.wrongSubmits}`,
    );
  } finally {
    await env.close();
  }
});

test('QAT Resilience 3: Concurrent multi-tenant lab launches and exploits maintain zero cross-tenant leakage under load', async () => {
  const tenantCount = 12;
  const env = await createResilienceEnv(tenantCount);
  try {
    // 1. Concurrently login, launch, enter, exploit, and verify each tenant's unique flag.
    const runs = await Promise.all(
      Array.from({ length: tenantCount }, async (_, idx) => {
        const n = idx + 1;
        const uid = `u_res_${n}`;
        const portalClient = new Client(env.portalBase);
        const login = await portalClient.req('/api/login', {
          method: 'POST',
          headers: { 'X-Forwarded-For': `10.20.0.${n}` },
          body: JSON.stringify({ code: `code_${n}` }),
        });
        assert.equal(login.status, 200);

        const launch = await portalClient.post('/api/labs/ch01-orders-idor/launch', {});
        assert.equal(launch.status, 200);
        const launchUrl = new URL(launch.json().url);

        const labClient = new Client(env.labBase);
        const enter = await labClient.get(`${launchUrl.pathname}${launchUrl.search}`);
        assert.equal(enter.status, 302);

        const shopLogin = await labClient.post('/lab/ch01-orders-idor/api/login', {
          username: 'alice',
          password: 'alice123',
        });
        assert.equal(shopLogin.status, 200);

        const orders = (await labClient.get('/lab/ch01-orders-idor/api/orders')).json() as {
          id: number;
        }[];
        const lo = Math.min(...orders.map((o) => o.id)) - 3;
        const hi = Math.max(...orders.map((o) => o.id)) + 3;
        let foundFlag = '';
        for (let id = lo; id <= hi && !foundFlag; id++) {
          const r = await labClient.get(`/lab/ch01-orders-idor/api/orders/${id}`);
          if (r.status === 200) {
            const note = r.json().note;
            if (typeof note === 'string' && note.startsWith('FLAG{')) {
              foundFlag = note;
            }
          }
        }

        const expectedFlag = flagFor(labSecret(MASTER_SECRET, 'ch01-orders-idor'), uid);
        assert.equal(foundFlag, expectedFlag, `tenant ${uid} must only see its own flag`);

        // Mark solved inside the tenant's own SQLite DB.
        const solveLab = await labClient.post('/lab/ch01-orders-idor/api/submit-flag', {
          flag: foundFlag,
        });
        assert.equal(solveLab.status, 200);
        assert.equal(solveLab.json().solved, true);

        return { uid, flag: foundFlag, labClient };
      }),
    );

    // All 12 extracted flags must be globally distinct.
    const uniqueFlags = new Set(runs.map((r) => r.flag));
    assert.equal(uniqueFlags.size, tenantCount);

    // 2. Concurrently reset the first half of tenants and verify the second half remains solved.
    const firstHalf = runs.slice(0, tenantCount / 2);
    const secondHalf = runs.slice(tenantCount / 2);

    await Promise.all(
      firstHalf.map(async ({ labClient }) => {
        const r = await labClient.post('/lab/ch01-orders-idor/api/reset', {});
        assert.equal(r.status, 200);
        assert.equal(r.json().ok, true);
      }),
    );

    await Promise.all(
      secondHalf.map(async ({ uid, labClient }) => {
        const status = await labClient.get('/lab/ch01-orders-idor/api/status');
        assert.equal(status.status, 200);
        assert.equal(
          status.json().solved,
          true,
          `resetting other tenants must never affect ${uid} state`,
        );
      }),
    );
  } finally {
    await env.close();
  }
});

test('QAT Resilience 4: Graceful malformed JSON (400), oversized payloads (413), CSRF (403) & forged launch tokens (401)', async () => {
  const env = await createResilienceEnv(1);
  try {
    const learner = new Client(env.portalBase);
    assert.equal((await learner.post('/api/login', { code: 'code_1' })).status, 200);
    const cookieHeader = `psess=${learner.jar.get('psess')}`;

    // 1. Malformed JSON -> 400 bad_request (never 500 or stack trace).
    const malformed = await fetch(`${env.portalBase}/api/labs/ch01-orders-idor/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        Cookie: cookieHeader,
      },
      body: '{"flag": broken-json',
    });
    assert.equal(malformed.status, 400);
    const malformedBody = await malformed.json();
    assert.equal(malformedBody.code, 'bad_request');
    assert.equal('stack' in malformedBody, false);

    // 2. Oversized lab note (> 16 KB) -> 413 payload_too_large.
    const oversizedNote = await fetch(`${env.portalBase}/api/labs/ch01-orders-idor/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        Cookie: cookieHeader,
      },
      body: JSON.stringify({ text: 'A'.repeat(20 * 1024) }),
    });
    assert.equal(oversizedNote.status, 413);
    assert.equal((await oversizedNote.json()).code, 'payload_too_large');

    // 3. Oversized generic JSON body (> 32 KB) -> 413 payload_too_large.
    const oversizedBody = await fetch(`${env.portalBase}/api/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
        Cookie: cookieHeader,
      },
      body: JSON.stringify({ bio: 'B'.repeat(40 * 1024) }),
    });
    assert.equal(oversizedBody.status, 413);
    assert.equal((await oversizedBody.json()).code, 'payload_too_large');

    // 4. Missing X-Requested-With header on cookie POST -> 403 csrf.
    const missingCsrf = await fetch(`${env.portalBase}/api/labs/ch01-orders-idor/open`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
      },
      body: '{}',
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal((await missingCsrf.json()).code, 'csrf');

    // 5. Forged launch token with wrong secret or wrong labId -> 401 on live lab-shop.
    const wrongSecretTok = sign(
      'wrong-secret-0123456789abcdef012345',
      { uid: 'u_res_1', lab: 'ch01-orders-idor' },
      300,
    );
    const forged1 = await fetch(
      `${env.labBase}/lab/ch01-orders-idor/enter?token=${encodeURIComponent(wrongSecretTok)}`,
      { redirect: 'manual' },
    );
    assert.equal(forged1.status, 401);

    const wrongLabTok = sign(
      labSecret(MASTER_SECRET, 'ch01-admin-access'),
      { uid: 'u_res_1', lab: 'ch01-admin-access' },
      300,
    );
    const forged2 = await fetch(
      `${env.labBase}/lab/ch01-orders-idor/enter?token=${encodeURIComponent(wrongLabTok)}`,
      { redirect: 'manual' },
    );
    assert.equal(forged2.status, 401);

    // 6. Unknown API route returns structured 404 JSON.
    const notFound = await learner.get('/api/does-not-exist');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json().code, 'not_found');
  } finally {
    await env.close();
  }
});
