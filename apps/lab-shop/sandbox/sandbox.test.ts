import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { flagFor, labSecret } from '../../../core/crypto.ts';
import {
  ARTWORK_THEMES,
  renderBlogCover,
  renderDepartmentBanner,
  renderEmployeeAvatar,
  renderHeroIllustration,
  renderProductArt,
} from '../artwork.ts';
import { Tenants } from '../tenant.ts';
import { countWebhookEvents, listWebhookEvents } from '../tools/webhook-inspector.ts';
import { TenantFileStore, TenantFileStoreRegistry, detectImageMagic } from './vfs.ts';
import { MockServiceRouter, MockServiceRouterRegistry } from './virtual-net.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TEST_MASTER = 'sandbox-unit-test-master-secret-000000';
const LAB_A = 'ch01-orders-idor';
const LAB_B = 'ch05-api-docs';
const SECRET_A = labSecret(TEST_MASTER, LAB_A);
const SECRET_B = labSecret(TEST_MASTER, LAB_B);

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const VALID_GIF = Buffer.from('GIF89a\x01\x00\x01\x00', 'binary');

describe('Pack 5: artwork.ts procedural 7-theme SVG renderer', () => {
  it('renders valid escaped <svg> artwork for all 7 themes with zero FLAG{ literals', () => {
    assert.equal(ARTWORK_THEMES.length, 7);

    const adversarialName = '<script>alert("xss")</script> & Roast';
    const adversarialCategory = '"><img src=x onerror=1>';

    for (let i = 0; i < ARTWORK_THEMES.length; i++) {
      const theme = ARTWORK_THEMES[i];
      const productSvg = renderProductArt(theme, adversarialName, adversarialCategory, i);
      assert.ok(productSvg.startsWith('<svg '), `${theme} product art must start with <svg`);
      assert.ok(productSvg.endsWith('</svg>'), `${theme} product art must end with </svg>`);
      assert.ok(
        !productSvg.includes('<script>'),
        `${theme} product art must escape script tags in product names`,
      );
      assert.ok(
        !productSvg.includes('<img '),
        `${theme} product art must escape raw HTML in categories`,
      );
      assert.ok(
        productSvg.includes('&lt;script&gt;'),
        `${theme} product art must contain escaped text`,
      );
      assert.ok(!productSvg.includes('FLAG{'), `${theme} product art must never include FLAG{`);

      const heroSvg = renderHeroIllustration(theme);
      assert.ok(heroSvg.startsWith('<svg '), `${theme} hero illustration must start with <svg`);
      assert.ok(heroSvg.endsWith('</svg>'), `${theme} hero illustration must end with </svg>`);
      assert.ok(!heroSvg.includes('FLAG{'), `${theme} hero illustration must never include FLAG{`);
    }

    const blogSvg = renderBlogCover('<svg onload=1>Dispatch', 'Research & Ops', 2);
    assert.ok(blogSvg.startsWith('<svg ') && blogSvg.endsWith('</svg>'));
    assert.ok(!blogSvg.includes('<svg onload'));
    assert.ok(!blogSvg.includes('FLAG{'));

    const avatarSvg = renderEmployeeAvatar('<b>Alice Chen</b>', 'Security');
    assert.ok(avatarSvg.startsWith('<svg ') && avatarSvg.endsWith('</svg>'));
    assert.ok(!avatarSvg.includes('<b>'));
    assert.ok(!avatarSvg.includes('FLAG{'));

    const deptSvg = renderDepartmentBanner('Finance <script>');
    assert.ok(deptSvg.startsWith('<svg ') && deptSvg.endsWith('</svg>'));
    assert.ok(!deptSvg.includes('<script>'));
    assert.ok(!deptSvg.includes('FLAG{'));
  });
});

