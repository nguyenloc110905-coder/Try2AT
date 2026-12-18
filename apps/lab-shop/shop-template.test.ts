import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { labSecret, sign } from '../../core/crypto.ts';
import { loadLab } from '../../core/spec.ts';
import type { StructuredLabLog } from './context.ts';
import { createLabRouter, type ActivityPingPayload } from './lab-router.ts';
import { renderBriefMarkdownHtml, renderPage, renderThemeCss } from './ui.ts';
import { loadTheme } from './themes/theme.ts';
import {
  ROLE_PERMISSIONS,
  detectImageMagicMime,
  hasShopPermission,
  hashPassword,
  verifyPassword,
} from './tenant-repo.ts';

const MASTER = 'batch15-shop-template-test-master-secret-0123456789';

// Minimal valid 1x1 PNG (68 bytes)
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function startApp(app: express.Express) {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}

function makeClient(baseUrl: string) {
  const cookies = new Map<string, string>();
  const rawSetCookies: string[] = [];
  const cookieHeader = () => [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');

  const capture = (res: Response) => {
    const raw =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : [res.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
    for (const c of raw) {
      rawSetCookies.push(c);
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
    capture(res);
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      text,
      json: () => JSON.parse(text),
    };
  };

  return {
    rawSetCookies,
    get: (path: string, headers?: Record<string, string>) => req('GET', path, { headers }),
    postJson: (path: string, body: unknown, headers?: Record<string, string>) =>
      req('POST', path, { body, headers }),
    patchJson: (path: string, body: unknown, headers?: Record<string, string>) =>
      req('PATCH', path, { body, headers }),
    deleteJson: (path: string, headers?: Record<string, string>) =>
      req('DELETE', path, { headers }),
    postForm: (path: string, form: Record<string, string>, headers?: Record<string, string>) =>
      req('POST', path, { form, headers }),
  };
}

describe('SHP Commercial Shop Template Hardening & E2E Flows', () => {
  it('SHP-013 / SHP-016 / SHP-017 / SHP-039: password hashing, 4-role permission matrix, and image magic-byte validation', () => {
    // Scrypt password hashing
    const h = hashPassword('S3curePass!99');
    assert.ok(h.startsWith('scrypt$'));
    assert.equal(verifyPassword('S3curePass!99', h), true);
    assert.equal(verifyPassword('wrongpass', h), false);

    // 4-role RBAC matrix completeness
    assert.deepEqual(Object.keys(ROLE_PERMISSIONS).sort(), ['admin', 'buyer', 'guest', 'merchant']);
    assert.equal(hasShopPermission('guest', 'catalog:read'), true);
    assert.equal(hasShopPermission('guest', 'cart:write'), false);
    assert.equal(hasShopPermission('buyer', 'orders:create'), true);
    assert.equal(hasShopPermission('buyer', 'admin:panel'), false);
    assert.equal(hasShopPermission('merchant', 'products:manage'), true);
    assert.equal(hasShopPermission('merchant', 'users:manage'), false);
    assert.equal(hasShopPermission('admin', 'admin:panel'), true);
    assert.equal(hasShopPermission('admin', 'users:manage'), true);

    // Magic-byte image detection blocks spoofed HTML/SVG renamed to .png
    const pngBuf = Buffer.from(VALID_PNG_BASE64, 'base64');
    assert.equal(detectImageMagicMime(pngBuf), 'image/png');
    assert.equal(detectImageMagicMime(Buffer.from('<svg onload=alert(1)>')), null);
    assert.equal(detectImageMagicMime(Buffer.from('<html><script>alert(1)</script></html>')), null);
  });

  it('SHP-001..056: end-to-end storefront, security headers, HTML escaping, auth/CSRF, cart/checkout/cancel, uploads, admin, GraphQL, error pages, logging & activity ping', async () => {
    const spec = loadLab('ch01-info-errors');
    const secret = labSecret(MASTER, spec.id);
    const logs: StructuredLabLog[] = [];
    const pings: ActivityPingPayload[] = [];

    const { router, tenants } = await createLabRouter({
      spec,
      secret,
      basePath: '',
      dataDir: ':memory:',
      tenantOptions: { memory: true },
      logSink: (entry) => logs.push(entry),
      activityPingThrottleMs: 60_000,
      onActivityPing: (p) => {
        pings.push(p);
      },
    });

    const app = express();
    app.disable('x-powered-by');
    app.use('/', router);
    const srv = await startApp(app);

    try {
      const c = makeClient(srv.baseUrl);

      // SHP-008: Healthz returns 200 ok with no extra info + security headers
      const hz = await c.get('/healthz');
      assert.equal(hz.status, 200);
      assert.equal(hz.text, 'ok');
      assert.equal(hz.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(hz.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.equal(hz.headers.get('x-frame-options'), 'SAMEORIGIN');

      // Launch tenant session and check cookie security flags (SHP-015)
      const tok = sign(secret, { uid: 'shopper_one', lab: spec.id }, 3600);
      const enter = await c.get(`/enter?token=${encodeURIComponent(tok)}`);
      assert.equal(enter.status, 302);
      const lastCookie = c.rawSetCookies[c.rawSetCookies.length - 1] ?? '';
      assert.ok(lastCookie.includes('HttpOnly'), 'Session cookie must include HttpOnly');
      assert.ok(lastCookie.includes('SameSite=Lax'), 'Session cookie must include SameSite=Lax');

      // Seed multiple products for filter/sort/pagination tests
      const db = tenants.open('shopper_one');
      db.prepare(
        `INSERT INTO products(tenant_id, name, category, price, released, description, sku, stock, created_at)
         VALUES
           ('shopper_one', 'Budget Cable', 'accessories', 900, 1, 'Durable USB-C cable', 'SKU-C1', 15, 1000),
           ('shopper_one', 'Studio Headphones', 'audio', 19900, 1, 'Reference studio sound', 'SKU-H1', 5, 2000),
           ('shopper_one', 'Pro Microphone', 'audio', 12900, 1, 'Cardioid podcast mic', 'SKU-M1', 3, 3000)`,
      ).run();
      db.prepare("UPDATE users SET role = 'admin' WHERE username = 'admin'").run();

      // SHP-019 / SHP-020 / SHP-021: Home catalog, category filter, search, sort & pagination
      const home = await c.get('/?category=audio&sort=price_asc&page=1&pageSize=1');
      assert.equal(home.status, 200);
      assert.ok(home.text.includes('Pro Microphone'));
      assert.ok(home.text.includes('Showing page 1 of 2'));

      const prodApi = (
        await c.get('/api/products?category=audio&minPrice=10000&maxPrice=25000&sort=price_desc')
      ).json();
      assert.equal(prodApi.total, 2);
      assert.equal(prodApi.items[0].name, 'Studio Headphones');
      assert.equal(prodApi.items[1].name, 'Pro Microphone');

      // SHP-013 / SHP-014: Register a brand-new customer account (scrypt hashed)
      const reg = await c.postJson('/api/register', {
        username: 'claire',
        password: 'clairePassword1',
        display: 'Claire Lin',
        email: 'claire@shop.test',
      });
      assert.equal(reg.status, 201);
      assert.equal(reg.json().username, 'claire');

      // Verify password stored as scrypt hash in SQLite (not plaintext!)
      const pwRow = db.prepare("SELECT password FROM users WHERE username = 'claire'").get() as {
        password: string;
      };
      assert.ok(pwRow.password.startsWith('scrypt$'));

      // SHP-052: Mass assignment protection on PATCH /api/profile
      const badMassAssign = await c.patchJson('/api/profile', {
        display: 'Hacker',
        role: 'admin',
        balance: 999999,
      });
      assert.equal(badMassAssign.status, 400);
      const goodProfile = await c.patchJson('/api/profile', {
        display: 'Claire L.',
        email: 'claire.lin@shop.test',
      });
      assert.equal(goodProfile.status, 200);
      assert.equal(goodProfile.json().display, 'Claire L.');
      assert.equal(goodProfile.json().role, 'buyer');

      // SHP-018 + CSRF protection on POST /account/profile & POST /account/password
      const accPage = await c.get('/account');
      assert.equal(accPage.status, 200);
      const csrfMatch = /name="_csrf"\s+value="([a-f0-9]+)"/.exec(accPage.text);
      assert.ok(csrfMatch, 'Account form must embed a CSRF token');
      const csrfTok = csrfMatch[1];

      // Missing CSRF token is rejected with 403
      const noCsrf = await c.postForm('/account/profile', {
        display: 'NoToken',
        email: 'claire.lin@shop.test',
      });
      assert.equal(noCsrf.status, 403);

      // Valid CSRF token succeeds
      const okCsrf = await c.postForm('/account/profile', {
        _csrf: csrfTok,
        display: 'Claire Updated',
        email: 'claire.lin@shop.test',
      });
      assert.equal(okCsrf.status, 302);

      // Change password with valid CSRF token
      const pwChg = await c.postForm('/account/password', {
        _csrf: csrfTok,
        currentPassword: 'clairePassword1',
        newPassword: 'clairePassword2',
      });
      assert.equal(pwChg.status, 302);

      // SHP-035 / SHP-036 / SHP-037: Review submission + HTML escaping (XSS blocked by default!)
      const micId = prodApi.items[1].id as number;
      const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
      const postRev = await c.postForm(`/product/${micId}/reviews`, {
        author: '<b>Claire</b>',
        rating: '4',
        body: xssPayload,
      });
      assert.equal(postRev.status, 302);

      const prodHtml = await c.get(`/product/${micId}`);
      assert.equal(prodHtml.status, 200);
      assert.ok(
        !prodHtml.text.includes('<script>alert("xss")</script>'),
        'Raw script tag must be escaped',
      );
      assert.ok(prodHtml.text.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
      assert.ok(prodHtml.text.includes('4/5'));

      // SHP-023 / SHP-024 / SHP-025: Cart operations, stock limit, and persistence across logout/login
      const overStock = await c.postJson('/api/cart/items', { productId: micId, qty: 99 });
      assert.equal(overStock.status, 400);

      const addCart = await c.postJson('/api/cart/items', { productId: micId, qty: 2 });
      assert.equal(addCart.status, 201);
      assert.equal(addCart.json().total, 25800);

      // Logout and sign back in with the NEW password -> cart MUST persist!
      await c.postJson('/api/logout', {});
      const relogin = await c.postJson('/api/login', {
        username: 'claire',
        password: 'clairePassword2',
      });
      assert.equal(relogin.status, 200);
      const persistedCart = (await c.get('/api/cart')).json();
      assert.equal(persistedCart.itemCount, 2);
      assert.equal(persistedCart.total, 25800);

      // Cart SSR page renders cleanly
      const cartHtml = await c.get('/cart');
      assert.equal(cartHtml.status, 200);
      assert.ok(cartHtml.text.includes('Pro Microphone'));

      // SHP-026..034: 3-step checkout wizard, stock deduction, order receipt, and cancel restoring stock
      const step1 = await c.postForm('/checkout/step', {
        currentStep: '1',
        address: '42 Le Loi Blvd, District 1, HCMC',
      });
      assert.equal(step1.status, 302);
      const step2 = await c.postForm('/checkout/step', {
        currentStep: '2',
        paymentMethod: 'cod',
        couponCode: '',
      });
      assert.equal(step2.status, 302);
      const complete = await c.postForm('/checkout/complete', {});
      assert.equal(complete.status, 302);
      const orderLoc = complete.headers.get('location') ?? '';
      assert.ok(
        orderLoc.startsWith('/orders/'),
        `Expected redirect to /orders/:id, got ${orderLoc}`,
      );
      const orderId = Number(orderLoc.split('/').pop());

      // Stock decremented from 3 -> 1
      assert.equal((await c.get(`/api/products/${micId}`)).json().stock, 1);

      // Order detail renders items + status history
      const receipt = await c.get(`/orders/${orderId}`);
      assert.equal(receipt.status, 200);
      assert.ok(receipt.text.includes('Pro Microphone'));
      assert.ok(receipt.text.includes('Status History'));

      // Cancel order restores stock from 1 -> 3!
      const cancelRes = await c.postJson(`/api/orders/${orderId}/cancel`, {});
      assert.equal(cancelRes.status, 200);
      assert.equal(cancelRes.json().status, 'cancelled');
      assert.equal((await c.get(`/api/products/${micId}`)).json().stock, 3);

      // SHP-038..042: Image upload validation (reject fake PNG, accept real PNG, enforce private file ACL)
      const badUpload = await c.postJson('/api/uploads', {
        filename: 'evil.png',
        contentBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
      });
      assert.equal(badUpload.status, 400);

      const goodUpload = await c.postJson('/api/uploads', {
        filename: 'review.png',
        contentBase64: VALID_PNG_BASE64,
        isPrivate: true,
      });
      assert.equal(goodUpload.status, 201);
      const uploadUrl = goodUpload.json().url as string;
      assert.equal((await c.get(uploadUrl)).status, 200);

      // Another customer inside the same tenant CANNOT access Claire's private image (403!)
      const otherLogin = await c.postJson('/api/login', {
        username: 'alice',
        password: 'alice123',
      });
      assert.equal(otherLogin.status, 200);
      assert.equal((await c.get(uploadUrl)).status, 403);

      // SHP-043: Non-admin customer blocked from /admin and /api/admin/* (403)
      assert.equal((await c.get('/admin')).status, 403);
      assert.equal((await c.get('/api/admin/users')).status, 403);

      // SHP-053 / SHP-054 / SHP-055: GraphQL disables introspection and blocks `users` for non-admin
      const introspect = await c.postJson('/api/graphql', {
        query: '{ __schema { types { name } } }',
      });
      assert.equal(introspect.status, 400);
      assert.ok(introspect.text.includes('introspection is disabled'));

      const gqlBuyer = (
        await c.postJson('/api/graphql', { query: '{ products { name } users { username } }' })
      ).json();
      assert.ok(Array.isArray(gqlBuyer.data.products));
      assert.equal(gqlBuyer.data.users, null);
      assert.ok(
        gqlBuyer.errors.some((e: { message: string }) => e.message.includes('admin role required')),
      );

      // Promote alice to admin -> can access /admin, revenue CSV, and GraphQL `users`
      db.prepare("UPDATE users SET role = 'admin' WHERE username = 'alice'").run();
      assert.equal((await c.get('/admin')).status, 200);
      const csv = await c.get('/admin/revenue.csv');
      assert.equal(csv.status, 200);
      assert.ok(csv.text.startsWith('day,order_count,revenue_cents'));
      const gqlAdmin = (
        await c.postJson('/api/graphql', { query: '{ users { username role } }' })
      ).json();
      assert.ok(Array.isArray(gqlAdmin.data.users) && gqlAdmin.data.users.length >= 2);

      // SHP-006: Clean 404 JSON & HTML error pages (no stack traces)
      const api404 = await c.get('/api/does-not-exist');
      assert.equal(api404.status, 404);
      assert.equal(api404.json().error, 'Route not found.');
      const html404 = await c.get('/does-not-exist-page');
      assert.equal(html404.status, 404);
      assert.ok(html404.text.includes('404 — Page Not Found'));
      assert.ok(!html404.text.includes('at Layer.handle'));

      // SHP-056: Structured request logs recorded with tenant/method/path/status
      assert.ok(logs.length >= 10);
      assert.ok(
        logs.some(
          (l) => l.tenant === 'shopper_one' && l.path === '/api/products' && l.status === 200,
        ),
      );

      // Activity ping hook fired once (throttled across many requests!)
      assert.equal(pings.length, 1);
      assert.equal(pings[0].uid, 'shopper_one');
      assert.equal(pings[0].labId, spec.id);

      // Re-entering /enter for the same tenant preserves logged-in actor unless fresh=1 is passed
      const beforeReenter = (await c.get('/api/profile')).json();
      assert.equal(beforeReenter.username, 'alice');
      const reenterPreserve = await c.get(`/enter?token=${encodeURIComponent(tok)}`);
      assert.equal(reenterPreserve.status, 302);
      const afterPreserve = (await c.get('/api/profile')).json();
      assert.equal(afterPreserve.username, 'alice');
      const reenterFresh = await c.get(`/enter?token=${encodeURIComponent(tok)}&fresh=1`);
      assert.equal(reenterFresh.status, 302);
      assert.equal((await c.get('/api/profile')).status, 401);
    } finally {
      tenants.closeAll();
      await srv.close();
    }
  });

  it('renders Lab Guide drawer brief Markdown to XSS-safe HTML preserving snake_case and currency escapes', () => {
    const html = renderBriefMarkdownHtml(
      [
        '# Order IDOR Brief',
        'Inspect **owned** _private_ orders (`ch01_orders`) priced at \\$49.99 with internal_draft.',
        '',
        '- Check `/orders/1001`',
        '- Reject <script>alert(1)</script> and [bad](javascript:alert(1))',
      ].join('\n'),
    );
    assert.ok(html.includes('<h3>Order IDOR Brief</h3>'));
    assert.ok(html.includes('<strong>owned</strong>'));
    assert.ok(html.includes('<em>private</em>'));
    assert.ok(html.includes('<code>ch01_orders</code>'));
    assert.ok(html.includes('$49.99'));
    assert.ok(html.includes('internal_draft'));
    assert.ok(!html.includes('<em>draft</em>'));
    assert.ok(html.includes('<ul><li>Check <code>/orders/1001</code></li>'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!html.includes('href="javascript:'));
  });

  it('prevents 640px split-pane header nav clipping and eliminates ch90-exam-* slug leaks on examOnly targets', () => {
    const theme = loadTheme('volttech');
    const css = renderThemeCss(theme);

    // Responsive 640px split-view header regression check
    assert.match(css, /@media\s*\(max-width:\s*760px\)/);
    assert.match(css, /order:\s*3;\s*flex:\s*1 0 100%;/);
    assert.match(css, /\.store-nav a[\s\S]*?flex-shrink:\s*0;/);
    assert.doesNotMatch(
      css,
      /\.store-header-inner\s*\{[^}]*flex-wrap:\s*nowrap/i,
      'store-header-inner must never force nowrap that crushes/clips nav labels',
    );

    // Zero raw ch90-exam-* slug leakage in examOnly HTML
    const examHtml = renderPage({
      basePath: '',
      labId: 'ch90-exam-registry',
      labTitle: 'Exam Assessment Target Beta',
      topicLabel: 'Assessment Target',
      examOnly: true,
      theme,
      actor: {
        id: 1,
        username: 'candidate',
        display: 'Exam Candidate',
        role: 'buyer',
        balance: 50000,
      },
      activeNav: 'home',
      portalOrigin: 'http://localhost:3001',
      body: '<div class="panel"><h2>Assessment Ready</h2></div>',
    });

    assert.ok(!examHtml.includes('ch90-exam-'), 'examOnly HTML must never leak ch90-exam- prefix');
    assert.ok(
      !examHtml.includes('ch90-exam-registry'),
      'examOnly HTML must never leak spec.id slug',
    );
    assert.ok(!examHtml.includes('data-lab-id='), 'examOnly HTML must omit data-lab-id attribute');
    assert.ok(
      examHtml.includes('href="http://localhost:3001/exam"'),
      'examOnly academy-bar back link must point to /exam',
    );
    assert.ok(
      examHtml.includes('← Back to Exam Room'),
      'examOnly academy-bar back link must use neutral Back to Exam Room copy',
    );
  });
});
