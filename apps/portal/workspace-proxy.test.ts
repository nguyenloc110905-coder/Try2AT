import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { labSecret } from '../../core/crypto.ts';
import { loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { createLabRouter } from '../lab-shop/lab-router.ts';
import { createApp } from './app.ts';
import type { Config } from './config.ts';
import { validateAndBuildLabTargetUrl } from './labs-service.ts';

const MASTER = 'workspace-proxy-test-master-secret-0123456789abcdef';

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
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json };
  };

  return {
    loginWithCode: (code: string) => request('POST', '/api/login', { code }),
    post: (path: string, body: unknown, opts?: { withCsrf?: boolean; withAuth?: boolean }) =>
      request('POST', path, body, opts),
    get: (path: string, opts?: { withCsrf?: boolean; withAuth?: boolean }) =>
      request('GET', path, undefined, opts),
  };
}

describe('Proxy path guard', () => {
  const build = (path: string) => validateAndBuildLabTargetUrl('http://lab.example/lab/x', path);

  it('passes an encoded slash traversal that stays inside the lab', () => {
    assert.equal(build('/app/static/..%2faccount').normalizedPath, '/app/static/..%2faccount');
  });

  it('refuses traversal that leaves the lab or reaches internal routes', () => {
    for (const path of ['/a/..%2f..%2fx', '/a/%2e%2e/b', '/a/../b', '/a/..%5cb'])
      assert.throws(() => build(path), /traversal/i, path);
    for (const path of [
      '/static/..%2fapi/internal/x',
      '/a/..%2fAPI%2finternal',
      '/api%2finternal/x',
    ])
      assert.throws(() => build(path), /Internal lab endpoints/, path);
  });
});

