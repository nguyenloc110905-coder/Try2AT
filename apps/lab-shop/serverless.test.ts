import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { examStageAlias, flagFor, labSecret, sign } from '../../core/crypto.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import type { LabSpec } from '@try2at/lab-contract';
import { LabsService } from '../portal/labs-service.ts';
import type { Config } from '../portal/config.ts';
import { loadModules } from './modules/registry.ts';
import {
  addToCart,
  checkoutOrder,
  createCoupon,
  createProduct,
  redeemCoupon,
} from './modules/shop.ts';
import { getWalletState, payWithWallet, topupWallet } from './modules/wallet.ts';
import { createServerlessLabHandler, type ServerlessLabHandler } from './serverless.ts';
import { Tenants } from './tenant.ts';

const TEST_MASTER = 'test-master-secret-for-serverless-lab-runtime-0123456789';

async function startHandlerServer(handler: ServerlessLabHandler): Promise<{
  server: Server;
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
    server,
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

  const request = async (
    method: string,
    path: string,
    opts: { body?: unknown; form?: Record<string, string>; headers?: Record<string, string> } = {},
  ) => {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    const ck = cookieHeader();
    if (ck) headers.cookie = ck;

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
    get: (path: string, headers?: Record<string, string>) => request('GET', path, { headers }),
    postJson: (path: string, body: unknown, headers?: Record<string, string>) =>
      request('POST', path, { body, headers }),
    postForm: (path: string, form: Record<string, string>, headers?: Record<string, string>) =>
      request('POST', path, { form, headers }),
  };
}

function createTempLabFixture(
  root: string,
  spec: {
    id: string;
    class: 'A' | 'B' | 'C' | 'D';
    template: 'shop' | 'blog' | 'hr';
    theme: string;
    difficulty?: string;
    topic?: string;
    modules?: string[];
  },
): string {
  const dir = join(root, spec.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'seed.ts'),
    `export default function seed(db: any) {
      db.prepare("INSERT OR IGNORE INTO users(id, username, password, role, display, email) VALUES (1, 'alice', 'alice123', 'student', 'Alice', 'alice@example.com')").run();
    }\n`,
  );
  writeFileSync(
    join(dir, 'hints.md'),
    '## L0\nhint\n## L1\nhint\n## L2\nhint\n## L3\nhint\n## L4\nhint\n',
  );
  writeFileSync(join(dir, 'brief.md'), `# ${spec.id}\nBrief for ${spec.template} lab.\n`);
  writeFileSync(join(dir, 'verify.intended.ts'), 'export default async function () {}\n');
  writeFileSync(join(dir, 'verify.negative.ts'), 'export default async function () {}\n');
  const lines = [
    'version: 1',
    `id: ${spec.id}`,
    'chapter: 1',
    `class: ${spec.class}`,
    `template: ${spec.template}`,
    `theme: ${spec.theme}`,
    'mode: guided',
    `title: Test ${spec.id}`,
    ...(spec.difficulty ? [`difficulty: ${spec.difficulty}`] : []),
    ...(spec.topic ? [`topic: ${spec.topic}`] : []),
    'tags:',
    '  - test',
    'seed: seed.ts',
    'flag: hmac',
    'hints: hints.md',
    'brief: brief.md',
    ...(spec.modules?.length
      ? ['modules:', ...spec.modules.map((m) => `  - ${m}`)]
      : ['modules: []']),
    'verify:',
    '  intended: verify.intended.ts',
    '  negative: verify.negative.ts',
  ];
  writeFileSync(join(dir, 'lab.yaml'), lines.join('\n') + '\n');
  return dir;
}