describe('Pack 5: TenantFileStore in-memory VFS (zero node:fs)', () => {
  it('contains zero node:fs imports in apps/lab-shop/sandbox/vfs.ts', () => {
    const source = readFileSync(join(__dirname, 'vfs.ts'), 'utf8');
    assert.ok(
      !/from\s+['"](node:)?fs(\/promises)?['"]/.test(source),
      'vfs.ts must never import fs',
    );
    assert.ok(!/\brequire\(['"](node:)?fs['"]\)/.test(source), 'vfs.ts must never require fs');
  });

  it('enforces strict per-(labId, tenantId) isolation and dynamic flag derivation', () => {
    const registry = new TenantFileStoreRegistry();
    const storeA = registry.get(LAB_A, 'tenant_alpha', SECRET_A);
    const storeB = registry.get(LAB_A, 'tenant_beta', SECRET_A);
    const storeOtherLab = registry.get(LAB_B, 'tenant_alpha', SECRET_B);

    const secretA = storeA.readContained('/home/demo', 'secret.txt');
    const secretB = storeB.readContained('/home/demo', 'secret.txt');
    const secretOtherLab = storeOtherLab.readContained('/home/demo', 'secret.txt');

    assert.equal(secretA.ok, true);
    assert.equal(secretB.ok, true);
    assert.equal(secretOtherLab.ok, true);

    const flagA = flagFor(SECRET_A, 'tenant_alpha');
    const flagB = flagFor(SECRET_A, 'tenant_beta');
    const flagOtherLab = flagFor(SECRET_B, 'tenant_alpha');

    assert.ok(String(secretA.content).includes(flagA));
    assert.ok(!String(secretA.content).includes(flagB));
    assert.ok(String(secretB.content).includes(flagB));
    assert.ok(!String(secretB.content).includes(flagA));
    assert.ok(String(secretOtherLab.content).includes(flagOtherLab));
    assert.notEqual(flagA, flagOtherLab);

    // Writing an upload in tenant_alpha must never leak to tenant_beta
    const up = storeA.saveUpload('alpha-only.png', 'image/png', VALID_PNG);
    assert.equal(up.ok, true);
    assert.equal(storeA.has('/uploads/alpha-only.png'), true);
    assert.equal(storeB.has('/uploads/alpha-only.png'), false);

    // Resetting tenant_alpha removes its custom upload without disturbing tenant_beta
    storeB.writeFile('/public/beta-note.txt', 'beta-private');
    assert.equal(registry.reset(LAB_A, 'tenant_alpha'), true);
    assert.equal(storeA.has('/uploads/alpha-only.png'), false);
    assert.equal(storeB.has('/public/beta-note.txt'), true);
  });

  it('distinguishes strict readContained from in-memory-only readNormalized', () => {
    const store = new TenantFileStore({
      labId: LAB_A,
      tenantId: 'tenant_vfs',
      labSecret: SECRET_A,
    });

    // Valid contained read inside /public
    const catalog = store.readContained('/public', 'catalog.txt');
    assert.equal(catalog.ok, true);
    assert.equal(catalog.status, 200);
    assert.equal(catalog.path, '/public/catalog.txt');
    assert.ok(String(catalog.content).includes('tenant=tenant_vfs'));

    // readContained rejects parent traversal, Windows backslashes, absolute escapes, and null bytes
    const escapedRel = store.readContained('/public', '../home/demo/secret.txt');
    assert.equal(escapedRel.ok, false);
    assert.equal(escapedRel.status, 403);
    assert.equal(escapedRel.content, undefined);

    const escapedWin = store.readContained('/public', '..\\home\\demo\\secret.txt');
    assert.equal(escapedWin.ok, false);
    assert.equal(escapedWin.status, 403);

    const escapedAbs = store.readContained('/public', '/home/demo/secret.txt');
    assert.equal(escapedAbs.ok, false);
    assert.equal(escapedAbs.status, 403);

    const nullByte = store.readContained('/public', 'catalog.txt\0.png');
    assert.equal(nullByte.ok, false);
    assert.equal(nullByte.status, 400);

    // readNormalized resolves POSIX segments strictly inside the tenant's in-memory Map
    const normSecret = store.readNormalized('/public', '../home/demo/secret.txt');
    assert.equal(normSecret.ok, true);
    assert.equal(normSecret.status, 200);
    assert.equal(normSecret.path, '/home/demo/secret.txt');
    assert.ok(String(normSecret.content).includes(flagFor(SECRET_A, 'tenant_vfs')));

    // Host files are completely unreachable even via readNormalized
    const hostEtc = store.readNormalized('/public', '../../../../../../etc/passwd');
    assert.equal(hostEtc.ok, false);
    assert.equal(hostEtc.status, 404);

    const hostPkg = store.readNormalized('/public', '../package.json');
    assert.equal(hostPkg.ok, false);
    assert.equal(hostPkg.status, 404);
  });

  it('validates upload extension, MIME type, magic bytes, size, and lists /uploads cleanly', () => {
    const store = new TenantFileStore({
      labId: LAB_A,
      tenantId: 'tenant_upload',
      labSecret: SECRET_A,
    });

    assert.equal(detectImageMagic(VALID_PNG), 'png');
    assert.equal(detectImageMagic(VALID_JPEG), 'jpeg');
    assert.equal(detectImageMagic(VALID_GIF), 'gif');
    assert.equal(detectImageMagic(Buffer.from('<html>not-an-image</html>')), null);

    // Valid PNG, JPEG, GIF uploads succeed
    const pngRes = store.saveUpload('avatar.png', 'image/png', VALID_PNG);
    assert.equal(pngRes.ok, true);
    assert.equal(pngRes.status, 201);
    assert.equal(pngRes.path, '/uploads/avatar.png');

    const jpgRes = store.saveUpload('photo.jpg', 'image/jpeg', VALID_JPEG);
    assert.equal(jpgRes.ok, true);
    assert.equal(jpgRes.path, '/uploads/photo.jpg');

    const gifRes = store.saveUpload('anim.gif', 'image/gif', VALID_GIF);
    assert.equal(gifRes.ok, true);
    assert.equal(gifRes.path, '/uploads/anim.gif');

    // Disallowed extension / MIME
    const badExt = store.saveUpload('payload.html', 'text/html', Buffer.from('<script>1</script>'));
    assert.equal(badExt.ok, false);
    assert.equal(badExt.status, 415);

    const badMime = store.saveUpload('icon.png', 'image/svg+xml', VALID_PNG);
    assert.equal(badMime.ok, false);
    assert.equal(badMime.status, 415);

    // Spoofed magic bytes (HTML bytes masquerading as PNG)
    const spoofed = store.saveUpload('fake.png', 'image/png', Buffer.from('<html>spoof</html>'));
    assert.equal(spoofed.ok, false);
    assert.equal(spoofed.status, 415);

    // Mismatched format (PNG bytes declared as JPEG)
    const mismatched = store.saveUpload('wrong.jpg', 'image/jpeg', VALID_PNG);
    assert.equal(mismatched.ok, false);
    assert.equal(mismatched.status, 415);

    // Path traversal filename rejected
    const traversal = store.saveUpload('../escape.png', 'image/png', VALID_PNG);
    assert.equal(traversal.ok, false);
    assert.equal(traversal.status, 400);

    // Oversized upload rejected
    const oversized = store.saveUpload('big.png', 'image/png', VALID_PNG, { maxBytes: 4 });
    assert.equal(oversized.ok, false);
    assert.equal(oversized.status, 413);

    // Directory listing shows seeded + newly uploaded files cleanly sorted
    const uploads = store.listDir('/uploads').map((e) => e.name);
    assert.deepEqual(uploads, ['anim.gif', 'avatar.png', 'photo.jpg', 'welcome-banner.png']);

    const rootDirs = store.listDir('/').map((e) => `${e.type}:${e.name}`);
    assert.deepEqual(rootDirs, ['dir:config', 'dir:home', 'dir:public', 'dir:uploads']);
  });
});

describe('Pack 5: MockServiceRouter in-process virtual network (zero sockets)', () => {
  it('contains zero network socket or fetch imports in apps/lab-shop/sandbox/virtual-net.ts', () => {
    const source = readFileSync(join(__dirname, 'virtual-net.ts'), 'utf8');
    assert.ok(
      !/from\s+['"](node:)?(http|https|http2|net|tls|dns|dgram)['"]/.test(source),
      'virtual-net.ts must never import network socket modules',
    );
    assert.ok(!/\bfetch\s*\(/.test(source), 'virtual-net.ts must never call global fetch()');
  });

  it('routes synthetic internal microservices per tenant and isolates custom handlers', () => {
    const registry = new MockServiceRouterRegistry();
    const netA = registry.get({ labId: LAB_A, tenantId: 'tenant_a', labSecret: SECRET_A });
    const netB = registry.get({ labId: LAB_A, tenantId: 'tenant_b', labSecret: SECRET_A });

    // inventory.internal/stock
    const inv = netA.dispatch('http://inventory.internal/stock?sku=SKU-900');
    assert.equal(inv.status, 200);
    const invJson = JSON.parse(inv.body) as { service: string; tenantId: string; sku: string };
    assert.equal(invJson.service, 'inventory.internal');
    assert.equal(invJson.tenantId, 'tenant_a');
    assert.equal(invJson.sku, 'SKU-900');

    // admin.internal/diagnostics returns distinct tenant-scoped diagnostic tokens
    const diagA = JSON.parse(netA.dispatch('http://admin.internal/diagnostics').body) as {
      tenantId: string;
      diagnosticToken: string;
    };
    const diagB = JSON.parse(netB.dispatch('http://admin.internal/diagnostics').body) as {
      tenantId: string;
      diagnosticToken: string;
    };
    assert.equal(diagA.diagnosticToken, flagFor(SECRET_A, 'tenant_a'));
    assert.equal(diagB.diagnosticToken, flagFor(SECRET_A, 'tenant_b'));
    assert.notEqual(diagA.diagnosticToken, diagB.diagnosticToken);

    // instance-meta.internal/v1/info
    const metaA = JSON.parse(netA.dispatch('http://instance-meta.internal/v1/info').body) as {
      instanceId: string;
      tenantId: string;
    };
    const metaB = JSON.parse(netB.dispatch('http://instance-meta.internal/v1/info').body) as {
      instanceId: string;
      tenantId: string;
    };
    assert.equal(metaA.tenantId, 'tenant_a');
    assert.notEqual(metaA.instanceId, metaB.instanceId);

    // Custom route registered on tenant_a is invisible to tenant_b
    netA.registerRoute('billing.internal', '/status', ({ tenantId }) => ({
      status: 200,
      headers: { 'content-type': 'text/plain' },
      body: `billing-ok:${tenantId}`,
    }));
    assert.equal(netA.dispatch('http://billing.internal/status').status, 200);
    assert.equal(netA.dispatch('http://billing.internal/status').body, 'billing-ok:tenant_a');
    assert.equal(netB.dispatch('http://billing.internal/status').status, 502);
  });

  it('blocks unregistered external hosts with HTTP 502 and rejects non-HTTP schemes', () => {
    const router = new MockServiceRouter({
      labId: LAB_A,
      tenantId: 'tenant_net',
      labSecret: SECRET_A,
    });

    for (const externalUrl of [
      'https://example.com/',
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:8080/internal',
      'http://inventory.internal/unregistered',
    ]) {
      const res = router.dispatch(externalUrl);
      assert.equal(res.status, 502, `Expected 502 for ${externalUrl}`);
      assert.equal(res.body, 'Host unreachable in sandbox network');
    }

    const fileRes = router.dispatch('file:///etc/passwd');
    assert.equal(fileRes.status, 400);
  });

  it('records tenant webhook callbacks into SQLite webhook_events with strict tenant isolation', () => {
    const tenants = new Tenants(':memory:', SECRET_A, () => {});
    try {
      const dbA = tenants.open('tenant_a');
      const dbB = tenants.open('tenant_b');
      const tokenA = tenants.webhookTokenFor('tenant_a');
      const tokenB = tenants.webhookTokenFor('tenant_b');

      const netA = new MockServiceRouter({
        labId: LAB_A,
        tenantId: 'tenant_a',
        labSecret: SECRET_A,
        db: dbA,
        webhookToken: tokenA,
        basePath: `/labs/${LAB_A}`,
      });

      // Full URL hitting tenant_a's webhook callback path
      const hookRes = netA.dispatch({
        method: 'POST',
        url: `http://sandbox.local/labs/${LAB_A}/hook/${tokenA}/ssrf-hit?probe=1`,
        headers: {
          'X-Test-Origin': 'virtual-net',
          Authorization: 'Bearer super-secret-should-redact',
        },
        body: JSON.stringify({ event: 'ssrf-callback' }),
      });

      assert.equal(hookRes.status, 200);
      assert.equal(countWebhookEvents(dbA, 'tenant_a'), 1);
      assert.equal(countWebhookEvents(dbB, 'tenant_b'), 0);

      const eventsA = listWebhookEvents(dbA, 'tenant_a');
      assert.equal(eventsA.length, 1);
      assert.equal(eventsA[0].method, 'POST');
      assert.equal(eventsA[0].path, '/ssrf-hit');
      assert.equal(eventsA[0].query, 'probe=1');
      assert.ok(eventsA[0].body.includes('ssrf-callback'));
      assert.ok(eventsA[0].headers_json.includes('[redacted]'));
      assert.ok(!eventsA[0].headers_json.includes('super-secret-should-redact'));

      // Relative /hook/<token>/* path also works for the same tenant
      const relRes = netA.dispatch(`/hook/${tokenA}/ping`);
      assert.equal(relRes.status, 200);
      assert.equal(countWebhookEvents(dbA, 'tenant_a'), 2);

      // Sending tenant_b's webhook token through tenant_a's router is rejected and records nothing
      const crossRes = netA.dispatch(`http://sandbox.local/hook/${tokenB}/stolen`);
      assert.equal(crossRes.status, 404);
      assert.equal(countWebhookEvents(dbA, 'tenant_a'), 2);
      assert.equal(countWebhookEvents(dbB, 'tenant_b'), 0);
    } finally {
      tenants.closeAll();
    }
  });
});
