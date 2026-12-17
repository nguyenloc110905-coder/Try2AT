import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { describe, it } from 'node:test';
import { labSecret, sign } from '../../core/crypto.ts';
import { loadLab } from '../../core/spec.ts';
import { MemoryStore } from '../../core/store.ts';
import { createLabRouter } from '../lab-shop/lab-router.ts';
import { subscribeTraffic, trafficTenantKey } from '../lab-shop/traffic.ts';
import { createApp } from './app.ts';
import type { Config } from './config.ts';

const MASTER = 'sse-traffic-test-master-secret-0123456789abcdef';

async function startServer(app: express.Express) {
  const srv = createServer(app);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const addr = srv.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        srv.closeAllConnections?.();
        srv.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

interface ParsedSseEvent {
  event: string;
  data: any;
}

async function openSseReader(url: string, headers: Record<string, string>) {
  const controller = new AbortController();
  const res = await fetch(url, {
    method: 'GET',
    headers: { accept: 'text/event-stream', ...headers },
    signal: controller.signal,
  });
  assert.equal(res.status, 200, `Expected 200 SSE response for ${url}, got ${res.status}`);
  assert.match(res.headers.get('content-type') ?? '', /text\/event-stream/i);
  assert.ok(res.body, 'SSE response must have a readable body stream');

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  const queue: ParsedSseEvent[] = [];

  const pumpChunk = async (timeoutMs: number): Promise<boolean> => {
    const readPromise = reader.read();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<{ timeout: true }>((resolve) => {
      timer = setTimeout(() => resolve({ timeout: true }), timeoutMs);
    });
    const outcome = await Promise.race([
      readPromise.then((r) => ({ timeout: false as const, r })),
      timeoutPromise,
    ]);
    if (timer) clearTimeout(timer);
    if (outcome.timeout) return false;
    const { done, value } = outcome.r;
    if (done) return false;
    if (value) {
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const rawBlock of blocks) {
        const lines = rawBlock
          .split(/\r?\n/)
          .map((l) => l.trimEnd())
          .filter((l) => l && !l.startsWith(':'));
        if (lines.length === 0) continue;
        let event = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length > 0) {
          const joined = dataLines.join('\n');
          let parsed: any = joined;
          try {
            parsed = JSON.parse(joined);
          } catch {
            parsed = joined;
          }
          queue.push({ event, data: parsed });
        }
      }
    }
    return true;
  };

  const nextEvent = async (timeoutMs = 2500): Promise<ParsedSseEvent | null> => {
    const deadline = Date.now() + timeoutMs;
    while (queue.length === 0) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return null;
      const got = await pumpChunk(remaining);
      if (!got && queue.length === 0) return null;
    }
    return queue.shift() ?? null;
  };

  const close = () => {
    controller.abort();
    void reader.cancel().catch(() => {});
  };

  return { nextEvent, close };
}

async function enterLabSession(labBaseUrl: string, secret: string, labId: string, uid: string) {
  const token = sign(secret, { uid, lab: labId }, 300);
  const res = await fetch(`${labBaseUrl}/enter?token=${encodeURIComponent(token)}`, {
    redirect: 'manual',
  });
  assert.equal(res.status, 302);
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
  const cookiePair = setCookies[0]?.split(';')[0] ?? '';
  assert.ok(cookiePair.includes('='), 'Expected lab session cookie from /enter');
  return cookiePair;
}

