import Database from 'better-sqlite3';
import { createHash, createHmac } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Db = Database.Database;
export type SeedFn = (db: Db, ctx: { secret: string; tenant: string }) => void;

export const TOOL_SCHEMA = `
CREATE TABLE IF NOT EXISTS lab_meta(
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sandbox_responses(
  tenant_id TEXT PRIMARY KEY,
  path TEXT NOT NULL DEFAULT '/preview',
  status_code INTEGER NOT NULL DEFAULT 200,
  content_type TEXT NOT NULL DEFAULT 'text/html',
  body TEXT NOT NULL DEFAULT '<h1>Hello from Response Sandbox</h1>',
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sandbox_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  query TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '127.0.0.1',
  user_agent TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'preview',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS emails(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  recipient TEXT NOT NULL,
  sender TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL DEFAULT '',
  body_text TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS webhook_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  token TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  query TEXT NOT NULL DEFAULT '',
  headers_json TEXT NOT NULL DEFAULT '{}',
  body TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '127.0.0.1',
  created_at INTEGER NOT NULL
);
`;

export const SCHEMA = `
CREATE TABLE users(
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE,
  password TEXT,
  role TEXT,
  display TEXT,
  email TEXT DEFAULT '',
  balance INTEGER DEFAULT 1000,
  mfa_code TEXT DEFAULT '',
  mfa_verified INTEGER DEFAULT 1,
  api_key TEXT DEFAULT ''
);
CREATE TABLE orders(
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  total INTEGER,
  status TEXT,
  note_kind TEXT,
  note TEXT
);
CREATE TABLE products(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL DEFAULT 0,
  slug TEXT UNIQUE DEFAULT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  price INTEGER NOT NULL CHECK (price >= 0),
  released INTEGER NOT NULL DEFAULT 1,
  description TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 25 CHECK (stock >= 0),
  image_url TEXT NOT NULL DEFAULT '',
  secret_kind TEXT DEFAULT NULL
);
CREATE TABLE reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE coupons(
  code TEXT PRIMARY KEY,
  discount INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  redeemed INTEGER NOT NULL DEFAULT 0,
  redeemed_by INTEGER DEFAULT NULL,
  single_use INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE cart_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_price INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, product_id)
);
CREATE TABLE files(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  filename TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  content TEXT NOT NULL,
  is_secret INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE posts(
  id INTEGER PRIMARY KEY,
  author_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  secret_kind TEXT DEFAULT NULL
);
${TOOL_SCHEMA}
`;

export function ensureToolTables(db: Db): void {
  db.exec(TOOL_SCHEMA);
}

export interface TenantsOptions {
  /** Maximum number of open tenant SQLite databases retained in LRU cache. */
  maxTenants?: number;
  /** Idle TTL in milliseconds before a cached tenant DB is evicted (0 = no TTL). */
  ttlMs?: number;
  /** Force pure in-memory `:memory:` storage with zero filesystem writes. */
  memory?: boolean;
}

interface TenantCacheEntry {
  db: Db;
  lastAccess: number;
}

/**
 * Hard tenant boundary: one isolated SQLite database per (lab, tenant).
 * Supports both on-disk files and zero-write `:memory:` serverless mode with LRU + TTL eviction.
 * Tenant ID comes strictly from the HMAC-signed session cookie, never from request parameters.
 */
export class Tenants {
  private cache = new Map<string, TenantCacheEntry>();
  private webhookIndex = new Map<string, string>();
  private webhookIndexPath: string | null = null;
  readonly isMemory: boolean;
  readonly maxTenants: number;
  readonly ttlMs: number;

  constructor(
    private dir: string,
    private secret: string,
    private seed: SeedFn,
    private migrations: ((db: Db) => void)[] = [],
    opts: TenantsOptions = {},
  ) {
    this.isMemory = opts.memory ?? (dir === ':memory:' || process.env.LAB_STORAGE === 'memory');
    const envMax = Number(process.env.LAB_MAX_TENANTS ?? 256);
    const envTtl = Number(process.env.LAB_TENANT_TTL_MS ?? 30 * 60_000);
    this.maxTenants = Math.max(1, opts.maxTenants ?? (Number.isFinite(envMax) ? envMax : 256));
    this.ttlMs = Math.max(0, opts.ttlMs ?? (Number.isFinite(envTtl) ? envTtl : 30 * 60_000));

    if (!this.isMemory) {
      mkdirSync(dir, { recursive: true });
      this.webhookIndexPath = join(dir, '_webhook_index.json');
      this.loadWebhookIndex();
    }
  }

