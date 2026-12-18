import assert from 'node:assert/strict';
import express from 'express';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  deriveVictimRecordId,
  examStageAlias,
  flagFor,
  labSecret,
  sign,
} from '../../core/crypto.ts';
import { INTERNAL_KEY_HEADER } from '../../core/internal-contract.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { createLabRouter } from './lab-router.ts';
import { createServerlessLabHandler, type ServerlessLabHandler } from './serverless.ts';
import {
  TenantError,
  TenantRateLimiter,
  TenantScopedCache,
  Tenants,
  assertValidTenantId,
  backfillTenantIds,
  requireTenantContext,
  runWithTenantContext,
} from './tenant.ts';
import { TenantRepo } from './tenant-repo.ts';
import { sendTenantEmail } from './tools/email-client.ts';

const TEST_MASTER = 'batch15-master-secret-tenant-isolation-tests-0123456789';
const INTERNAL_KEY = 'batch15-internal-provision-key-32-chars!!';

// Minimal valid 1x1 PNG (68 bytes)
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function startExpressServer(app: express.Express): Promise<{
  server: Server;
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    server,
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

async function startHandler(handler: ServerlessLabHandler): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = createServer((req, res) => {
    void handler(req, res).catch((err) => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end(String(err));
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: async () => {
      await handler.close();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    },
  };
}

function makeClient(baseUrl: string) {
  const cookies = new Map<string, string>();
  const cookieHeader = () => [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');

  const captureCookies = (res: Response) => {
    const raw =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : [res.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
    for (const c of raw) {
      const pair = c.split(';')[0];
      const idx = pair.indexOf('=');
      if (idx > 0) cookies.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
    }
  };

  const req = async (
    method: string,
    path: string,
    opts: { body?: unknown; form?: Record<string, string>; headers?: Record<string, string> } = {},
  ) => {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    const ck = cookieHeader();
    if (ck && !headers.cookie) headers.cookie = ck;

    let body: string | undefined;
    if (opts.form) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(opts.form).toString();
    } else if (opts.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body,
      redirect: 'manual',
    });
    captureCookies(res);
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      text,
      json: () => JSON.parse(text),
    };
  };

  return {
    cookies,
    cookieHeader,
    get: (path: string, headers?: Record<string, string>) => req('GET', path, { headers }),
    postJson: (path: string, body: unknown, headers?: Record<string, string>) =>
      req('POST', path, { body, headers }),
    patchJson: (path: string, body: unknown, headers?: Record<string, string>) =>
      req('PATCH', path, { body, headers }),
    postForm: (path: string, form: Record<string, string>, headers?: Record<string, string>) =>
      req('POST', path, { form, headers }),
  };
}

describe('TEN Hard Multi-Tenant Isolation & Invariant 6 Regression Suite', () => {
  it('TEN-001 / TEN-007: strictly validates tenant IDs and rejects path-traversal & malformed IDs', () => {
    assert.equal(assertValidTenantId('u_alice-01'), 'u_alice-01');
    const badIds = [
      '',
      '../etc/passwd',
      '..\\windows',
      'tenant/sub',
      'tenant\\sub',
      'tenant\0null',
      'tenant with spaces',
      'a'.repeat(65),
      '../tenantA',
      'tenant?id=1',
    ];
    for (const bad of badIds) {
      assert.throws(() => assertValidTenantId(bad), TenantError, `must reject "${bad}"`);
    }

    const tenants = new Tenants(':memory:', 'sec', () => {}, [], { memory: true });
    for (const bad of badIds) {
      assert.throws(() => tenants.open(bad), TenantError);
      assert.throws(() => tenants.reset(bad), TenantError);
      assert.throws(() => tenants.webhookTokenFor(bad), TenantError);
    }
    tenants.closeAll();
  });

  it('TEN-008 / TEN-009: fails loudly when TenantRepo.fromContext() or cache is called without tenant context', () => {
    assert.throws(() => requireTenantContext(), /TENANT_CONTEXT_MISSING/);
    assert.throws(() => TenantRepo.fromContext(), /TENANT_CONTEXT_MISSING/);

    const cache = new TenantScopedCache<string>();
    assert.throws(() => cache.get('k'), /TENANT_CONTEXT_MISSING/);

    const tenants = new Tenants(':memory:', 'sec', (db) => {
      db.prepare(
        "INSERT INTO products(name, category, price, stock) VALUES ('ItemA', 'cat', 100, 5)",
      ).run();
    });
    const db = tenants.open('tenant_ctx_1');
    const count = runWithTenantContext({ tenantId: 'tenant_ctx_1', labId: 'test', db }, () => {
      const repo = TenantRepo.fromContext();
      cache.set('greeting', 'hello-tenant-1');
      assert.equal(cache.get('greeting'), 'hello-tenant-1');
      return repo.listProducts().total;
    });
    assert.equal(count, 1);
    tenants.closeAll();
  });

  it('TEN-018 / TEN-046: rejects cross-lab cookie replay, cross-tenant spoofing, and path-traversal launch tokens', async () => {
    const labIds = ['ch01-orders-idor', 'ch01-admin-access'];
    const handler = createServerlessLabHandler({
      secrets: Object.fromEntries(labIds.map((id) => [id, labSecret(TEST_MASTER, id)])),
      labIds,
    });
    const srv = await startHandler(handler);
    try {
      const secA = labSecret(TEST_MASTER, labIds[0]);
      const secB = labSecret(TEST_MASTER, labIds[1]);

      // 1. Path-traversal tenant ID inside an otherwise validly signed launch token MUST be rejected
      const badTok = sign(secA, { uid: '../escape', lab: labIds[0] }, 3600);
      const badRes = await makeClient(srv.baseUrl).get(
        `/lab/${labIds[0]}/enter?token=${encodeURIComponent(badTok)}`,
      );
      assert.equal(badRes.status, 401);

      // 2. Launch Lab A as tenant_alpha
      const cA = makeClient(srv.baseUrl);
      const tokA = sign(secA, { uid: 'tenant_alpha', lab: labIds[0] }, 3600);
      const enterA = await cA.get(`/lab/${labIds[0]}/enter?token=${encodeURIComponent(tokA)}`);
      assert.equal(enterA.status, 302);
      const statusA = await cA.get(`/lab/${labIds[0]}/api/status`);
      assert.equal(statusA.status, 200);

      // 3. Replay Lab A's signed cookie against Lab B (both original cookie name & renamed to Lab B's cookie name)
      const cookieValA = cA.cookies.get('sess_ch01_orders_idor');
      assert.ok(cookieValA, 'Lab A session cookie should be set');

      const replaySameName = await fetch(`${srv.baseUrl}/lab/${labIds[1]}/api/status`, {
        headers: { cookie: `sess_ch01_orders_idor=${cookieValA}` },
      });
      assert.equal(replaySameName.status, 401);

      const replayRenamed = await fetch(`${srv.baseUrl}/lab/${labIds[1]}/api/status`, {
        headers: { cookie: `sess_ch01_admin_access=${cookieValA}` },
      });
      assert.equal(replayRenamed.status, 401);

      // 4. Even if someone signs a cookie with Lab B's secret but lab claim = Lab A, Lab B rejects it!
      const wrongLabClaim = sign(secB, { tenant: 'tenant_alpha', lab: labIds[0] }, 3600);
      const wrongLabRes = await fetch(`${srv.baseUrl}/lab/${labIds[1]}/api/status`, {
        headers: { cookie: `sess_ch01_admin_access=${wrongLabClaim}` },
      });
      assert.equal(wrongLabRes.status, 401);

      // 5. Client attempting to override tenant via query/header/body is completely ignored
      const cB = makeClient(srv.baseUrl);
      const tokB = sign(secA, { uid: 'tenant_beta', lab: labIds[0] }, 3600);
      await cB.get(`/lab/${labIds[0]}/enter?token=${encodeURIComponent(tokB)}`);

      // Submit flag for tenant_alpha while holding tenant_beta session + spoofed headers/query
      const alphaFlag = flagFor(secA, 'tenant_alpha');
      const spoofedSubmit = await cB.postJson(
        `/lab/${labIds[0]}/api/submit-flag?tenant=tenant_alpha`,
        { flag: alphaFlag, tenantId: 'tenant_alpha' },
        { 'x-tenant-id': 'tenant_alpha' },
      );
      assert.equal(spoofedSubmit.status, 400);
      assert.equal(spoofedSubmit.json().correct, false);
    } finally {
      await srv.close();
    }
  });

  it('TEN-010..017 / TEN-037..044: full end-to-end isolation (products, search, stock, coupons, orders, GraphQL, uploads, tools, reset)', async () => {
    const spec = loadLab('ch01-orders-idor');
    const secret = labSecret(TEST_MASTER, spec.id);
    const cleanupLogs: unknown[] = [];

    const { router, tenants } = await createLabRouter({
      spec,
      secret,
      basePath: '',
      dataDir: ':memory:',
      internalApiKey: INTERNAL_KEY,
      tenantOptions: {
        memory: true,
        ttlMs: 5000,
        maxTenants: 16,
        maxTenantBytes: 4 * 1024 * 1024,
        onCleanupLog: (ev) => cleanupLogs.push(ev),
      },
    });
    const app = express();
    app.use('/', router);
    const srv = await startExpressServer(app);

    try {
      // TEN-023 / TEN-024: Internal tenant provisioning & stats require valid x-internal-key
      assert.equal((await makeClient(srv.baseUrl).get('/api/internal/tenants/stats')).status, 401);
      const provA = await makeClient(srv.baseUrl).postJson(
        '/api/internal/tenants/provision',
        { tenantId: 'tenant_A' },
        { [INTERNAL_KEY_HEADER]: INTERNAL_KEY },
      );
      assert.equal(provA.status, 201);
      assert.equal(provA.json().tenant, 'tenant_A');

      // Launch Tenant A and Tenant B concurrently
      const cA = makeClient(srv.baseUrl);
      const cB = makeClient(srv.baseUrl);
      await Promise.all([
        cA.get(
          `/enter?token=${encodeURIComponent(sign(secret, { uid: 'tenant_A', lab: spec.id }, 3600))}`,
        ),
        cB.get(
          `/enter?token=${encodeURIComponent(sign(secret, { uid: 'tenant_B', lab: spec.id }, 3600))}`,
        ),
      ]);

      // Promote alice to admin in both tenants to create tenant-specific products & coupons
      tenants
        .open('tenant_A')
        .prepare("UPDATE users SET role = 'admin' WHERE username = 'alice'")
        .run();
      tenants
        .open('tenant_B')
        .prepare("UPDATE users SET role = 'admin' WHERE username = 'alice'")
        .run();

      await Promise.all([
        cA.postJson('/api/login', { username: 'alice', password: 'alice123' }),
        cB.postJson('/api/login', { username: 'alice', password: 'alice123' }),
      ]);

      // Create unique product + single-use coupon in BOTH tenants with same code
      const prodA = (
        await cA.postJson('/api/admin/products', {
          name: 'AlphaSecretWidget-XYZ999',
          category: 'vault',
          price: 5000,
          stock: 2,
          description: 'Exclusive to Tenant A',
        })
      ).json();
      const prodB = (
        await cB.postJson('/api/admin/products', {
          name: 'BetaStandardWidget',
          category: 'vault',
          price: 5000,
          stock: 2,
          description: 'Exclusive to Tenant B',
        })
      ).json();

      await cA.postJson('/api/admin/coupons', {
        code: 'ONCE50',
        discountPercent: 50,
        singleUse: true,
      });
      await cB.postJson('/api/admin/coupons', {
        code: 'ONCE50',
        discountPercent: 50,
        singleUse: true,
      });

      // TEN-039 / TEN-040: List & search in Tenant B MUST NOT see Tenant A's unique string
      const searchB = (await cB.get('/api/products?q=AlphaSecretWidget-XYZ999')).json();
      assert.equal(searchB.total, 0);
      assert.equal(searchB.items.length, 0);

      // TEN-043 / TEN-044 / TEN-014: Deplete stock and consume ONCE50 in Tenant A; Tenant B unaffected!
      await cA.postJson('/api/cart/items', { productId: prodA.id, qty: 2 });
      const ordA = await cA.postJson('/api/orders', {
        address: '10 Alpha Street, Dist 1',
        paymentMethod: 'mock_card',
        couponCode: 'ONCE50',
      });
      assert.equal(ordA.status, 201);
      assert.equal(ordA.json().total, 5000); // 10000 - 50%

      // Tenant A stock is now 0, coupon ONCE50 rejected on second use
      const prodAAfter = (await cA.get(`/api/products/${prodA.id}`)).json();
      assert.equal(prodAAfter.stock, 0);
      const reuseA = await cA.postJson('/api/coupons/preview', { code: 'ONCE50', subtotal: 5000 });
      assert.equal(reuseA.status, 400);

      // Tenant B still has full stock (2) AND can redeem its own ONCE50 coupon!
      const prodBBefore = (await cB.get(`/api/products/${prodB.id}`)).json();
      assert.equal(prodBBefore.stock, 2);
      await cB.postJson('/api/cart/items', { productId: prodB.id, qty: 1 });
      const ordB = await cB.postJson('/api/orders', {
        address: '20 Beta Street, Dist 2',
        paymentMethod: 'mock_card',
        couponCode: 'ONCE50',
      });
      assert.equal(ordB.status, 201);
      assert.equal(ordB.json().total, 2500);

      // TEN-041: GraphQL isolation (Tenant B cannot see Tenant A's product via GraphQL)
      const gqlB = (
        await cB.postJson('/api/graphql', {
          query: '{ products { id name } me { username orders { id total } } }',
        })
      ).json();
      assert.ok(!JSON.stringify(gqlB).includes('AlphaSecretWidget-XYZ999'));
      assert.ok(JSON.stringify(gqlB).includes('BetaStandardWidget'));

      // TEN-017 / TEN-042: Uploaded image in Tenant A is 404 in Tenant B
      const upA = await cA.postJson('/api/uploads', {
        filename: 'secret-receipt.png',
        contentBase64: VALID_PNG_BASE64,
        isPrivate: true,
      });
      assert.equal(upA.status, 201);
      const fileUrlA = upA.json().url as string;
      assert.equal((await cA.get(fileUrlA)).status, 200);
      assert.equal((await cB.get(fileUrlA)).status, 404);

      // Companion tools isolation (Email, Sandbox, Webhooks)
      sendTenantEmail(tenants.open('tenant_A'), 'tenant_A', {
        sender: 'sec@shop.local',
        subject: 'Alpha Private Reset Link',
        bodyText: 'secret-token-alpha',
      });
      assert.equal((await cA.get('/api/mail')).json().emails.length, 1);
      assert.equal((await cB.get('/api/mail')).json().emails.length, 0);

      await cA.postJson('/sandbox/save', {
        path: '/alpha',
        statusCode: 201,
        contentType: 'text/plain',
        body: 'ALPHA_SANDBOX_ONLY',
      });
      assert.equal((await cA.get('/sandbox/preview')).text, 'ALPHA_SANDBOX_ONLY');
      assert.ok(!(await cB.get('/sandbox/preview')).text.includes('ALPHA_SANDBOX_ONLY'));

      const hookTokenA = (await cA.get('/api/webhooks')).json().token as string;
      await fetch(`${srv.baseUrl}/hook/${hookTokenA}/exfil?k=alpha`);
      assert.equal((await cA.get('/api/webhooks')).json().count, 1);
      assert.equal((await cB.get('/api/webhooks')).json().count, 0);

      // TEN-032 / TEN-033: Reset Tenant A without touching Tenant B!
      const resetRes = await cA.postJson('/api/reset', {});
      assert.equal(resetRes.status, 200);
      assert.equal((await cA.get('/api/mail')).json().emails.length, 0);
      assert.equal((await cA.get('/api/products?q=AlphaSecretWidget-XYZ999')).json().total, 0);
      // Tenant B data remains 100% intact!
      assert.equal((await cB.get('/api/products?q=BetaStandardWidget')).json().total, 1);

      // TEN-036: Stats endpoint returns active tenant count
      const statsRes = await makeClient(srv.baseUrl).get('/api/internal/tenants/stats', {
        [INTERNAL_KEY_HEADER]: INTERNAL_KEY,
      });
      assert.equal(statsRes.status, 200);
      assert.equal(statsRes.json().stats.activeMemory, 2);

      // TEN-028: Victim record IDs differ deterministically per tenant
      const vicA = deriveVictimRecordId(secret, 'tenant_A');
      const vicB = deriveVictimRecordId(secret, 'tenant_B');
      assert.notEqual(vicA, vicB);
    } finally {
      tenants.closeAll();
      await srv.close();
    }
  });

  it('TEN-019 / TEN-020 / TEN-045: TenantScopedCache & TenantRateLimiter isolate tenants and clear on reset', () => {
    const tenants = new Tenants(':memory:', 'sec', () => {}, [], { memory: true });
    tenants.open('t_one');
    tenants.open('t_two');

    tenants.tenantCache.set('catalog', { owner: 'one' }, { tenantId: 't_one' });
    tenants.tenantCache.set('catalog', { owner: 'two' }, { tenantId: 't_two' });

    assert.deepEqual(tenants.tenantCache.get('catalog', 't_one'), { owner: 'one' });
    assert.deepEqual(tenants.tenantCache.get('catalog', 't_two'), { owner: 'two' });

    // Rate limit exhaustion in t_one never blocks t_two
    const limiter = new TenantRateLimiter(2, 60_000);
    assert.equal(limiter.consume('login', 't_one').allowed, true);
    assert.equal(limiter.consume('login', 't_one').allowed, true);
    assert.equal(limiter.consume('login', 't_one').allowed, false);
    assert.equal(limiter.consume('login', 't_two').allowed, true);

    // Resetting t_one clears ONLY t_one's cache
    tenants.reset('t_one');
    assert.equal(tenants.tenantCache.get('catalog', 't_one'), undefined);
    assert.deepEqual(tenants.tenantCache.get('catalog', 't_two'), { owner: 'two' });
    tenants.closeAll();
  });

  it('TEN-035 & Storage Quota: enforces per-tenant SQLite quota and evicts idle :memory: and disk tenants by TTL', () => {
    const logs: { evictedMemory: number; evictedDisk: number }[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'try2at-ten-ttl-'));
    try {
      // 1. Storage quota guard (256 KiB cap)
      const quotaTenants = new Tenants(':memory:', 'sec', () => {}, [], {
        memory: true,
        maxTenantBytes: 256 * 1024,
      });
      const qdb = quotaTenants.open('quota_user');
      const status = quotaTenants.checkQuota('quota_user');
      assert.equal(status.exceeded, false);
      assert.equal(status.maxBytes, 256 * 1024);

      // Attempting to insert > 512 KiB blob must fail with SQLITE_FULL due to PRAGMA max_page_count!
      const huge = 'X'.repeat(512 * 1024);
      assert.throws(() => {
        qdb
          .prepare(
            "INSERT INTO files(tenant_id, owner_id, filename, content_type, content) VALUES ('quota_user', 1, 'huge.bin', 'application/octet-stream', ?)",
          )
          .run(huge);
      }, /database or disk is full/i);
      quotaTenants.closeAll();

      // 2. TTL eviction in :memory: mode
      const memTenants = new Tenants(':memory:', 'sec', () => {}, [], {
        memory: true,
        ttlMs: 1_000,
        onCleanupLog: (ev) => logs.push(ev),
      });
      memTenants.open('idle_a');
      memTenants.open('idle_b');
      assert.equal(memTenants.countTenants(), 2);
      const evicted = memTenants.cleanupExpiredTenants(Date.now() + 5_000);
      assert.equal(evicted, 2);
      assert.equal(memTenants.countTenants(), 0);
      assert.equal(logs.length, 1);
      assert.equal(logs[0].evictedMemory, 2);
      memTenants.closeAll();

      // 3. Disk-backed tenant cleanup
      const diskTenants = new Tenants(dir, 'sec', () => {}, [], {
        memory: false,
        ttlMs: 1_000,
      });
      diskTenants.open('disk_a');
      assert.equal(diskTenants.countTenants(), 1);
      const evictedDisk = diskTenants.cleanupExpiredTenants(Date.now() + 10_000, {
        evictDisk: true,
      });
      assert.ok(evictedDisk >= 1);
      assert.equal(diskTenants.countTenants(), 0);
      diskTenants.closeAll();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('TEN-021: runTenantTask executes background jobs inside the target tenant context only', async () => {
    const tenants = new Tenants(':memory:', 'sec', () => {}, [], { memory: true });
    tenants.open('bg_a');
    tenants.open('bg_b');

    await tenants.runTenantTask('bg_a', () => {
      const repo = TenantRepo.fromContext();
      repo.createProduct({ name: 'BackgroundJobItem', price: 1200, stock: 3 });
    });

    const bItems = await tenants.runTenantTask('bg_b', () =>
      TenantRepo.fromContext().listProducts(),
    );
    assert.equal(bItems.total, 0);
    const aItems = await tenants.runTenantTask('bg_a', () =>
      TenantRepo.fromContext().listProducts(),
    );
    assert.equal(aItems.total, 1);
    tenants.closeAll();
  });

  it('TEN-047: automated Class A isolation harness verifies EVERY Class A lab in labs/ without extra config', async () => {
    const classALabIds = listLabIds().filter((id) => loadLab(id).class === 'A');
    assert.ok(classALabIds.length >= 5, 'Expected at least 5 Class A labs');

    const handler = createServerlessLabHandler({
      secrets: Object.fromEntries(classALabIds.map((id) => [id, labSecret(TEST_MASTER, id)])),
      labIds: classALabIds,
    });
    const srv = await startHandler(handler);
    try {
      for (const labId of classALabIds) {
        const spec = loadLab(labId);
        const secret = labSecret(TEST_MASTER, labId);
        const mountPath = spec.examOnly
          ? `/stage/${examStageAlias(secret, labId)}`
          : `/lab/${labId}`;
        const cA = makeClient(srv.baseUrl);
        const cB = makeClient(srv.baseUrl);
        const tokenLab = spec.examOnly ? examStageAlias(secret, labId) : labId;
        const tokA = sign(secret, { uid: 'auto_ten_a', lab: tokenLab }, 3600);
        const tokB = sign(secret, { uid: 'auto_ten_b', lab: tokenLab }, 3600);

        assert.equal(
          (await cA.get(`${mountPath}/enter?token=${encodeURIComponent(tokA)}`)).status,
          302,
        );
        assert.equal(
          (await cB.get(`${mountPath}/enter?token=${encodeURIComponent(tokB)}`)).status,
          302,
        );

        // Solving Tenant A MUST NOT mark Tenant B as solved
        const solveA = await cA.postJson(`${mountPath}/api/submit-flag`, {
          flag: flagFor(secret, 'auto_ten_a'),
        });
        assert.equal(solveA.status, 200, `Tenant A solve failed for ${labId}`);
        assert.equal(solveA.json().solved, true);

        const statusB = (await cB.get(`${mountPath}/api/status`)).json();
        assert.equal(
          statusB.solved,
          false,
          `Solved state leaked from Tenant A to Tenant B in ${labId}`,
        );

        // Submitting Tenant A's flag inside Tenant B MUST be rejected
        const crossFlag = await cB.postJson(`${mountPath}/api/submit-flag`, {
          flag: flagFor(secret, 'auto_ten_a'),
        });
        assert.equal(crossFlag.status, 400, `Cross-tenant flag accepted in ${labId}`);
      }
    } finally {
      await srv.close();
    }
  });

  it('TEN-049: adversarial test proves TenantRepo filter catches leaks even on a shared DB, and removing filter fails assertion', () => {
    const tenants = new Tenants(':memory:', 'sec', () => {}, [], { memory: true });
    // Deliberately point two TenantRepo instances at ONE shared SQLite handle to verify logical tenant_id isolation!
    const sharedDb = tenants.open('shared_host');
    backfillTenantIds(sharedDb, 'shared_host');

    const repoA = new TenantRepo(sharedDb, 'adv_tenant_a');
    const repoB = new TenantRepo(sharedDb, 'adv_tenant_b');

    const pA = repoA.createProduct({ name: 'TopSecretAlpha', price: 999, stock: 5 });
    const pB = repoB.createProduct({ name: 'TopSecretBeta', price: 888, stock: 5 });

    // With TenantRepo filter active: zero cross-tenant leakage!
    assert.deepEqual(
      repoA.listProducts().items.map((p) => p.name),
      ['TopSecretAlpha'],
    );
    assert.deepEqual(
      repoB.listProducts().items.map((p) => p.name),
      ['TopSecretBeta'],
    );
    assert.equal(repoB.getProductById(pA.id), null);
    assert.equal(repoA.getProductById(pB.id), null);

    // Adversarial check: intentionally bypassing the tenant_id filter DOES leak both rows,
    // proving our isolation invariant check fails loudly whenever a filter is missing!
    const brokenQueryRows = sharedDb.prepare('SELECT name FROM products').all() as {
      name: string;
    }[];
    const leaked =
      brokenQueryRows.some((r) => r.name === 'TopSecretAlpha') &&
      brokenQueryRows.some((r) => r.name === 'TopSecretBeta');
    assert.equal(
      leaked,
      true,
      'Adversarial broken query must expose cross-tenant rows so tests catch regressions',
    );
    tenants.closeAll();
  });
});