async function loginPortal(portalBaseUrl: string, code: string) {
  const res = await fetch(`${portalBaseUrl}/api/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-requested-with': 'fetch',
      origin: 'http://localhost:3001',
    },
    body: JSON.stringify({ code }),
  });
  assert.equal(res.status, 200);
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
  const psess = setCookies
    .map((c) => c.split(';')[0] ?? '')
    .find((pair) => pair.startsWith('psess='));
  assert.ok(psess, 'Expected psess cookie from /api/login');
  return psess;
}

describe('Real-Time SSE Traffic Streaming (lab-shop & portal)', () => {
  it('enforces auth, streams live captured events, isolates tenants, and strips psess/__Host-* cookies', async () => {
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
      healthFile: 'data/nonexistent-health-sse-test.json',
      codeLogin: true,
      socialLogin: false,
      invites: new Map([
        ['code-alice', { code: 'code-alice', id: 'u_alice_sse', name: 'Alice', role: 'student' }],
        ['code-bob', { code: 'code-bob', id: 'u_bob_sse', name: 'Bob', role: 'student' }],
      ]),
    };

    const portalApp = createApp(cfg, store, undefined, {
      catalogOverride: () => [spec],
    });
    const portalSrv = await startServer(portalApp);

    const labBase = `${labSrv.baseUrl}/lab/${spec.id}`;
    const openReaders: Array<{ close: () => void }> = [];

    try {
      // 1. Unauthenticated SSE requests MUST be rejected with 401 on BOTH lab-shop and portal
      const unauthLab = await fetch(`${labBase}/api/traffic/stream`);
      assert.equal(unauthLab.status, 401);

      const unauthPortal = await fetch(`${portalSrv.baseUrl}/api/labs/${spec.id}/traffic/stream`);
      assert.equal(unauthPortal.status, 401);

      // 2. Direct lab-shop SSE stream: tenant A vs tenant B isolation + psess stripping + subscribeTraffic hook
      const aliceLabCookie = await enterLabSession(labBase, secret, spec.id, 'u_alice_sse');
      const bobLabCookie = await enterLabSession(labBase, secret, spec.id, 'u_bob_sse');

      const emittedDirect: string[] = [];
      const unsubDirect = subscribeTraffic(trafficTenantKey(spec.id, 'u_alice_sse'), (entry) => {
        emittedDirect.push(entry.path);
      });

      const labStreamA = await openSseReader(`${labBase}/api/traffic/stream`, {
        cookie: aliceLabCookie,
      });
      openReaders.push(labStreamA);

      const initA = await labStreamA.nextEvent();
      assert.ok(initA, 'Expected initial init event on lab-shop SSE stream');
      assert.equal(initA.event, 'init');
      assert.equal(initA.data.ok, true);

      // Tenant B visits a route first -> MUST NOT leak into Tenant A's stream
      const bobVisit = await fetch(`${labBase}/?tenant=bob_only`, {
        headers: { cookie: bobLabCookie },
      });
      assert.equal(bobVisit.status, 200);

      // Tenant A visits a route WITH sensitive platform cookies -> MUST stream live & strip psess/__Host-*
      const aliceVisit = await fetch(`${labBase}/api/products?tenant=alice_live`, {
        headers: {
          cookie: `${aliceLabCookie}; psess=LEAKED_PORTAL_SECRET; __Host-csrf=HOST_SECRET; custom_lab=keepme`,
        },
      });
      assert.equal(aliceVisit.status, 200);

      const liveEventA = await labStreamA.nextEvent();
      assert.ok(liveEventA, 'Expected live traffic event on lab-shop SSE stream');
      assert.equal(liveEventA.event, 'traffic');
      assert.equal(liveEventA.data.entry.path, '/api/products?tenant=alice_live');
      assert.ok(
        !liveEventA.data.entry.path.includes('bob_only'),
        'Tenant B traffic must NEVER appear on Tenant A SSE stream',
      );
      const rawReqA = String(liveEventA.data.entry.rawRequest ?? '');
      const cookieHdrA = String(liveEventA.data.entry.requestHeaders?.cookie ?? '');
      assert.ok(
        !rawReqA.includes('LEAKED_PORTAL_SECRET'),
        'psess must be stripped from rawRequest',
      );
      assert.ok(!rawReqA.includes('HOST_SECRET'), '__Host-* must be stripped from rawRequest');
      assert.ok(
        !cookieHdrA.includes('psess='),
        'psess must be stripped from requestHeaders.cookie',
      );
      assert.ok(
        cookieHdrA.includes('custom_lab=keepme'),
        'Non-sensitive lab cookies should remain',
      );
      assert.ok(
        emittedDirect.includes('/api/products?tenant=alice_live'),
        'subscribeTraffic(tenantKey, listener) must fire immediately on new traffic',
      );
      unsubDirect();

      // 3. Portal SSE proxy (/api/labs/:id/traffic/stream): auth, instant push, isolation, cookie stripping
      const alicePortalCookie = await loginPortal(portalSrv.baseUrl, 'code-alice');
      const bobPortalCookie = await loginPortal(portalSrv.baseUrl, 'code-bob');

      const portalStreamA = await openSseReader(
        `${portalSrv.baseUrl}/api/labs/${spec.id}/traffic/stream?after=999999`,
        { cookie: alicePortalCookie },
      );
      openReaders.push(portalStreamA);

      const portalInit = await portalStreamA.nextEvent();
      assert.ok(portalInit, 'Expected init event on portal SSE stream');
      assert.equal(portalInit.event, 'init');
      assert.equal(portalInit.data.labId, spec.id);

      // Bob sends a Repeater request via Portal -> MUST NOT appear on Alice's Portal SSE stream
      const bobProxyRes = await fetch(`${portalSrv.baseUrl}/api/labs/${spec.id}/proxy`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-requested-with': 'fetch',
          origin: 'http://localhost:3001',
          cookie: bobPortalCookie,
        },
        body: JSON.stringify({ method: 'GET', path: '/api/products?from=bob_portal' }),
      });
      assert.equal(bobProxyRes.status, 200);

      // Alice visits lab directly with psess injected -> Portal SSE immediately pushes sanitized event
      const aliceSecondVisit = await fetch(`${labBase}/api/products?from=alice_portal_sse`, {
        headers: {
          cookie: `${aliceLabCookie}; psess=TOP_SECRET_PSESS; __Secure-psess=SEC_PSESS`,
        },
      });
      assert.equal(aliceSecondVisit.status, 200);

      const portalLive = await portalStreamA.nextEvent();
      assert.ok(portalLive, 'Expected live traffic event pushed through portal SSE stream');
      assert.equal(portalLive.event, 'traffic');
      assert.equal(portalLive.data.labId, spec.id);
      assert.equal(portalLive.data.entry.path, '/api/products?from=alice_portal_sse');
      assert.ok(
        !JSON.stringify(portalLive.data).includes('TOP_SECRET_PSESS'),
        'psess must NEVER appear in portal SSE payload',
      );
      assert.ok(
        !JSON.stringify(portalLive.data).includes('SEC_PSESS'),
        '__Secure-psess must NEVER appear in portal SSE payload',
      );
      assert.ok(
        !JSON.stringify(portalLive.data).includes('bob_portal'),
        'Bob traffic must NEVER leak into Alice portal SSE stream',
      );
    } finally {
      for (const r of openReaders) r.close();
      tenants.closeAll();
      await Promise.all([portalSrv.close(), labSrv.close()]);
    }
  });
});