describe('Workspace Same-Origin Lab HTTP Proxy & Embeddable Frame', () => {
  it('enforces auth, CSRF, zero-SSRF path validation, 64KB cap, embeddable frame CSP, cookie jar persistence, and tenant isolation', async () => {
    const spec = loadLab('ch01-orders-idor');
    const secret = labSecret(MASTER, spec.id);

    const { router: labRouter, tenants } = await createLabRouter({
      spec,
      secret,
      basePath: `/lab/${spec.id}`,
      dataDir: ':memory:',
      portalOrigin: 'http://localhost:3001',
      tenantOptions: { memory: true },
    });

    const labApp = express();
    labApp.disable('x-powered-by');
    labApp.use(`/lab/${spec.id}`, labRouter);
    const labSrv = await startServer(labApp);

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: `${labSrv.baseUrl}/lab/{lab}`,
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-proxy-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['code-alice', { code: 'code-alice', id: 'u_alice_proxy', name: 'Alice', role: 'student' }],
        ['code-bob', { code: 'code-bob', id: 'u_bob_proxy', name: 'Bob', role: 'student' }],
      ]),
    };

    const portalApp = createApp(cfg, store, undefined, {
      catalogOverride: () => [spec],
    });
    const portalSrv = await startServer(portalApp);

    try {
      // 1. Verify embeddable lab frame headers on lab server (CSP frame-ancestors allows WEB_ORIGIN, never X-Frame-Options: DENY)
      const labProbe = await fetch(`${labSrv.baseUrl}/lab/${spec.id}/healthz`);
      assert.equal(labProbe.status, 200);
      const labCsp = labProbe.headers.get('content-security-policy') ?? '';
      assert.ok(
        labCsp.includes("frame-ancestors 'self' http://localhost:3001"),
        `Expected CSP frame-ancestors to include WEB_ORIGIN, got: ${labCsp}`,
      );
      assert.notEqual(
        (labProbe.headers.get('x-frame-options') ?? '').toUpperCase(),
        'DENY',
        'Lab pages must NOT set X-Frame-Options: DENY',
      );

      const alice = makePortalClient(portalSrv.baseUrl);
      const bob = makePortalClient(portalSrv.baseUrl);

      // 2. Unauthenticated request -> 401
      const unauth = await alice.post(
        `/api/labs/${spec.id}/proxy`,
        { method: 'GET', path: '/' },
        { withAuth: false, withCsrf: true },
      );
      assert.equal(unauth.status, 401);

      // Login both learners
      assert.equal((await alice.loginWithCode('code-alice')).status, 200);
      assert.equal((await bob.loginWithCode('code-bob')).status, 200);

      // 3. Missing CSRF header/origin -> 403
      const noCsrf = await alice.post(
        `/api/labs/${spec.id}/proxy`,
        { method: 'GET', path: '/' },
        { withCsrf: false },
      );
      assert.equal(noCsrf.status, 403);

      // 4. Unknown / unpublished lab -> 404
      const unknownLab = await alice.post('/api/labs/nonexistent-lab-id/proxy', {
        method: 'GET',
        path: '/',
      });
      assert.equal(unknownLab.status, 404);

      // 5. SSRF, absolute URLs, protocol-relative URLs, path traversal, and internal paths rejected
      const badPaths = [
        'http://169.254.169.254/latest/meta-data/',
        'https://evil.example.com/exfil',
        '//evil.com/path',
        '/../../etc/passwd',
        '/foo/../../../secret',
        '/%2e%2e/%2e%2e/secret',
        '/..%2f..%2fsecret',
        'orders',
        '/\\evil.com',
      ];
      for (const badPath of badPaths) {
        const res = await alice.post(`/api/labs/${spec.id}/proxy`, {
          method: 'GET',
          path: badPath,
        });
        assert.equal(
          res.status,
          400,
          `Expected 400 for forbidden proxy path "${badPath}", got ${res.status}`,
        );
      }

      const internalRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/api/internal/tenants/stats',
      });
      assert.equal(internalRes.status, 403);

      // 6. Oversized body (> 64 KB) rejected
      const oversized = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'POST',
        path: '/api/products',
        body: 'x'.repeat(65 * 1024),
      });
      assert.ok(
        oversized.status === 400 || oversized.status === 413,
        `Expected 400 or 413 for >64KB proxy body, got ${oversized.status}`,
      );

      // 7. Valid relative path proxies cleanly, auto-bootstraps tenant session cookie, and returns timing/headers/body
      const homeRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/',
      });
      assert.equal(homeRes.status, 200);
      assert.equal(homeRes.json.ok, true);
      assert.equal(homeRes.json.response.status, 200);
      assert.equal(typeof homeRes.json.response.durationMs, 'number');
      assert.ok(homeRes.json.response.durationMs >= 0);
      assert.ok(homeRes.json.response.body.includes('<!doctype html>'));
      assert.ok(
        homeRes.json.cookies.some((c: { name: string }) => c.name.startsWith('sess')),
        'Proxy should persist lab session cookie in tenant jar',
      );

      // 8. Login via Forge updates cookie jar and authenticates subsequent requests
      const loginRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'POST',
        path: '/api/login',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'alice', password: 'alice123' }),
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.json.response.status, 200);

      // Update Alice's display name inside Alice's isolated tenant via Forge PATCH
      const patchRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'PATCH',
        path: '/api/profile',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display: 'Alice Forge Updated' }),
      });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.json.response.status, 200);
      assert.ok(patchRes.json.response.body.includes('Alice Forge Updated'));

      // 9. Tenant isolation: Bob's proxy session MUST have its own isolated tenant DB and cookie jar
      const bobLogin = await bob.post(`/api/labs/${spec.id}/proxy`, {
        method: 'POST',
        path: '/api/login',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'alice', password: 'alice123' }),
      });
      assert.equal(bobLogin.status, 200);
      assert.equal(bobLogin.json.response.status, 200);
      assert.ok(
        !bobLogin.json.response.body.includes('Alice Forge Updated'),
        'Bob tenant must NOT see Alice tenant mutations',
      );

      // 10. Resetting lab clears Alice's proxy cookie jar (next request gets fresh unauthenticated actor session)
      const resetRes = await alice.post(`/api/labs/${spec.id}/reset`, {});
      assert.equal(resetRes.status, 200);
      const afterResetProfile = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/api/cart',
      });
      assert.equal(afterResetProfile.status, 200);
      assert.equal(afterResetProfile.json.response.status, 401);

      // 11. P1-6: Incoming fresh callerCookies from Target Iframe login override stale unauthenticated cookie in jar!
      // At this point Alice's server-side Forge jar holds the stale unauthenticated sess_* cookie from step 10.
      const staleJarCookie = afterResetProfile.json.cookies.find((c: { name: string }) =>
        c.name.startsWith('sess'),
      );
      assert.ok(staleJarCookie, 'Expected stale unauthenticated session cookie in Forge jar');

      // Simulate Alice logging in directly inside the Target Iframe (POST /api/login directly on lab)
      const iframeLoginRes = await fetch(`${labSrv.baseUrl}/lab/${spec.id}/api/login`, {
        method: 'POST',
        headers: {
          cookie: `${staleJarCookie.name}=${staleJarCookie.value}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ username: 'alice', password: 'alice123' }),
      });
      assert.equal(iframeLoginRes.status, 200);
      const iframeSetCookie =
        (typeof iframeLoginRes.headers.getSetCookie === 'function'
          ? iframeLoginRes.headers.getSetCookie()[0]
          : iframeLoginRes.headers.get('set-cookie')) ?? '';
      const freshPair = iframeSetCookie.split(';')[0] ?? '';
      const eqIdx = freshPair.indexOf('=');
      assert.ok(eqIdx > 0, `Expected fresh Set-Cookie from iframe login, got: ${iframeSetCookie}`);
      const freshCookieName = freshPair.slice(0, eqIdx).trim();
      const freshCookieVal = freshPair.slice(eqIdx + 1).trim();
      assert.notEqual(freshCookieVal, staleJarCookie.value);

      // Very next Forge request sends fresh callerCookies (no explicit Cookie header needed) -> MUST return 200 instead of 401!
      const syncedRepeaterRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/api/cart',
        callerCookies: { [freshCookieName]: freshCookieVal },
      });
      assert.equal(syncedRepeaterRes.status, 200);
      assert.equal(
        syncedRepeaterRes.json.response.status,
        200,
        'Fresh callerCookies must override stale unauthenticated jar entry on the very first Forge send',
      );

      // Subsequent Forge request without callerCookies also stays authenticated because the updated jar was persisted!
      const followUpRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/api/cart',
      });
      assert.equal(followUpRes.status, 200);
      assert.equal(followUpRes.json.response.status, 200);
    } finally {
      tenants.closeAll();
      await portalSrv.close();
      await labSrv.close();
    }
  });

  it('captures live per-tenant target traffic with full headers/bodies, isolates tenants, and supports Raw HTTP & custom headers in Forge proxy', async () => {
    const spec = loadLab('ch01-orders-idor');
    const secret = labSecret(MASTER, spec.id);

    const { router: labRouter, tenants } = await createLabRouter({
      spec,
      secret,
      basePath: `/lab/${spec.id}`,
      dataDir: ':memory:',
      portalOrigin: 'http://localhost:3001',
      tenantOptions: { memory: true },
    });

    const labApp = express();
    labApp.disable('x-powered-by');
    labApp.use(`/lab/${spec.id}`, labRouter);
    const labSrv = await startServer(labApp);

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: `${labSrv.baseUrl}/lab/{lab}`,
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-traffic-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        [
          'code-alice',
          { code: 'code-alice', id: 'u_alice_traffic', name: 'Alice', role: 'student' },
        ],
        ['code-bob', { code: 'code-bob', id: 'u_bob_traffic', name: 'Bob', role: 'student' }],
      ]),
    };

    const portalApp = createApp(cfg, store, undefined, {
      catalogOverride: () => [spec],
    });
    const portalSrv = await startServer(portalApp);

    async function launchAndGetCookie(
      client: ReturnType<typeof makePortalClient>,
    ): Promise<string> {
      const launchRes = await client.post(`/api/labs/${spec.id}/launch`, {});
      assert.equal(launchRes.status, 200);
      const enterRes = await fetch(launchRes.json.url, { redirect: 'manual' });
      assert.equal(enterRes.status, 302);
      const setCookies =
        typeof enterRes.headers.getSetCookie === 'function'
          ? enterRes.headers.getSetCookie()
          : [enterRes.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
      const cookiePair = (setCookies[0] ?? '').split(';')[0] ?? '';
      assert.ok(cookiePair.startsWith('sess_'), `Expected lab session cookie, got: ${cookiePair}`);
      return cookiePair;
    }

    try {
      const alice = makePortalClient(portalSrv.baseUrl);
      const bob = makePortalClient(portalSrv.baseUrl);

      // 1. Unauthenticated traffic requests rejected with 401 (both Portal and direct Lab)
      const unauthPortalTraffic = await alice.get(`/api/labs/${spec.id}/traffic`, {
        withAuth: false,
      });
      assert.equal(unauthPortalTraffic.status, 401);
      const unauthLabTraffic = await fetch(`${labSrv.baseUrl}/lab/${spec.id}/api/traffic`);
      assert.equal(unauthLabTraffic.status, 401);

      assert.equal((await alice.loginWithCode('code-alice')).status, 200);
      assert.equal((await bob.loginWithCode('code-bob')).status, 200);

      // 2. Simulate real browser Target App iframe requests for Alice and Bob
      const aliceCookie = await launchAndGetCookie(alice);
      const bobCookie = await launchAndGetCookie(bob);

      const aliceLoginRes = await fetch(`${labSrv.baseUrl}/lab/${spec.id}/api/login`, {
        method: 'POST',
        headers: {
          cookie: aliceCookie,
          'content-type': 'application/json',
          origin: 'http://localhost:3001',
          'x-browser-probe': 'alice-iframe-post',
        },
        body: JSON.stringify({ username: 'alice', password: 'alice123' }),
      });
      assert.equal(aliceLoginRes.status, 200);

      const bobHomeRes = await fetch(`${labSrv.baseUrl}/lab/${spec.id}/api/products?q=bob-only`, {
        method: 'GET',
        headers: {
          cookie: bobCookie,
          'x-browser-probe': 'bob-iframe-get',
        },
      });
      assert.equal(bobHomeRes.status, 200);

      // 3. Alice's live traffic contains full request headers, request body, response headers, response body & raw HTTP
      const aliceTraffic = await alice.get(`/api/labs/${spec.id}/traffic?after=0`);
      assert.equal(aliceTraffic.status, 200);
      assert.equal(aliceTraffic.json.ok, true);
      assert.ok(aliceTraffic.json.entries.length >= 1);

      const alicePost = aliceTraffic.json.entries.find((e: any) => e.path === '/api/login');
      assert.ok(alicePost, 'Expected Alice POST /api/login in live traffic capture');
      assert.equal(alicePost.method, 'POST');
      assert.equal(alicePost.source, 'target');
      assert.equal(alicePost.status, 200);
      assert.equal(alicePost.requestHeaders['x-browser-probe'], 'alice-iframe-post');
      assert.equal(alicePost.requestHeaders.origin, 'http://localhost:3001');
      assert.ok(alicePost.requestHeaders.cookie.includes('sess_'));
      assert.ok(alicePost.requestBody.includes('"username":"alice"'));
      assert.ok(alicePost.responseBody.includes('alice'));
      assert.ok(alicePost.rawRequest.startsWith('POST /api/login HTTP/1.1\r\n'));
      assert.ok(alicePost.rawResponse.startsWith('HTTP/1.1 200 OK\r\n'));

      // 4. Strict tenant isolation: Alice NEVER sees Bob's traffic and Bob NEVER sees Alice's traffic
      assert.ok(
        !aliceTraffic.json.entries.some((e: any) => e.path.includes('bob-only')),
        'Alice traffic must NEVER contain Bob requests',
      );
      const bobTraffic = await bob.get(`/api/labs/${spec.id}/traffic?after=0`);
      assert.equal(bobTraffic.status, 200);
      assert.ok(bobTraffic.json.entries.some((e: any) => e.path === '/api/products?q=bob-only'));
      assert.ok(
        !bobTraffic.json.entries.some((e: any) => e.path === '/api/login'),
        'Bob traffic must NEVER contain Alice requests',
      );

      // Incremental ?after=<latestId> returns empty when no new requests occurred
      const afterPoll = await alice.get(
        `/api/labs/${spec.id}/traffic?after=${aliceTraffic.json.latestId}`,
      );
      assert.equal(afterPoll.status, 200);
      assert.equal(afterPoll.json.entries.length, 0);

      // 5. Forge proxy supports Burp-style rawRequest + custom headers (Origin, Authorization, X-Custom-Header, Cookie)
      const rawReq = [
        'PATCH /api/profile HTTP/1.1',
        'Content-Type: application/json',
        'Origin: https://attacker.example',
        'Authorization: Bearer test-jwt-header',
        'X-Custom-Header: custom-repeater-val',
        'X-Forwarded-For: 127.0.0.1',
        `Cookie: ${aliceCookie}`,
        '',
        JSON.stringify({ display: 'Alice Raw Forge' }),
      ].join('\r\n');

      // Note: use fresh actor session cookie obtained from aliceLoginRes Set-Cookie so PATCH /api/profile is authenticated!
      const aliceAuthedCookie = (
        (typeof aliceLoginRes.headers.getSetCookie === 'function'
          ? aliceLoginRes.headers.getSetCookie()[0]
          : aliceLoginRes.headers.get('set-cookie')) ?? aliceCookie
      ).split(';')[0];

      const rawReqAuthed = rawReq.replace(`Cookie: ${aliceCookie}`, `Cookie: ${aliceAuthedCookie}`);
      const proxyRawRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        rawRequest: rawReqAuthed,
      });
      assert.equal(proxyRawRes.status, 200);
      assert.equal(proxyRawRes.json.ok, true);
      assert.equal(proxyRawRes.json.status, 200);
      assert.ok(proxyRawRes.json.body.includes('Alice Raw Forge'));
      assert.ok(proxyRawRes.json.rawRequest.startsWith('PATCH /api/profile HTTP/1.1\r\n'));
      assert.ok(proxyRawRes.json.rawResponse.startsWith('HTTP/1.1 200 OK\r\n'));
      assert.equal(proxyRawRes.json.requestHeaders.Origin, 'https://attacker.example');
      assert.equal(proxyRawRes.json.requestHeaders.Authorization, 'Bearer test-jwt-header');
      assert.equal(proxyRawRes.json.requestHeaders['X-Custom-Header'], 'custom-repeater-val');
      assert.equal(proxyRawRes.json.requestHeaders['X-Forwarded-For'], '127.0.0.1');
      assert.equal(typeof proxyRawRes.json.durationMs, 'number');
      assert.ok(proxyRawRes.json.responseLength > 0);

      // Confirm the lab actually received all custom headers and tagged source='repeater'
      const afterRepeaterTraffic = await alice.get(
        `/api/labs/${spec.id}/traffic?after=${aliceTraffic.json.latestId}`,
      );
      assert.equal(afterRepeaterTraffic.status, 200);
      const repEntry = afterRepeaterTraffic.json.entries.find(
        (e: any) => e.method === 'PATCH' && e.path === '/api/profile',
      );
      assert.ok(repEntry, 'Expected Forge PATCH /api/profile in live traffic');
      assert.equal(repEntry.source, 'repeater');
      assert.equal(repEntry.requestHeaders.origin, 'https://attacker.example');
      assert.equal(repEntry.requestHeaders.authorization, 'Bearer test-jwt-header');
      assert.equal(repEntry.requestHeaders['x-custom-header'], 'custom-repeater-val');
      assert.equal(repEntry.requestHeaders['x-forwarded-for'], '127.0.0.1');
      assert.ok(repEntry.requestBody.includes('Alice Raw Forge'));

      // 6. SSRF & traversal still strictly blocked in rawRequest mode!
      const ssrfRaw = await alice.post(`/api/labs/${spec.id}/proxy`, {
        rawRequest: 'GET http://169.254.169.254/latest/meta-data/ HTTP/1.1\r\n\r\n',
      });
      assert.equal(ssrfRaw.status, 400);

      const traversalRaw = await alice.post(`/api/labs/${spec.id}/proxy`, {
        rawRequest: 'GET /../../etc/passwd HTTP/1.1\r\n\r\n',
      });
      assert.equal(traversalRaw.status, 400);

      const internalRaw = await alice.post(`/api/labs/${spec.id}/proxy`, {
        rawRequest: 'GET /api/internal/tenants/stats HTTP/1.1\r\n\r\n',
      });
      assert.equal(internalRaw.status, 403);

      // 7. Clearing Alice's traffic clears ONLY Alice's buffer, keeping Bob's intact
      const clearRes = await alice.post(`/api/labs/${spec.id}/traffic/clear`, {});
      assert.equal(clearRes.status, 200);
      assert.equal(clearRes.json.cleared, true);

      const aliceAfterClear = await alice.get(`/api/labs/${spec.id}/traffic?after=0`);
      assert.equal(aliceAfterClear.status, 200);
      assert.equal(clearRes.json.runId, aliceAfterClear.json.runId);
      assert.equal(aliceAfterClear.json.entries.length, 0);

      const bobAfterAliceClear = await bob.get(`/api/labs/${spec.id}/traffic?after=0`);
      assert.equal(bobAfterAliceClear.status, 200);
      assert.ok(
        bobAfterAliceClear.json.entries.length >= 1,
        'Clearing Alice traffic must NOT clear Bob traffic',
      );
    } finally {
      tenants.closeAll();
      await portalSrv.close();
      await labSrv.close();
    }
  });

  it('deduplicates cookies on Forge POST /login when a prior unauthenticated cookie existed and serves GET /orders as 200 logged in', async () => {
    const spec = loadLab('ch01-orders-idor');
    const secret = labSecret(MASTER, spec.id);

    const { router: labRouter, tenants } = await createLabRouter({
      spec,
      secret,
      basePath: `/lab/${spec.id}`,
      dataDir: ':memory:',
      portalOrigin: 'http://localhost:3001',
      tenantOptions: { memory: true },
    });

    const labApp = express();
    labApp.disable('x-powered-by');
    labApp.use(`/lab/${spec.id}`, labRouter);
    const labSrv = await startServer(labApp);

    const store = new MemoryStore();
    const cfg: Config = {
      master: MASTER,
      port: 0,
      labUrlTemplate: `${labSrv.baseUrl}/lab/{lab}`,
      webOrigin: 'http://localhost:3001',
      allowUnverified: true,
      secureCookies: false,
      trustProxy: false,
      healthFile: 'data/nonexistent-health-dedup-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['code-dedup', { code: 'code-dedup', id: 'u_dedup_user', name: 'Dedup', role: 'student' }],
      ]),
    };

    const portalApp = createApp(cfg, store, undefined, {
      catalogOverride: () => [spec],
    });
    const portalSrv = await startServer(portalApp);

    try {
      const client = makePortalClient(portalSrv.baseUrl);
      assert.equal((await client.loginWithCode('code-dedup')).status, 200);

      // 1. Seed a prior unauthenticated lab session cookie in the proxy jar
      const initRes = await client.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/account',
      });
      assert.equal(initRes.status, 200);
      assert.equal(initRes.json.response.status, 200);
      const unauthCookie = initRes.json.cookies.find((c: { name: string }) =>
        c.name.startsWith('sess_'),
      ) as { name: string; value: string } | undefined;
      assert.ok(unauthCookie, 'Expected initial unauthenticated sess_* cookie');

      // Confirm /orders redirects to /account (302) before login
      const preOrders = await client.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/orders',
      });
      assert.equal(preOrders.status, 200);
      assert.equal(preOrders.json.response.status, 302);

      // 2. Send POST /login with duplicate Cookie entries + callerCookies -> proxy must deduplicate
      const dupRawLogin = [
        'POST /login HTTP/1.1',
        'Content-Type: application/x-www-form-urlencoded',
        `Cookie: ${unauthCookie.name}=${unauthCookie.value}; ${unauthCookie.name}=${unauthCookie.value}`,
        '',
        'username=alice&password=alice123',
      ].join('\r\n');

      const loginRes = await client.post(`/api/labs/${spec.id}/proxy`, {
        rawRequest: dupRawLogin,
        callerCookies: { [unauthCookie.name]: unauthCookie.value },
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.json.response.status, 302);

      // Outbound Cookie header MUST contain only ONE occurrence of the session cookie name
      const sentCookieHeader: string = loginRes.json.requestHeaders.Cookie ?? '';
      const occurrences = sentCookieHeader
        .split(';')
        .map((s) => s.trim().split('=')[0])
        .filter((n) => n === unauthCookie.name);
      assert.equal(
        occurrences.length,
        1,
        `Expected deduplicated single ${unauthCookie.name} cookie, got: ${sentCookieHeader}`,
      );

      // Returned cookie jar list must also be deduplicated with the newly authenticated session value
      const matchingJarEntries = (
        loginRes.json.cookies as Array<{ name: string; value: string }>
      ).filter((c) => c.name === unauthCookie.name);
      assert.equal(matchingJarEntries.length, 1);
      assert.notEqual(matchingJarEntries[0]!.value, unauthCookie.value);

      // 3. Follow-up GET /orders via /proxy MUST return 200 logged in (NOT 302 redirect to /account)
      const ordersRes = await client.post(`/api/labs/${spec.id}/proxy`, {
        method: 'GET',
        path: '/orders',
      });
      assert.equal(ordersRes.status, 200);
      assert.equal(
        ordersRes.json.response.status,
        200,
        'Follow-up GET /orders after Forge login must return 200 logged in',
      );
      assert.ok(ordersRes.json.response.body.includes('Order'));
    } finally {
      tenants.closeAll();
      await portalSrv.close();
      await labSrv.close();
    }
  });
});
