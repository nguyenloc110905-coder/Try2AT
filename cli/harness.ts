import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FLAG_ANY_PATTERN, examStageAlias, flagFor, labSecret, sign } from '../core/crypto.ts';
import type { LabSpec } from '../core/spec.ts';

/** Error thrown when a lab startup or verification step exceeds its configured timeout (`VER-008`). */
export class LabTimeoutError extends Error {
  constructor(
    public readonly labId: string,
    public readonly timeoutMs: number,
  ) {
    super(`lab "${labId}" timed out after ${timeoutMs}ms`);
    this.name = 'LabTimeoutError';
  }
}

/** HTTP client with cookie jar & optional AbortSignal, representing a browser session (`VER-003`). */
export class Client {
  jar = new Map<string, string>();
  constructor(
    public base: string,
    private signal?: AbortSignal,
  ) {}
  async req(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.jar.size) headers.set('cookie', [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '));
    if (init.body && typeof init.body === 'string' && !headers.has('content-type'))
      headers.set('content-type', 'application/json');
    headers.set('x-requested-with', 'fetch');
    const res = await fetch(this.base + path, {
      ...init,
      headers,
      redirect: 'manual',
      signal: init.signal ?? this.signal,
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';');
      const i = kv.indexOf('=');
      this.jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    const text = await res.text();
    return { status: res.status, text, json: () => JSON.parse(text), headers: res.headers };
  }
  get(p: string) {
    return this.req(p);
  }
  post(p: string, body: unknown) {
    return this.req(p, { method: 'POST', body: JSON.stringify(body) });
  }
  patch(p: string, body: unknown) {
    return this.req(p, { method: 'PATCH', body: JSON.stringify(body) });
  }
  delete(p: string) {
    return this.req(p, { method: 'DELETE' });
  }
}

export interface Ctx {
  labId: string;
  base: string;
  /** Issue a signed portal launch token for userId and return a session-bound Client. */
  enter(userId: string): Promise<Client>;
  anon(): Client;
  /** Expected flag that the portal accepts for userId (`VER-005`). */
  flag(userId: string): string;
  forgeToken(secret: string, userId: string, ttlSec?: number): string;
  secret: string;
  signal: AbortSignal;
}

export interface WithLabOptions {
  /** Per-execution timeout in milliseconds (default: 30_000ms). */
  timeoutMs?: number;
}

export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`khẳng định sai: ${msg}`);
}

const activePorts = new Set<number>();

const allocatePort = async (): Promise<number> => {
  for (let attempt = 0; attempt < 32; attempt++) {
    const port = await new Promise<number>((ok, bad) => {
      const s = createServer()
        .listen(0, '127.0.0.1', () => {
          const p = (s.address() as { port: number }).port;
          s.close(() => ok(p));
        })
        .on('error', bad);
    });
    if (!activePorts.has(port)) {
      activePorts.add(port);
      return port;
    }
  }
  throw new Error('Unable to allocate a unique ephemeral port');
};

/**
 * Spawn an isolated temporary lab server with clean temp DATA_DIR, enforce timeout via AbortSignal,
 * and guarantee full child process + filesystem cleanup on both success and failure (`VER-008`..`VER-012`).
 */