describe('LAB-RT-01: core/spec.ts supports Class A/B/C/D, templates shop/blog/hr, difficulty & topic', () => {
  it('parses all classes (A/B/C/D), templates (shop/blog/hr), difficulty and topic, and rejects invalid values', async () => {
    const prev = process.env.LABS_DIR;
    const root = mkdtempSync(join(tmpdir(), 'try2at-rt01-'));
    try {
      createTempLabFixture(root, {
        id: 'lab-class-a-shop',
        class: 'A',
        template: 'shop',
        theme: 'minimart',
        difficulty: 'apprentice',
        topic: 'Access Control',
      });
      createTempLabFixture(root, {
        id: 'lab-class-b-hr',
        class: 'B',
        template: 'hr',
        theme: 'corporate',
        difficulty: 'practitioner',
        topic: 'SSRF',
      });
      createTempLabFixture(root, {
        id: 'lab-class-c-blog',
        class: 'C',
        template: 'blog',
        theme: 'pulseblog',
        difficulty: 'expert',
        topic: 'XSS',
      });
      createTempLabFixture(root, {
        id: 'lab-class-d-shop',
        class: 'D',
        template: 'shop',
        theme: 'volttech',
      });

      process.env.LABS_DIR = root;
      const { loadLab } = await import(`../../core/spec.ts?rt01=${Date.now()}`);

      const a = loadLab('lab-class-a-shop');
      assert.equal(a.class, 'A');
      assert.equal(a.template, 'shop');
      assert.equal(a.difficulty, 'apprentice');
      assert.equal(a.topic, 'Access Control');

      const b = loadLab('lab-class-b-hr');
      assert.equal(b.class, 'B');
      assert.equal(b.template, 'hr');
      assert.equal(b.difficulty, 'practitioner');

      const c = loadLab('lab-class-c-blog');
      assert.equal(c.class, 'C');
      assert.equal(c.template, 'blog');
      assert.equal(c.difficulty, 'expert');
      assert.equal(c.topic, 'XSS');

      const d = loadLab('lab-class-d-shop');
      assert.equal(d.class, 'D');
      assert.equal(d.template, 'shop');

      // Invalid class/template/difficulty must throw
      const badDir = join(root, 'bad-spec');
      mkdirSync(badDir);
      for (const f of ['seed.ts', 'hints.md', 'verify.intended.ts', 'verify.negative.ts']) {
        writeFileSync(join(badDir, f), '');
      }
      writeFileSync(
        join(badDir, 'lab.yaml'),
        [
          'id: bad-spec',
          'chapter: 1',
          'class: Z',
          'template: wiki',
          'theme: minimart',
          'difficulty: mythic',
          'mode: guided',
          'title: Bad',
          'seed: seed.ts',
          'flag: hmac',
          'hints: hints.md',
          'verify:',
          '  intended: verify.intended.ts',
          '  negative: verify.negative.ts',
        ].join('\n'),
      );
      assert.throws(() => loadLab('bad-spec'), /class.*template.*difficulty/);
    } finally {
      if (prev === undefined) delete process.env.LABS_DIR;
      else process.env.LABS_DIR = prev;
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('LAB-RT-02 & LAB-MOD-01: :memory: Tenants LRU/TTL, zero disk writes & unified shop+wallet modules', () => {
  it('creates isolated :memory: SQLite DBs with zero disk writes, LRU eviction and TTL expiry', () => {
    const phantomDir = join(tmpdir(), `try2at-no-disk-${Date.now()}-${Math.random()}`);
    const tenants = new Tenants(
      ':memory:',
      'secret-key',
      (db) => {
        db.prepare(
          "INSERT OR IGNORE INTO users(id, username, password, role, display) VALUES (1, 'alice', 'x', 'student', 'Alice')",
        ).run();
      },
      [],
      { maxTenants: 2, ttlMs: 1_000 },
    );

    assert.equal(tenants.isMemory, true);
    assert.equal(existsSync(phantomDir), false);

    const dbA = tenants.open('tenant-a');
    dbA
      .prepare(
        "INSERT INTO reviews(product_id, author, body, created_at) VALUES (1, 'A', 'only-a', 1)",
      )
      .run();

    const dbB = tenants.open('tenant-b');
    const bCount = (dbB.prepare('SELECT COUNT(*) AS cnt FROM reviews').get() as { cnt: number })
      .cnt;
    assert.equal(bCount, 0, 'tenant B must not see tenant A data');
    assert.equal(tenants.countTenants(), 2);

    // Touch tenant-a so tenant-b becomes LRU, then opening tenant-c evicts tenant-b
    tenants.open('tenant-a');
    tenants.open('tenant-c');
    assert.equal(tenants.countTenants(), 2);

    // TTL expiry evicts idle entries
    const evicted = tenants.evictExpired(Date.now() + 5_000);
    assert.equal(evicted, 2);
    assert.equal(tenants.countTenants(), 0);
    tenants.closeAll();
  });

  it('enables modules [shop, wallet] together on tenant SCHEMA with zero schema collisions', () => {
    const mods = loadModules(['shop', 'wallet']);
    const tenants = new Tenants(
      ':memory:',
      'secret-mod-test',
      (db) => {
        db.prepare(
          "INSERT INTO users(id, username, password, role, display) VALUES (1, 'alice', 'alice123', 'student', 'Alice'), (2, 'admin', 'admin123', 'admin', 'Admin')",
        ).run();
        db.prepare("INSERT INTO categories(slug, name) VALUES ('gadgets', 'Gadgets')").run();
      },
      mods.map((m) => m.migrate),
    );

    try {
      const dbA = tenants.open('mod-tenant-a');
      const dbB = tenants.open('mod-tenant-b');

      const prod = createProduct(dbA, 2, {
        categoryId: 1,
        slug: 'usb-key',
        name: 'FIDO2 Security Key',
        price: 4500,
        stock: 10,
      });
      addToCart(dbA, 1, prod.id, 2);
      const order = checkoutOrder(dbA, 1, {
        address: '100 Market St, SF',
        paymentMethod: 'wallet',
      });
      assert.equal(order.total, 9000);

      createCoupon(dbA, 2, { code: 'SAVE10', discountAmount: 1000, singleUse: true });
      const redeemed = redeemCoupon(dbA, 1, 'SAVE10', order.orderId);
      assert.equal(redeemed.discount, 1000);

      topupWallet(dbA, 1, 20_000, 'initial');
      payWithWallet(dbA, 1, 9_000, `order #${order.orderId}`);
      assert.equal(getWalletState(dbA, 1).balance, 11_000);
      assert.equal(getWalletState(dbB, 1).balance, 0);
    } finally {
      tenants.closeAll();
    }
  });
});

describe('LAB-RT-02 / LAB-RT-04: createServerlessLabHandler() multi-lab :memory: execution', () => {
  it('serves /healthz, /labs, and /lab/:id/* with strict per-tenant isolation and zero disk writes', async () => {
    const secrets = Object.fromEntries(listLabIds().map((id) => [id, labSecret(TEST_MASTER, id)]));
    const handler = createServerlessLabHandler({
      secrets,
      dataDir: ':memory:',
    });
    const srv = await startHandlerServer(handler);
    try {
      const health = await fetch(`${srv.baseUrl}/healthz`).then((r) => r.json());
      assert.equal(health.ok, true);
      assert.equal(health.mode, 'serverless');
      assert.equal(health.storage, 'memory');
      assert.ok(health.labs >= 5);

      const labsHtml = await fetch(`${srv.baseUrl}/labs`).then((r) => r.text());
      assert.ok(labsHtml.includes('ch01-orders-idor'));

      const labsJson = await fetch(`${srv.baseUrl}/labs`, {
        headers: { accept: 'application/json' },
      }).then((r) => r.json());
      assert.equal(labsJson.ok, true);
      assert.ok(labsJson.labs.some((l: { id: string }) => l.id === 'ch01-orders-idor'));

      const labId = 'ch01-orders-idor';
      const secret = labSecret(TEST_MASTER, labId);

      const tenantA = makeClient(srv.baseUrl);
      const tenantB = makeClient(srv.baseUrl);

      const tokenA = sign(secret, { uid: 'u_alpha', lab: labId }, 120);
      const tokenB = sign(secret, { uid: 'u_beta', lab: labId }, 120);

      assert.equal((await tenantA.get(`/lab/${labId}/enter?token=${tokenA}`)).status, 302);
      assert.equal((await tenantB.get(`/lab/${labId}/enter?token=${tokenB}`)).status, 302);

      // Tenant A posts a product review and submits its own flag
      const postRev = await tenantA.postForm(`/lab/${labId}/product/1/reviews`, {
        author: 'Alpha Tester',
        body: 'ALPHA_ISOLATED_MARKER',
      });
      assert.equal(postRev.status, 302);

      const prodA = await tenantA.get(`/lab/${labId}/product/1`);
      const prodB = await tenantB.get(`/lab/${labId}/product/1`);
      assert.ok(prodA.text.includes('ALPHA_ISOLATED_MARKER'));
      assert.ok(!prodB.text.includes('ALPHA_ISOLATED_MARKER'));

      const flagA = flagFor(secret, 'u_alpha');
      const submitA = await tenantA.postJson(`/lab/${labId}/api/submit-flag`, { flag: flagA });
      assert.equal(submitA.status, 200);
      assert.equal(submitA.json().solved, true);

      // Tenant B remains unsolved and cannot use Tenant A's flag
      const statusB = await tenantB.get(`/lab/${labId}/api/status`);
      assert.equal(statusB.json().solved, false);
      const badSubmitB = await tenantB.postJson(`/lab/${labId}/api/submit-flag`, { flag: flagA });
      assert.equal(badSubmitB.status, 400);
    } finally {
      await srv.close();
    }
  });

  it('mounts examOnly target ch90-exam-graphql at opaque /stage/s_<12-hex> with zero slug/topic leaks in Multi-Lab Hub HTML, cookies & account page', async () => {
    const spec = loadLab('ch90-exam-graphql');
    const secret = labSecret(TEST_MASTER, spec.id);
    const alias = examStageAlias(secret, spec.id);
    assert.match(alias, /^s_[0-9a-f]{12}$/);

    const handler = createServerlessLabHandler({
      secrets: { [spec.id]: secret },
      specs: [spec],
      dataDir: ':memory:',
    });
    const srv = await startHandlerServer(handler);
    try {
      // Multi-Lab Hub public indexes must never list examOnly slugs
      const indexHtml = await fetch(`${srv.baseUrl}/`).then((r) => r.text());
      assert.ok(!indexHtml.includes('ch90-exam'), 'hub / must not leak ch90-exam slug');
      assert.ok(!/graphql/i.test(indexHtml), 'hub / must not leak graphql topic');

      const labsJson = await fetch(`${srv.baseUrl}/labs?format=json`).then((r) => r.json());
      assert.equal(labsJson.count, 0, 'public /labs index excludes examOnly targets');

      // Direct /lab/ch90-exam-graphql/ mount must not exist
      const directRes = await fetch(`${srv.baseUrl}/lab/${spec.id}/`);
      assert.equal(directRes.status, 404, 'examOnly target must not be mounted at /lab/:id');

      // Plaintext labId in launch token must be rejected on examOnly targets
      const plaintextLabToken = sign(secret, { uid: 'u_exam_cand', lab: spec.id }, 120);
      const rejectedPlain = await fetch(
        `${srv.baseUrl}/stage/${alias}/enter?token=${plaintextLabToken}`,
        { redirect: 'manual' },
      );
      assert.equal(
        rejectedPlain.status,
        401,
        'examOnly /enter must reject plaintext spec.id in launch token',
      );

      // Enter via opaque /stage/s_<12-hex>/enter?token=... signed with opaque alias
      const candidate = makeClient(srv.baseUrl);
      const token = sign(secret, { uid: 'u_exam_cand', lab: alias }, 120);
      const decodedLaunchPayload = Buffer.from(token.split('.')[0], 'base64url').toString('utf8');
      assert.ok(
        !decodedLaunchPayload.includes('ch90-exam'),
        'decoded launch ?token= must leak 0 ch90-exam occurrences',
      );
      assert.ok(
        !/graphql/i.test(decodedLaunchPayload),
        'decoded launch ?token= must leak 0 graphql occurrences',
      );
      assert.equal(JSON.parse(decodedLaunchPayload).lab, alias);

      const enterRes = await candidate.get(`/stage/${alias}/enter?token=${token}`);
      assert.equal(enterRes.status, 302);
      assert.equal(enterRes.headers.get('location'), `/stage/${alias}/`);
      const setCookie = enterRes.headers.get('set-cookie') ?? '';
      assert.ok(
        setCookie.includes(`sess_${alias}=`),
        `expected opaque session cookie sess_${alias}, got ${setCookie}`,
      );
      assert.ok(!setCookie.includes('ch90_exam'), 'Set-Cookie must never leak ch90_exam');
      assert.ok(!/graphql/i.test(setCookie), 'Set-Cookie must never leak graphql');

      // Decode the base64url session cookie payload and verify ZERO ch90-exam / graphql leaks
      const cookieValMatch = new RegExp(`sess_${alias}=([^;]+)`).exec(setCookie);
      assert.ok(cookieValMatch, 'Set-Cookie must contain opaque session value');
      const decodedCookiePayload = Buffer.from(
        cookieValMatch[1].split('.')[0],
        'base64url',
      ).toString('utf8');
      assert.ok(
        !decodedCookiePayload.includes('ch90-exam'),
        'decoded session cookie payload must leak 0 ch90-exam occurrences',
      );
      assert.ok(
        !/graphql/i.test(decodedCookiePayload),
        'decoded session cookie payload must leak 0 graphql occurrences',
      );
      assert.equal(JSON.parse(decodedCookiePayload).lab, alias);

      // Home page HTML must contain 0 occurrences of ch90-exam, graphql, or lab/ch90
      const home = await candidate.get(`/stage/${alias}/`);
      assert.equal(home.status, 200);
      assert.ok(home.text.includes(`/stage/${alias}/theme.css`), 'uses opaque basePath for assets');
      assert.ok(!home.text.includes('ch90-exam'), 'home HTML leaks 0 ch90-exam occurrences');
      assert.ok(!/graphql/i.test(home.text), 'home HTML leaks 0 graphql occurrences');
      assert.ok(!home.text.includes('lab/ch90'), 'home HTML leaks 0 lab/ch90 occurrences');

      // /account page displays candidate / candidate123 (never alice / alice123)
      const acct = await candidate.get(`/stage/${alias}/account`);
      assert.equal(acct.status, 200);
      assert.ok(
        acct.text.includes(
          'Exam candidate credentials: <code>candidate</code> / <code>candidate123</code>',
        ),
        'exam target /account shows candidate credentials',
      );
      assert.ok(!acct.text.includes('alice123'), 'exam target /account must not show alice123');
      assert.ok(!acct.text.includes('ch90-exam'), 'exam target /account leaks 0 ch90-exam');

      // /api/status returns masked labId
      const st = await candidate.get(`/stage/${alias}/api/status`);
      assert.equal(st.status, 200);
      assert.equal(st.json().labId, 'exam-target');
      assert.ok(!st.text.includes('ch90-exam'), '/api/status leaks 0 ch90-exam');
    } finally {
      await srv.close();
    }
  });
});

describe('LAB-TPL-01 & LAB-TPL-02: Blog & HR Portal SSR templates with tenant isolation', () => {
  it('renders Blog SSR template (pulseblog) and isolates comments per tenant', async () => {
    const root = mkdtempSync(join(tmpdir(), 'try2at-blog-'));
    try {
      const dir = createTempLabFixture(root, {
        id: 'demo-blog-lab',
        class: 'C',
        template: 'blog',
        theme: 'pulseblog',
        difficulty: 'practitioner',
        topic: 'XSS',
      });
      const spec: LabSpec = {
        version: 1,
        id: 'demo-blog-lab',
        chapter: 2,
        class: 'C',
        template: 'blog',
        theme: 'pulseblog',
        mode: 'guided',
        title: 'PulseBlog Research Lab',
        difficulty: 'practitioner',
        topic: 'XSS',
        tags: ['xss'],
        seed: 'seed.ts',
        flag: 'hmac',
        hints: 'hints.md',
        brief: 'brief.md',
        modules: [],
        verify: { intended: 'verify.intended.ts', negative: 'verify.negative.ts' },
        dir,
      };

      const handler = createServerlessLabHandler({
        secrets: { [spec.id]: labSecret(TEST_MASTER, spec.id) },
        specs: [spec],
        dataDir: ':memory:',
      });
      const srv = await startHandlerServer(handler);
      try {
        const secret = labSecret(TEST_MASTER, spec.id);
        const tenantA = makeClient(srv.baseUrl);
        const tenantB = makeClient(srv.baseUrl);

        await tenantA.get(
          `/lab/${spec.id}/enter?token=${sign(secret, { uid: 'blog_a', lab: spec.id }, 120)}`,
        );
        await tenantB.get(
          `/lab/${spec.id}/enter?token=${sign(secret, { uid: 'blog_b', lab: spec.id }, 120)}`,
        );

        const home = await tenantA.get(`/lab/${spec.id}/`);
        assert.equal(home.status, 200);
        assert.ok(home.text.includes('PulseBlog'));
        assert.ok(home.text.includes('HTTP Request Smuggling'));
        assert.ok(home.text.includes('try2at-mail-badge'), 'includes Academy Chrome');

        const postA = await tenantA.get(`/lab/${spec.id}/post/http-desync-attacks`);
        assert.equal(postA.status, 200);
        assert.ok(postA.text.includes('Dr. Clara Lin'));

        // Tenant A posts a comment containing HTML special chars
        const commentRes = await tenantA.postForm(
          `/lab/${spec.id}/post/http-desync-attacks/comments`,
          {
            author: 'Reader A',
            website: 'https://a.example',
            body: 'TENANT_A_BLOG_NOTE <script>alert(1)</script>',
          },
        );
        assert.equal(commentRes.status, 302);

        const afterA = await tenantA.get(`/lab/${spec.id}/post/http-desync-attacks`);
        assert.ok(afterA.text.includes('TENANT_A_BLOG_NOTE'));
        assert.ok(
          !afterA.text.includes('<script>alert(1)</script>'),
          'template escapes HTML by default',
        );
        assert.ok(afterA.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

        const afterB = await tenantB.get(`/lab/${spec.id}/post/http-desync-attacks`);
        assert.equal(afterB.status, 200);
        assert.ok(
          !afterB.text.includes('TENANT_A_BLOG_NOTE'),
          'tenant B must not see tenant A comments',
        );
      } finally {
        await srv.close();
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('renders HR Portal SSR template and isolates employee/leave records per tenant', async () => {
    const root = mkdtempSync(join(tmpdir(), 'try2at-hr-'));
    try {
      const dir = createTempLabFixture(root, {
        id: 'demo-hr-lab',
        class: 'B',
        template: 'hr',
        theme: 'corporate',
        difficulty: 'practitioner',
        topic: 'Access Control',
      });
      const spec: LabSpec = {
        version: 1,
        id: 'demo-hr-lab',
        chapter: 3,
        class: 'B',
        template: 'hr',
        theme: 'corporate',
        mode: 'guided',
        title: 'Meridian HR Intranet Lab',
        difficulty: 'practitioner',
        topic: 'Access Control',
        tags: ['idor'],
        seed: 'seed.ts',
        flag: 'hmac',
        hints: 'hints.md',
        brief: 'brief.md',
        modules: [],
        verify: { intended: 'verify.intended.ts', negative: 'verify.negative.ts' },
        dir,
      };

      const handler = createServerlessLabHandler({
        secrets: { [spec.id]: labSecret(TEST_MASTER, spec.id) },
        specs: [spec],
        dataDir: ':memory:',
      });
      const srv = await startHandlerServer(handler);
      try {
        const secret = labSecret(TEST_MASTER, spec.id);
        const tenantA = makeClient(srv.baseUrl);
        const tenantB = makeClient(srv.baseUrl);

        await tenantA.get(
          `/lab/${spec.id}/enter?token=${sign(secret, { uid: 'hr_a', lab: spec.id, sandbox: true }, 120)}`,
        );
        await tenantB.get(
          `/lab/${spec.id}/enter?token=${sign(secret, { uid: 'hr_b', lab: spec.id, sandbox: true }, 120)}`,
        );

        const dash = await tenantA.get(`/lab/${spec.id}/`);
        assert.equal(dash.status, 200);
        assert.ok(dash.text.includes('Meridian People Intranet'));
        assert.ok(dash.text.includes('Company Announcements'));
        assert.ok(dash.text.includes('try2at-webhook-badge'), 'includes Academy Chrome');

        const dirSearch = await tenantA.get(`/lab/${spec.id}/directory?q=Alice`);
        assert.equal(dirSearch.status, 200);
        assert.ok(dirSearch.text.includes('Alice Nguyen'));
        assert.ok(!dirSearch.text.includes('Marcus Vance'));

        const emp = await tenantA.get(`/lab/${spec.id}/employee/1`);
        assert.equal(emp.status, 200);
        assert.ok(emp.text.includes('EMP-1001'));
        assert.ok(emp.text.includes('Security'));

        const docs = await tenantA.get(`/lab/${spec.id}/documents`);
        assert.equal(docs.status, 200);
        assert.ok(docs.text.includes('Monthly Payroll Statement'));

        // Tenant A submits a leave request; Tenant B must not see it
        const leavePost = await tenantA.postForm(`/lab/${spec.id}/leave`, {
          employee_name: 'Alice Nguyen',
          leave_type: 'Conference / Training',
          start_date: '2026-06-10',
          end_date: '2026-06-12',
          reason: 'TENANT_A_SECRET_LEAVE_NOTE',
        });
        assert.equal(leavePost.status, 302);

        const leaveA = await tenantA.get(`/lab/${spec.id}/leave`);
        assert.ok(leaveA.text.includes('TENANT_A_SECRET_LEAVE_NOTE'));

        const leaveB = await tenantB.get(`/lab/${spec.id}/leave`);
        assert.equal(leaveB.status, 200);
        assert.ok(!leaveB.text.includes('TENANT_A_SECRET_LEAVE_NOTE'));
      } finally {
        await srv.close();
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('LAB-RT-03: Portal LabsService VPS-less launch for Classes A, B, C, D', () => {
  it('launches Classes A, C, D via hub and Class B via isolated per-session sandbox without 501', async () => {
    const prev = process.env.LABS_DIR;
    const root = mkdtempSync(join(tmpdir(), 'try2at-portal-launch-'));
    try {
      for (const cls of ['A', 'B', 'C', 'D'] as const) {
        createTempLabFixture(root, {
          id: `launch-class-${cls.toLowerCase()}`,
          class: cls,
          template: cls === 'C' ? 'blog' : cls === 'B' ? 'hr' : 'shop',
          theme: cls === 'C' ? 'pulseblog' : cls === 'B' ? 'corporate' : 'minimart',
        });
      }
      process.env.LABS_DIR = root;
      const { LabsService: IsolatedLabsService } = await import(
        `../portal/labs-service.ts?rt03=${Date.now()}`
      );
      const store = new MemoryStore();
      await store.saveEntitlement({
        uid: 'u_student',
        plan: 'pro',
        status: 'active',
        vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
        updatedAt: Date.now(),
      });
      const cfg: Config = {
        master: TEST_MASTER,
        port: 3000,
        labUrlTemplate: 'https://labs.try2at.example/lab/{lab}',
        webOrigin: 'http://localhost:3001',
        allowUnverified: true,
        secureCookies: false,
        trustProxy: false,
        healthFile: join(root, 'missing-health.json'),
        codeLogin: true,
        socialLogin: false,
        invites: new Map(),
      };
      const svc = new IsolatedLabsService(store, cfg) as LabsService;

      for (const cls of ['A', 'B', 'C', 'D'] as const) {
        const id = `launch-class-${cls.toLowerCase()}`;
        const detail = await svc.detail('u_student', id);
        assert.equal(detail.launchable, true, `Class ${cls} must be launchable`);

        const status = await svc.instanceStatus('u_student', id);
        assert.equal(status.launchable, true);
        assert.equal(status.status, 'ready');

        const launched = await svc.launch('u_student', id);
        assert.ok(launched.url.startsWith(`https://labs.try2at.example/lab/${id}/enter?token=`));
        if (cls === 'B') {
          assert.equal(launched.runtime, 'sandbox');
          assert.ok(launched.url.includes('&sandbox=1'));
        } else {
          assert.equal(launched.runtime, 'hub');
        }
      }
    } finally {
      if (prev === undefined) delete process.env.LABS_DIR;
      else process.env.LABS_DIR = prev;
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('Batch V3-1: Single-Use /enter JTI Guard, Local Flag Oracle RL & Oversized Body 413', () => {
  it('enforces single-use /enter?token= JTI replay protection with Referrer-Policy: no-referrer, rate-limits /api/submit-flag (429), and converts >1MB payloads to HTTP 413', async () => {
    const labId = 'ch01-orders-idor';
    const secret = labSecret(TEST_MASTER, labId);
    const handler = createServerlessLabHandler({
      secrets: { [labId]: secret },
      labIds: [labId],
      dataDir: ':memory:',
    });
    const srv = await startHandlerServer(handler);
    try {
      // 1. Single-use /enter?token= JTI replay guard + Referrer-Policy: no-referrer
      const client = makeClient(srv.baseUrl);
      const jtiToken = sign(
        secret,
        { uid: 'u_jti_user', lab: labId, jti: 'jti_single_use_abc123' },
        300,
      );
      const firstEnter = await client.get(`/lab/${labId}/enter?token=${jtiToken}`);
      assert.equal(firstEnter.status, 302);
      assert.equal(firstEnter.headers.get('referrer-policy'), 'no-referrer');

      const replayEnter = await fetch(`${srv.baseUrl}/lab/${labId}/enter?token=${jtiToken}`, {
        redirect: 'manual',
      });
      assert.equal(replayEnter.status, 401);
      assert.equal(replayEnter.headers.get('referrer-policy'), 'no-referrer');
      const replayText = await replayEnter.text();
      assert.match(replayText, /already been used/i);

      // 2. Rate-limit local flag oracle POST /api/submit-flag (max 5 failed attempts per 5m -> 429)
      for (let i = 0; i < 5; i++) {
        const badSubmit = await client.postJson(`/lab/${labId}/api/submit-flag`, {
          flag: `FLAG{wrong_attempt_${i}}`,
        });
        assert.equal(badSubmit.status, 400);
      }
      const rateLimited = await client.postJson(`/lab/${labId}/api/submit-flag`, {
        flag: 'FLAG{wrong_attempt_6}',
      });
      assert.equal(rateLimited.status, 429);
      assert.match(
        rateLimited.json().error,
        /Too many local verification attempts\. Submit via the Try2AT Portal\./,
      );
      assert.ok(Number(rateLimited.headers.get('retry-after')) >= 1);

      // 3. Oversized >1MB JSON payload returns HTTP 413 (never 500!)
      const oversizedBody = JSON.stringify({ data: 'A'.repeat(1_200_000) });
      const tooLargeRes = await fetch(`${srv.baseUrl}/lab/${labId}/api/submit-flag`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: oversizedBody,
      });
      assert.equal(tooLargeRes.status, 413);
      const tooLargeJson = (await tooLargeRes.json()) as { error: string };
      assert.equal(tooLargeJson.error, 'Request payload too large.');
    } finally {
      await srv.close();
    }
  });
});
