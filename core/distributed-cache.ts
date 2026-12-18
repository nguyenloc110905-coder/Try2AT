import { randomBytes } from 'node:crypto';
import type { PortalStore, SessionRecord } from './store.ts';

export interface DistributedCache {
  readonly mode: 'redis-rest' | 'memory';
  getJson<T>(key: string): Promise<T | null>;
  setJson<T>(key: string, value: T, ttlSec: number): Promise<void>;
  /**
   * Atomically insert `value` with `ttlSec` ONLY if `key` does not currently exist (or is expired).
   * Returns `true` if newly inserted, or `false` if an unexpired value already exists.
   */
  setIfAbsent<T>(key: string, value: T, ttlSec: number): Promise<boolean>;
  del(key: string): Promise<void>;
  /**
   * Attempt to acquire a distributed mutual-exclusion lock for `ttlMs` milliseconds.
   * Returns an async `release()` callback when acquired, or `null` if currently held.
   */
  acquireLock(key: string, ttlMs: number): Promise<(() => Promise<void>) | null>;
  clear?(): void;
}

export interface CreateDistributedCacheOptions {
  restUrl?: string;
  restToken?: string;
  timeoutMs?: number;
  now?: () => number;
}

interface MemoryEntry {
  json: string;
  expiresAt: number;
}

interface MemoryLock {
  token: string;
  expiresAt: number;
}

/**
 * In-process TTL cache & lock adapter used in local development, unit tests, and single-node deployments.
 */
export class MemoryDistributedCache implements DistributedCache {
  readonly mode = 'memory' as const;
  private readonly entries = new Map<string, MemoryEntry>();
  private readonly locks = new Map<string, MemoryLock>();
  private readonly now: () => number;

  constructor(opts?: { now?: () => number }) {
    this.now = opts?.now ?? (() => Date.now());
  }

  private pruneKey(key: string, now: number): void {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt <= now) {
      this.entries.delete(key);
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const now = this.now();
    this.pruneKey(key, now);
    const entry = this.entries.get(key);
    if (!entry) return null;
    try {
      return JSON.parse(entry.json) as T;
    } catch {
      this.entries.delete(key);
      return null;
    }
  }

  async setJson<T>(key: string, value: T, ttlSec: number): Promise<void> {
    const safeTtlMs = Math.max(100, Math.round(ttlSec * 1000));
    this.entries.set(key, {
      json: JSON.stringify(value),
      expiresAt: this.now() + safeTtlMs,
    });
  }

  async setIfAbsent<T>(key: string, value: T, ttlSec: number): Promise<boolean> {
    const now = this.now();
    this.pruneKey(key, now);
    if (this.entries.has(key)) {
      return false;
    }
    const safeTtlMs = Math.max(100, Math.round(ttlSec * 1000));
    this.entries.set(key, {
      json: JSON.stringify(value),
      expiresAt: now + safeTtlMs,
    });
    return true;
  }

  async del(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async acquireLock(key: string, ttlMs: number): Promise<(() => Promise<void>) | null> {
    const now = this.now();
    const existing = this.locks.get(key);
    if (existing && existing.expiresAt > now) {
      return null;
    }
    const token = randomBytes(12).toString('hex');
    this.locks.set(key, { token, expiresAt: now + Math.max(100, ttlMs) });
    return async () => {
      const cur = this.locks.get(key);
      if (cur && cur.token === token) {
        this.locks.delete(key);
      }
    };
  }

  clear(): void {
    this.entries.clear();
    this.locks.clear();
  }
}

/**
 * Zero-dependency Upstash / Redis HTTP REST API adapter (`REDIS_REST_URL` + `REDIS_REST_TOKEN`).
 * Compatible with Upstash Redis REST and any Webdis/Redis-HTTP gateway supporting POST command arrays.
 */
export class RedisRestDistributedCache implements DistributedCache {
  readonly mode = 'redis-rest' as const;
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;

  constructor(restUrl: string, restToken: string, timeoutMs = 2_500) {
    this.baseUrl = restUrl.replace(/\/+$/, '');
    this.token = restToken;
    this.timeoutMs = timeoutMs;
  }