export async function withLab<T>(
  spec: LabSpec,
  master: string,
  fn: (ctx: Ctx) => Promise<T>,
  opts: WithLabOptions = {},
): Promise<T> {
  const timeoutMs = Math.max(250, opts.timeoutMs ?? 60_000);
  const port = await allocatePort();
  const dir = mkdtempSync(join(tmpdir(), `lab-${spec.id}-`));
  const secret = labSecret(master, spec.id);
  const ac = new AbortController();

  // Template runtime router lives in apps/lab-shop/server.ts (supports shop, blog, and hr templates).
  const serverEntry = join(import.meta.dirname, '..', 'apps', 'lab-shop', 'server.ts');

  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', serverEntry], {
    env: {
      PATH: process.env.PATH,
      ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      ...(process.env.ComSpec ? { ComSpec: process.env.ComSpec } : {}),
      ...(process.env.TEMP ? { TEMP: process.env.TEMP } : {}),
      ...(process.env.TMP ? { TMP: process.env.TMP } : {}),
      LAB_ID: spec.id,
      LAB_SECRET: secret,
      PORT: String(port),
      DATA_DIR: dir,
      LABS_DIR: join(spec.dir, '..'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout?.on('data', (d) => (log += d));
  child.stderr?.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new LabTimeoutError(spec.id, timeoutMs);
      ac.abort(err);
      reject(err);
    }, timeoutMs);
    timer.unref();
  });

  const run = async (): Promise<T> => {
    const startDeadline = Date.now() + Math.min(timeoutMs, 25_000);
    while (true) {
      if (ac.signal.aborted) {
        throw ac.signal.reason ?? new LabTimeoutError(spec.id, timeoutMs);
      }
      if (child.exitCode !== null) throw new Error(`lab thoát sớm:\n${log}`);
      try {
        const probeSignal = AbortSignal.any([ac.signal, AbortSignal.timeout(2_000)]);
        if ((await fetch(base + '/healthz', { signal: probeSignal })).ok) break;
      } catch {
        // retry until deadline
      }
      if (Date.now() > startDeadline) {
        throw new Error(`lab không lên:\n${log}`);
      }
      await new Promise((r) => setTimeout(r, 80));
    }

    const tokenLab = spec.examOnly ? examStageAlias(secret, spec.id) : spec.id;
    const ctx: Ctx = {
      labId: spec.id,
      base,
      secret,
      signal: ac.signal,
      anon: () => new Client(base, ac.signal),
      flag: (u) => flagFor(secret, u),
      forgeToken: (s, u, ttl = 300) => sign(s, { uid: u, lab: tokenLab }, ttl),
      async enter(userId) {
        const c = new Client(base, ac.signal);
        const r = await c.get(`/enter?token=${sign(secret, { uid: userId, lab: tokenLab }, 300)}`);
        assert(r.status === 302, `vào lab phải redirect, nhận ${r.status}`);
        return c;
      },
    };
    return await fn(ctx);
  };

  try {
    return await Promise.race([run(), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
    if (!ac.signal.aborted) ac.abort();
    const exited = new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once('close', () => resolve());
      setTimeout(resolve, 2000).unref();
    });
    try {
      child.kill('SIGKILL');
    } catch {
      // ignore if already exited
    }
    await exited;
    activePorts.delete(port);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/**
 * Universal Class A security & cross-tenant isolation check executed for EVERY lab (`VER-019`..`VER-031`).
 * Guarantees:
 * - Unauthenticated / forged / expired `/enter` tokens are rejected with 401
 * - Web-root flag probes (`/flag`, `/flag.txt`, `/.env`) never expose any flag
 * - `X-Powered-By` header is suppressed
 * - Distinct tenants derive distinct flags
 * - Tenant B never receives Tenant A's flag across core routes or flag submission
 * - Tenant B's `/api/reset` never affects Tenant A's state
 */
export async function runCrossTenantIsolationCheck(ctx: Ctx, _spec: LabSpec): Promise<void> {
  const anon = ctx.anon();
  const flagPattern = () => new RegExp(FLAG_ANY_PATTERN.source);

  // VER-019: Unauthenticated / forged / expired launch tokens rejected.
  assert(
    (await anon.get('/enter')).status === 401,
    'VER-019: /enter without token must return 401',
  );
  assert(
    (await anon.get(`/enter?token=${ctx.forgeToken('wrong-secret', 'u_iso_forged')}`)).status ===
      401,
    'VER-019: forged launch token must return 401',
  );
  assert(
    (await anon.get(`/enter?token=${ctx.forgeToken(ctx.secret, 'u_iso_expired', -10)}`)).status ===
      401,
    'VER-019: expired launch token must return 401',
  );

  // VER-025 & VER-031: No flag file at web root & no X-Powered-By leakage.
  const homeRes = await anon.get('/');
  assert(!homeRes.headers.get('x-powered-by'), 'VER-031: x-powered-by header must be disabled');
  for (const probe of ['/flag', '/flag.txt', '/.env']) {
    const res = await anon.get(probe);
    assert(
      !flagPattern().test(res.text),
      `VER-025: web-root probe ${probe} must never expose any flag`,
    );
  }

  // VER-022 / VER-023 / VER-027: Cross-tenant isolation between Tenant A and Tenant B.
  const tenantA = await ctx.enter('u_iso_tenant_a');
  const tenantB = await ctx.enter('u_iso_tenant_b');
  const flagA = ctx.flag('u_iso_tenant_a');
  const flagB = ctx.flag('u_iso_tenant_b');
  assert(flagA !== flagB, 'VER-023: distinct tenants must derive distinct flags');

  // Tenant A solves its own session via valid flag; Tenant B must NOT see solved=true or accept flagA.
  const solveA = await tenantA.post('/api/submit-flag', { flag: flagA });
  assert(
    solveA.status === 200 && solveA.json().solved === true,
    'Tenant A flag submission should succeed',
  );

  const statusB = await tenantB.get('/api/status');
  assert(
    statusB.status === 200 && statusB.json().solved === false,
    'VER-027: Tenant A solve state must not bleed into Tenant B',
  );

  const submitAasB = await tenantB.post('/api/submit-flag', { flag: flagA });
  assert(
    submitAasB.status === 400 && submitAasB.json().correct === false,
    'VER-023: Tenant B must never be allowed to submit Tenant A flag',
  );

  // Tenant B browsing common routes must never observe Tenant A's flag.
  for (const path of [
    '/',
    '/account',
    '/api/status',
    '/api/orders',
    '/tools/email',
    '/tools/webhook',
  ]) {
    const res = await tenantB.get(path);
    assert(
      !res.text.includes(flagA),
      `VER-022: Tenant B response for ${path} must never contain Tenant A flag`,
    );
  }

  // VER-029: Resetting Tenant B must NOT touch Tenant A's tenant DB state.
  const resetB = await tenantB.post('/api/reset', {});
  assert(
    resetB.status === 200 && resetB.json().ok === true,
    'VER-029: Tenant B reset must succeed',
  );
  const statusAAfter = await tenantA.get('/api/status');
  assert(
    statusAAfter.status === 200 && statusAAfter.json().solved === true,
    'VER-029: Resetting Tenant B must never alter Tenant A state',
  );
}
