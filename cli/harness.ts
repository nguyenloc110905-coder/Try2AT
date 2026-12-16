import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { flagFor, labSecret, sign } from '../core/crypto.ts';
import type { LabSpec } from '../core/spec.ts';

/** HTTP client có cookie jar, đại diện một người dùng trình duyệt. */
export class Client {
  jar = new Map<string, string>();
  constructor(public base: string) {}
  async req(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.jar.size) headers.set('cookie', [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '));
    if (init.body && typeof init.body === 'string' && !headers.has('content-type'))
      headers.set('content-type', 'application/json');
    headers.set('x-requested-with', 'fetch');
    const res = await fetch(this.base + path, { ...init, headers, redirect: 'manual' });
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
  base: string;
  /** Giống portal: cấp launch token cho userId rồi vào lab, trả client đã có session tenant. */
  enter(userId: string): Promise<Client>;
  anon(): Client;
  /** Flag mà portal sẽ chấp nhận cho userId. */
  flag(userId: string): string;
  forgeToken(secret: string, userId: string, ttlSec?: number): string;
  secret: string;
}

export function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`khẳng định sai: ${msg}`);
}

const freePort = () =>
  new Promise<number>((ok, bad) => {
    const s = createServer()
      .listen(0, () => {
        const p = (s.address() as any).port;
        s.close(() => ok(p));
      })
      .on('error', bad);
  });

export async function withLab<T>(
  spec: LabSpec,
  master: string,
  fn: (ctx: Ctx) => Promise<T>,
): Promise<T> {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), 'lab-'));
  const secret = labSecret(master, spec.id);
  const child: ChildProcess = spawn(
    process.execPath,
    [
      '--import',
      'tsx',
      join(import.meta.dirname, '..', 'apps', `lab-${spec.template}`, 'server.ts'),
    ],
    {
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
    },
  );
  let log = '';
  child.stdout!.on('data', (d) => (log += d));
  child.stderr!.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; ; i++) {
      if (child.exitCode !== null) throw new Error(`lab thoát sớm:\n${log}`);
      try {
        if ((await fetch(base + '/healthz')).ok) break;
      } catch {}
      if (i > 100) throw new Error(`lab không lên:\n${log}`);
      await new Promise((r) => setTimeout(r, 100));
    }
    const ctx: Ctx = {
      base,
      secret,
      anon: () => new Client(base),
      flag: (u) => flagFor(secret, u),
      forgeToken: (s, u, ttl = 300) => sign(s, { uid: u, lab: spec.id }, ttl),
      async enter(userId) {
        const c = new Client(base);
        const r = await c.get(`/enter?token=${sign(secret, { uid: userId, lab: spec.id }, 300)}`);
        assert(r.status === 302, `vào lab phải redirect, nhận ${r.status}`);
        return c;
      },
    };
    return await fn(ctx);
  } finally {
    const exited = new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once('close', () => resolve());
      setTimeout(resolve, 2000).unref();
    });
    child.kill('SIGKILL');
    await exited;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