  private async exec<T = unknown>(command: readonly (string | number)[]): Promise<T | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(command),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
      if (!body || body.error) return null;
      return body.result ?? null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.exec<string | null>(['GET', key]);
    if (typeof raw !== 'string' || !raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson<T>(key: string, value: T, ttlSec: number): Promise<void> {
    const safeTtl = Math.max(1, Math.round(ttlSec));
    await this.exec(['SET', key, JSON.stringify(value), 'EX', safeTtl]);
  }

  async setIfAbsent<T>(key: string, value: T, ttlSec: number): Promise<boolean> {
    const safeTtl = Math.max(1, Math.round(ttlSec));
    const res = await this.exec<string | null>([
      'SET',
      key,
      JSON.stringify(value),
      'EX',
      String(safeTtl),
      'NX',
    ]);
    return res === 'OK';
  }

  async del(key: string): Promise<void> {
    await this.exec(['DEL', key]);
  }

  async acquireLock(key: string, ttlMs: number): Promise<(() => Promise<void>) | null> {
    const token = randomBytes(12).toString('hex');
    const safeTtlMs = Math.max(200, Math.round(ttlMs));
    const res = await this.exec<string | null>(['SET', key, token, 'PX', safeTtlMs, 'NX']);
    if (res !== 'OK') return null;

    // Compare-and-delete release script so we never unlock another holder's lock after TTL expiry.
    const lua =
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
    return async () => {
      await this.exec(['EVAL', lua, 1, key, token]);
    };
  }
}

/**
 * Factory selecting Upstash/Redis REST when `REDIS_REST_URL` & `REDIS_REST_TOKEN` are configured,
 * falling back cleanly to `MemoryDistributedCache` in single-node/dev environments.
 */
export function createDistributedCache(opts?: CreateDistributedCacheOptions): DistributedCache {
  const restUrl = (opts?.restUrl ?? process.env.REDIS_REST_URL ?? '').trim();
  const restToken = (opts?.restToken ?? process.env.REDIS_REST_TOKEN ?? '').trim();
  if (restUrl && restToken) {
    return new RedisRestDistributedCache(restUrl, restToken, opts?.timeoutMs);
  }
  return new MemoryDistributedCache({ now: opts?.now });
}

/** Execute `fn` while holding a distributed lock, retrying briefly if another instance holds it. */
export async function withDistributedLock<T>(
  cache: DistributedCache,
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
  opts?: { waitTimeoutMs?: number; retryDelayMs?: number },
): Promise<T> {
  const waitTimeoutMs = opts?.waitTimeoutMs ?? 5_000;
  const retryDelayMs = opts?.retryDelayMs ?? 25;
  const deadline = Date.now() + waitTimeoutMs;

  let release: (() => Promise<void>) | null = null;
  while (!release) {
    release = await cache.acquireLock(key, ttlMs);
    if (release) break;
    if (Date.now() >= deadline) {
      // Fail open after bounded wait rather than deadlocking on a wedged remote lock.
      return fn();
    }
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  }

  try {
    return await fn();
  } finally {
    await release().catch(() => {});
  }
}

export const sessionCacheKey = (sid: string): string => `sess:${sid}`;
export const repeaterCookieJarKey = (uid: string, labId: string): string =>
  `repeater:${uid}:${labId}`;

export interface SessionCache {
  get(store: PortalStore, sid: string): Promise<SessionRecord | null>;
  set(session: SessionRecord): Promise<void>;
  invalidate(sid: string): Promise<void>;
  invalidateMany(sids: readonly string[]): Promise<void>;
}

/**
 * O(1) distributed session cache (default 30s TTL) with immediate eviction on logout,
 * single/all session revocation, password reset, or account disable.
 */
export function createSessionCache(cache: DistributedCache, defaultTtlSec = 30): SessionCache {
  return {
    async get(store: PortalStore, sid: string): Promise<SessionRecord | null> {
      const key = sessionCacheKey(sid);
      const cached = await cache.getJson<SessionRecord>(key);
      if (cached) {
        if (cached.revoked || (cached.expiresAt && cached.expiresAt <= Date.now())) {
          await cache.del(key);
          return null;
        }
        return cached;
      }

      const fresh = await store.getSession(sid);
      if (!fresh) return null;
      if (fresh.revoked || (fresh.expiresAt && fresh.expiresAt <= Date.now())) {
        return fresh;
      }

      const ttlSec = fresh.expiresAt
        ? Math.max(1, Math.min(defaultTtlSec, Math.floor((fresh.expiresAt - Date.now()) / 1000)))
        : defaultTtlSec;
      await cache.setJson(key, fresh, ttlSec);
      return fresh;
    },

    async set(session: SessionRecord): Promise<void> {
      if (session.revoked) {
        await cache.del(sessionCacheKey(session.id));
        return;
      }
      const ttlSec = session.expiresAt
        ? Math.max(1, Math.min(defaultTtlSec, Math.floor((session.expiresAt - Date.now()) / 1000)))
        : defaultTtlSec;
      await cache.setJson(sessionCacheKey(session.id), session, ttlSec);
    },

    async invalidate(sid: string): Promise<void> {
      if (!sid) return;
      await cache.del(sessionCacheKey(sid));
    },

    async invalidateMany(sids: readonly string[]): Promise<void> {
      if (sids.length === 0) return;
      await Promise.all(sids.filter(Boolean).map((sid) => cache.del(sessionCacheKey(sid))));
    },
  };
}
