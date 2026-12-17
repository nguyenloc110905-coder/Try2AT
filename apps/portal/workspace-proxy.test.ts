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

      // 8. Login via Repeater updates cookie jar and authenticates subsequent requests
      const loginRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'POST',
        path: '/api/login',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'alice', password: 'alice123' }),
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.json.response.status, 200);

      // Update Alice's display name inside Alice's isolated tenant via Repeater PATCH
      const patchRes = await alice.post(`/api/labs/${spec.id}/proxy`, {
        method: 'PATCH',
        path: '/api/profile',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display: 'Alice Repeater Updated' }),
      });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.json.response.status, 200);
      assert.ok(patchRes.json.response.body.includes('Alice Repeater Updated'));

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
        !bobLogin.json.response.body.includes('Alice Repeater Updated'),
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
    } finally {
      tenants.closeAll();
      await portalSrv.close();
      await labSrv.close();
    }
  });
});