  private loadWebhookIndex(): void {
    if (!this.webhookIndexPath) return;
    try {
      if (existsSync(this.webhookIndexPath)) {
        const raw = JSON.parse(readFileSync(this.webhookIndexPath, 'utf8')) as Record<
          string,
          string
        >;
        for (const [k, v] of Object.entries(raw)) {
          if (typeof k === 'string' && typeof v === 'string') this.webhookIndex.set(k, v);
        }
      }
    } catch {
      // Ignore corrupt index; it will rebuild as tenants open sessions.
    }
  }

  private saveWebhookIndex(): void {
    if (this.isMemory || !this.webhookIndexPath) return;
    try {
      const obj: Record<string, string> = {};
      for (const [k, v] of this.webhookIndex.entries()) obj[k] = v;
      writeFileSync(this.webhookIndexPath, JSON.stringify(obj), 'utf8');
    } catch {
      // Best-effort persistence across restarts.
    }
  }

  /** Deterministic, unforgeable per-tenant Webhook callback token. */
  webhookTokenFor(tenant: string): string {
    const token = createHmac('sha256', this.secret)
      .update(`webhook:${tenant}`)
      .digest('hex')
      .slice(0, 16);
    if (this.webhookIndex.get(token) !== tenant) {
      this.webhookIndex.set(token, tenant);
      this.saveWebhookIndex();
    }
    return token;
  }

  /** Resolve an incoming webhook token back to its owning tenant ID (strictly isolated). */
  resolveWebhookToken(token: string): string | null {
    if (!token || !/^[a-f0-9]{16}$/i.test(token)) return null;
    return this.webhookIndex.get(token.toLowerCase()) ?? null;
  }

  private path(tenant: string) {
    return join(this.dir, createHash('sha256').update(tenant).digest('hex').slice(0, 24) + '.db');
  }

  /** Evict idle tenant handles whose TTL has expired. */
  evictExpired(now = Date.now()): number {
    if (this.ttlMs <= 0) return 0;
    let evicted = 0;
    for (const [tenant, entry] of this.cache.entries()) {
      if (now - entry.lastAccess > this.ttlMs) {
        try {
          entry.db.close();
        } catch {
          // ignore close errors
        }
        this.cache.delete(tenant);
        evicted++;
      }
    }
    return evicted;
  }

  private evictLruIfNeeded(): void {
    while (this.cache.size >= this.maxTenants) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.cache.get(oldestKey);
      this.cache.delete(oldestKey);
      try {
        oldest?.db.close();
      } catch {
        // ignore close errors
      }
    }
  }

  open(tenant: string): Db {
    const now = Date.now();
    this.webhookTokenFor(tenant);
    this.evictExpired(now);

    const cached = this.cache.get(tenant);
    if (cached) {
      // Refresh LRU recency by moving key to the end of Map insertion order.
      this.cache.delete(tenant);
      cached.lastAccess = now;
      this.cache.set(tenant, cached);
      return cached.db;
    }

    this.evictLruIfNeeded();
    const db = new Database(this.isMemory ? ':memory:' : this.path(tenant));
    const fresh = !db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get();
    if (fresh) {
      db.exec(SCHEMA);
      for (const migrate of this.migrations) migrate(db);
      db.transaction(() => this.seed(db, { secret: this.secret, tenant }))();
    } else {
      ensureToolTables(db);
      for (const migrate of this.migrations) migrate(db);
    }
    this.cache.set(tenant, { db, lastAccess: now });
    return db;
  }

  reset(tenant: string) {
    const existing = this.cache.get(tenant);
    if (existing) {
      existing.db.close();
      this.cache.delete(tenant);
    }
    if (!this.isMemory) {
      for (const s of ['', '-wal', '-shm']) rmSync(this.path(tenant) + s, { force: true });
    }
    return this.open(tenant);
  }

  /** Close all open SQLite handles (helpful during test teardown). */
  closeAll(): void {
    for (const entry of this.cache.values()) entry.db.close();
    this.cache.clear();
  }

  /** TEN-036: Count existing tenant databases (in-memory cache or on disk). */
  countTenants(): number {
    if (this.isMemory) {
      this.evictExpired();
      return this.cache.size;
    }
    return readdirSync(this.dir).filter((f) => f.endsWith('.db')).length;
  }

  /** TEN-021: Run a background task scoped to a specific tenant DB. */
  async runTenantTask<T>(tenant: string, fn: (db: Db) => Promise<T> | T): Promise<T> {
    const db = this.open(tenant);
    return await fn(db);
  }
}
