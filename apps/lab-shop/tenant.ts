import Database from 'better-sqlite3';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, createHmac } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

export type Db = Database.Database;
export type SeedFn = (db: Db, ctx: { secret: string; tenant: string }) => void;

/** Strict tenant ID allowlist: alphanumeric, underscore, hyphen, 1..64 chars (no path traversal). */
export const TENANT_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

export class TenantError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'TenantError';
  }
}

/**
 * Validate and normalize a tenant ID.
 * Rejects empty strings, path traversal (`..`, `/`, `\`), null bytes, whitespace, or overlong IDs.
 */
export function assertValidTenantId(raw: unknown): string {
  if (typeof raw !== 'string' || !TENANT_ID_RE.test(raw)) {
    throw new TenantError(
      400,
      'Invalid tenant identifier: must match ^[a-zA-Z0-9_-]{1,64}$ with no path separators.',
    );
  }
  return raw;
}

export function isValidTenantId(raw: unknown): raw is string {
  return typeof raw === 'string' && TENANT_ID_RE.test(raw);
}

/** TEN-008 / TEN-009: AsyncLocalStorage request-scoped tenant context. */
export interface TenantContext {
  readonly tenantId: string;
  readonly labId: string;
  readonly db: Db;
  readonly actorId?: number;
}

const tenantContextStorage = new AsyncLocalStorage<TenantContext>();

export function runWithTenantContext<T>(ctx: TenantContext, fn: () => T): T {
  assertValidTenantId(ctx.tenantId);
  return tenantContextStorage.run(ctx, fn);
}

export function getCurrentTenantContext(): TenantContext | undefined {
  return tenantContextStorage.getStore();
}

/**
 * TEN-009: Fail loudly if any repository or cache operation is invoked without an active
 * authenticated tenant context — refusing unscoped cross-tenant data access.
 */
export function requireTenantContext(): TenantContext {
  const ctx = tenantContextStorage.getStore();
  if (!ctx) {
    throw new TenantError(
      500,
      'TENANT_CONTEXT_MISSING: Refusing database/cache operation outside an authenticated tenant context.',
    );
  }
  assertValidTenantId(ctx.tenantId);
  return ctx;
}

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
CREATE INDEX IF NOT EXISTS idx_sandbox_logs_tenant ON sandbox_logs(tenant_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_emails_tenant ON emails(tenant_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_events_tenant ON webhook_events(tenant_id, id DESC);
`;

export const SCHEMA = `
CREATE TABLE users(
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  username TEXT UNIQUE,
  password TEXT,
  role TEXT,
  display TEXT,
  email TEXT DEFAULT '',
  balance INTEGER DEFAULT 1000,
  mfa_code TEXT DEFAULT '',
  mfa_verified INTEGER DEFAULT 1,
  api_key TEXT DEFAULT '',
  locked INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE orders(
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  order_number INTEGER NOT NULL DEFAULT 0,
  user_id INTEGER,
  total INTEGER,
  status TEXT,
  note_kind TEXT,
  note TEXT,
  shipping_address TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT 'cod',
  coupon_code TEXT NOT NULL DEFAULT '',
  discount_applied INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE order_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  order_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0)
);
CREATE TABLE order_status_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  order_id INTEGER NOT NULL,
  from_status TEXT NOT NULL DEFAULT '',
  to_status TEXT NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE TABLE products(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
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
  secret_kind TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  product_id INTEGER NOT NULL,
  user_id INTEGER DEFAULT NULL,
  author TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  image_file_id INTEGER DEFAULT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE coupons(
  code TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  discount INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  redeemed INTEGER NOT NULL DEFAULT 0,
  redeemed_by INTEGER DEFAULT NULL,
  single_use INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE coupon_redemptions(
  tenant_id TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL,
  redeemed_at INTEGER NOT NULL,
  PRIMARY KEY (code, user_id)
);
CREATE TABLE cart_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_price INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, product_id)
);
CREATE TABLE files(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  owner_id INTEGER NOT NULL,
  storage_key TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  content TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  is_private INTEGER NOT NULL DEFAULT 0,
  is_secret INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE posts(
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  author_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  secret_kind TEXT DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id, id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id, user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_tenant ON order_items(tenant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_tenant ON order_status_history(tenant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant ON products(tenant_id, category, id);
CREATE INDEX IF NOT EXISTS idx_reviews_tenant ON reviews(tenant_id, product_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_tenant ON coupons(tenant_id, code);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_tenant ON coupon_redemptions(tenant_id, code, user_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_tenant ON cart_items(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_files_tenant ON files(tenant_id, owner_id, id);
CREATE INDEX IF NOT EXISTS idx_posts_tenant ON posts(tenant_id, id);
${TOOL_SCHEMA}
`;

export const TENANT_SCOPED_TABLES = [
  'users',
  'orders',
  'order_items',
  'order_status_history',
  'products',
  'reviews',
  'coupons',
  'coupon_redemptions',
  'cart_items',
  'files',
  'posts',
] as const;

export function ensureToolTables(db: Db): void {
  db.exec(TOOL_SCHEMA);
}

function getTableColumns(db: Db, table: string): string[] {
  try {
    return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
      (c) => c.name,
    );
  } catch {
    return [];
  }
}

/**
 * Ensure existing SQLite tenant databases opened from disk have all `tenant_id` columns,
 * indexes, and hardened shop columns, and tag any seed rows with empty `tenant_id`.
 */
export function ensureTenantSchemaUpgrades(db: Db, tenantId: string): void {
  ensureToolTables(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS order_items(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL DEFAULT '',
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0),
      unit_price INTEGER NOT NULL CHECK (unit_price >= 0)
    );
    CREATE TABLE IF NOT EXISTS order_status_history(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id TEXT NOT NULL DEFAULT '',
      order_id INTEGER NOT NULL,
      from_status TEXT NOT NULL DEFAULT '',
      to_status TEXT NOT NULL,
      changed_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS coupon_redemptions(
      tenant_id TEXT NOT NULL DEFAULT '',
      code TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      redeemed_at INTEGER NOT NULL,
      PRIMARY KEY (code, user_id)
    );
  `);

  const additions: [string, string, string][] = [
    ['users', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['users', 'locked', 'INTEGER NOT NULL DEFAULT 0'],
    ['orders', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['orders', 'order_number', 'INTEGER NOT NULL DEFAULT 0'],
    ['orders', 'shipping_address', "TEXT NOT NULL DEFAULT ''"],
    ['orders', 'payment_method', "TEXT NOT NULL DEFAULT 'cod'"],
    ['orders', 'coupon_code', "TEXT NOT NULL DEFAULT ''"],
    ['orders', 'discount_applied', 'INTEGER NOT NULL DEFAULT 0'],
    ['orders', 'created_at', 'INTEGER NOT NULL DEFAULT 0'],
    ['order_items', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['order_status_history', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['products', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['products', 'created_at', 'INTEGER NOT NULL DEFAULT 0'],
    ['reviews', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['reviews', 'user_id', 'INTEGER DEFAULT NULL'],
    ['reviews', 'rating', 'INTEGER NOT NULL DEFAULT 5'],
    ['reviews', 'image_file_id', 'INTEGER DEFAULT NULL'],
    ['coupons', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['coupons', 'active', 'INTEGER NOT NULL DEFAULT 1'],
    ['coupon_redemptions', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['cart_items', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['files', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['files', 'storage_key', "TEXT NOT NULL DEFAULT ''"],
    ['files', 'size_bytes', 'INTEGER NOT NULL DEFAULT 0'],
    ['files', 'is_private', 'INTEGER NOT NULL DEFAULT 0'],
    ['files', 'created_at', 'INTEGER NOT NULL DEFAULT 0'],
    ['posts', 'tenant_id', "TEXT NOT NULL DEFAULT ''"],
  ];

  const colCache = new Map<string, string[]>();
  for (const [table, col, def] of additions) {
    let cols = colCache.get(table);
    if (!cols) {
      cols = getTableColumns(db, table);
      colCache.set(table, cols);
    }
    if (cols.length > 0 && !cols.includes(col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
      cols.push(col);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id, id);
    CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id, user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_order_items_tenant ON order_items(tenant_id, order_id);
    CREATE INDEX IF NOT EXISTS idx_order_status_history_tenant ON order_status_history(tenant_id, order_id);
    CREATE INDEX IF NOT EXISTS idx_products_tenant ON products(tenant_id, category, id);
    CREATE INDEX IF NOT EXISTS idx_reviews_tenant ON reviews(tenant_id, product_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_coupons_tenant ON coupons(tenant_id, code);
    CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_tenant ON coupon_redemptions(tenant_id, code, user_id);
    CREATE INDEX IF NOT EXISTS idx_cart_items_tenant ON cart_items(tenant_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_files_tenant ON files(tenant_id, owner_id, id);
    CREATE INDEX IF NOT EXISTS idx_posts_tenant ON posts(tenant_id, id);
  `);

  backfillTenantIds(db, tenantId);
}

/** Tag any rows inserted by lab seed scripts without an explicit tenant_id with the owning tenantId. */
export function backfillTenantIds(db: Db, tenantId: string): void {
  const validTenant = assertValidTenantId(tenantId);
  for (const table of TENANT_SCOPED_TABLES) {
    const cols = getTableColumns(db, table);
    if (cols.includes('tenant_id')) {
      db.prepare(`UPDATE ${table} SET tenant_id = ? WHERE tenant_id = '' OR tenant_id IS NULL`).run(
        validTenant,
      );
    }
  }
  // Ensure sequential per-tenant order numbers for seeded orders lacking one (TEN-014).
  const orderCols = getTableColumns(db, 'orders');
  if (orderCols.includes('order_number')) {
    const missing = db
      .prepare('SELECT id FROM orders WHERE tenant_id = ? AND order_number = 0 ORDER BY id ASC')
      .all(validTenant) as { id: number }[];
    if (missing.length > 0) {
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(order_number), 0) AS mx FROM orders WHERE tenant_id = ?')
        .get(validTenant) as { mx: number };
      let nextNum = maxRow.mx;
      const upd = db.prepare('UPDATE orders SET order_number = ? WHERE id = ? AND tenant_id = ?');
      for (const row of missing) {
        nextNum += 1;
        upd.run(nextNum, row.id, validTenant);
      }
    }
  }
}

/** Measure current SQLite database storage footprint in bytes. */
export function getDbSizeBytes(db: Db): number {
  const pageCount = Number(db.pragma('page_count', { simple: true }) ?? 0);
  const pageSize = Number(db.pragma('page_size', { simple: true }) ?? 4096);
  return pageCount * pageSize;
}

/** Apply SQLite native hard page limit to prevent unbounded per-tenant DB bloat. */
export function applyStorageQuotaPragma(db: Db, maxBytes: number): void {
  const pageSize = Number(db.pragma('page_size', { simple: true }) ?? 4096) || 4096;
  const maxPages = Math.max(32, Math.floor(maxBytes / pageSize));
  db.pragma(`max_page_count = ${maxPages}`);
}

export interface TenantsOptions {
  /** Maximum number of open tenant SQLite databases retained in LRU cache. */
  maxTenants?: number;
  /** Idle TTL in milliseconds before a cached tenant DB is evicted (0 = no TTL). */
  ttlMs?: number;
  /** Force pure in-memory `:memory:` storage with zero filesystem writes. */
  memory?: boolean;
  /** Maximum per-tenant SQLite database size in bytes (default: 16 MiB). */
  maxTenantBytes?: number;
  /** Optional structured logger for tenant eviction/cleanup events. */
  onCleanupLog?: (event: {
    evictedMemory: number;
    evictedDisk: number;
    remainingActive: number;
    ts: number;
  }) => void;
}

interface TenantCacheEntry {
  db: Db;
  lastAccess: number;
  createdAt: number;
}

export interface TenantStats {
  activeMemory: number;
  totalTenants: number;
  maxTenants: number;
  ttlMs: number;
  maxTenantBytes: number;
  isMemory: boolean;
}

/**
 * TEN-019 / TEN-045: Strictly tenant-scoped in-memory cache.
 * Keys are always namespaced with `tenantId` so Tenant A can never observe Tenant B's cached values.
 */
export class TenantScopedCache<V = unknown> {
  private entries = new Map<string, { value: V; expiresAt: number }>();

  constructor(private readonly defaultTtlMs = 60_000) {}

  private resolveTenant(tenantId?: string): string {
    return tenantId !== undefined ? assertValidTenantId(tenantId) : requireTenantContext().tenantId;
  }

  private fullKey(tenantId: string, key: string): string {
    return `${tenantId}\0${key}`;
  }

  get(key: string, tenantId?: string, now = Date.now()): V | undefined {
    const tid = this.resolveTenant(tenantId);
    const k = this.fullKey(tid, key);
    const entry = this.entries.get(k);
    if (!entry) return undefined;
    if (entry.expiresAt > 0 && now > entry.expiresAt) {
      this.entries.delete(k);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, opts?: { tenantId?: string; ttlMs?: number; now?: number }): void {
    const tid = this.resolveTenant(opts?.tenantId);
    const ttl = opts?.ttlMs ?? this.defaultTtlMs;
    const now = opts?.now ?? Date.now();
    this.entries.set(this.fullKey(tid, key), {
      value,
      expiresAt: ttl > 0 ? now + ttl : 0,
    });
  }

  delete(key: string, tenantId?: string): boolean {
    const tid = this.resolveTenant(tenantId);
    return this.entries.delete(this.fullKey(tid, key));
  }

  clearTenant(tenantId: string): number {
    const tid = assertValidTenantId(tenantId);
    const prefix = `${tid}\0`;
    let removed = 0;
    for (const k of [...this.entries.keys()]) {
      if (k.startsWith(prefix)) {
        this.entries.delete(k);
        removed++;
      }
    }
    return removed;
  }

  sizeForTenant(tenantId: string): number {
    const tid = assertValidTenantId(tenantId);
    const prefix = `${tid}\0`;
    let count = 0;
    for (const k of this.entries.keys()) {
      if (k.startsWith(prefix)) count++;
    }
    return count;
  }
}

/**
 * TEN-020: Strictly tenant-scoped rate limiter.
 * Exhausting a rate-limit bucket in Tenant A never affects Tenant B.
 */
export class TenantRateLimiter {
  private windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  consume(
    bucket: string,
    tenantId?: string,
    now = Date.now(),
  ): { allowed: boolean; remaining: number; resetAt: number } {
    const tid =
      tenantId !== undefined ? assertValidTenantId(tenantId) : requireTenantContext().tenantId;
    const key = `${tid}\0${bucket}`;
    const existing = this.windows.get(key);
    if (!existing || now >= existing.resetAt) {
      const next = { count: 1, resetAt: now + this.windowMs };
      this.windows.set(key, next);
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        resetAt: next.resetAt,
      };
    }
    if (existing.count >= this.maxRequests) {
      return { allowed: false, remaining: 0, resetAt: existing.resetAt };
    }
    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.count),
      resetAt: existing.resetAt,
    };
  }

  clearTenant(tenantId: string): void {
    const tid = assertValidTenantId(tenantId);
    const prefix = `${tid}\0`;
    for (const k of [...this.windows.keys()]) {
      if (k.startsWith(prefix)) this.windows.delete(k);
    }
  }
}

/**
 * Hard tenant boundary (Invariant 6): one isolated SQLite database per (lab, tenant).
 * Supports both on-disk files and zero-write `:memory:` serverless mode with LRU + TTL eviction
 * and SQLite per-tenant storage quota enforcement.
 * Tenant ID comes strictly from the HMAC-signed session cookie, never from request parameters.
 */
export class Tenants {
  private cache = new Map<string, TenantCacheEntry>();
  private webhookIndex = new Map<string, string>();
  private webhookIndexPath: string | null = null;
  private resetListeners: ((tenant: string) => void)[] = [];
  readonly isMemory: boolean;
  readonly maxTenants: number;
  readonly ttlMs: number;
  readonly maxTenantBytes: number;
  readonly tenantCache: TenantScopedCache;
  readonly rateLimiter: TenantRateLimiter;
  private readonly onCleanupLog?: TenantsOptions['onCleanupLog'];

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
    const envBytes = Number(process.env.LAB_MAX_TENANT_BYTES ?? 16 * 1024 * 1024);
    this.maxTenants = Math.max(1, opts.maxTenants ?? (Number.isFinite(envMax) ? envMax : 256));
    this.ttlMs = Math.max(0, opts.ttlMs ?? (Number.isFinite(envTtl) ? envTtl : 30 * 60_000));
    this.maxTenantBytes = Math.max(
      64 * 1024,
      opts.maxTenantBytes ?? (Number.isFinite(envBytes) ? envBytes : 16 * 1024 * 1024),
    );
    this.onCleanupLog = opts.onCleanupLog;
    this.tenantCache = new TenantScopedCache(60_000);
    this.rateLimiter = new TenantRateLimiter(120, 60_000);

    if (!this.isMemory) {
      mkdirSync(dir, { recursive: true });
      this.webhookIndexPath = join(dir, '_webhook_index.json');
      this.loadWebhookIndex();
    }
  }

  onReset(listener: (tenant: string) => void): void {
    this.resetListeners.push(listener);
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
          if (typeof k === 'string' && isValidTenantId(v)) this.webhookIndex.set(k, v);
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
    const validTenant = assertValidTenantId(tenant);
    const token = createHmac('sha256', this.secret)
      .update(`webhook:${validTenant}`)
      .digest('hex')
      .slice(0, 16);
    if (this.webhookIndex.get(token) !== validTenant) {
      this.webhookIndex.set(token, validTenant);
      this.saveWebhookIndex();
    }
    return token;
  }

  /** Resolve an incoming webhook token back to its owning tenant ID (strictly isolated). */
  resolveWebhookToken(token: string): string | null {
    if (!token || !/^[a-f0-9]{16}$/i.test(token)) return null;
    const resolved = this.webhookIndex.get(token.toLowerCase()) ?? null;
    return resolved && isValidTenantId(resolved) ? resolved : null;
  }

  private path(tenant: string): string {
    const validTenant = assertValidTenantId(tenant);
    return join(
      this.dir,
      createHash('sha256').update(validTenant).digest('hex').slice(0, 24) + '.db',
    );
  }

  /** Evict idle tenant handles whose TTL has expired. */
  evictExpired(now = Date.now()): number {
    return this.cleanupExpiredTenants(now, { evictDisk: false });
  }

  /**
   * TEN-035: Clean up idle/abandoned tenants whose TTL has expired (in-memory handles and optionally
   * stale on-disk tenant SQLite files), emitting a structured cleanup log event.
   */
  cleanupExpiredTenants(now = Date.now(), opts: { evictDisk?: boolean } = {}): number {
    if (this.ttlMs <= 0) return 0;
    let evictedMemory = 0;
    for (const [tenant, entry] of this.cache.entries()) {
      if (now - entry.lastAccess > this.ttlMs) {
        try {
          entry.db.close();
        } catch {
          // ignore close errors
        }
        this.cache.delete(tenant);
        this.tenantCache.clearTenant(tenant);
        this.rateLimiter.clearTenant(tenant);
        evictedMemory++;
      }
    }

    let evictedDisk = 0;
    if (opts.evictDisk && !this.isMemory && existsSync(this.dir)) {
      for (const file of readdirSync(this.dir)) {
        if (!file.endsWith('.db')) continue;
        const full = join(this.dir, file);
        try {
          const st = statSync(full);
          if (now - st.mtimeMs > this.ttlMs) {
            for (const suffix of ['', '-wal', '-shm']) rmSync(full + suffix, { force: true });
            evictedDisk++;
          }
        } catch {
          // ignore race condition if file already deleted
        }
      }
    }

    const total = evictedMemory + evictedDisk;
    if (total > 0) {
      this.onCleanupLog?.({
        evictedMemory,
        evictedDisk,
        remainingActive: this.cache.size,
        ts: now,
      });
    }
    return total;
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

  /** Check current storage footprint against this tenant manager's quota. */
  checkQuota(tenant: string): { bytes: number; maxBytes: number; exceeded: boolean } {
    const db = this.open(tenant);
    const bytes = getDbSizeBytes(db);
    return {
      bytes,
      maxBytes: this.maxTenantBytes,
      exceeded: bytes > this.maxTenantBytes,
    };
  }

  /** TEN-023: Explicitly provision & seed a tenant workspace, returning its webhook token. */
  provision(tenant: string): { tenant: string; created: boolean; webhookToken: string } {
    const validTenant = assertValidTenantId(tenant);
    const existed =
      this.cache.has(validTenant) || (!this.isMemory && existsSync(this.path(validTenant)));
    this.open(validTenant);
    return {
      tenant: validTenant,
      created: !existed,
      webhookToken: this.webhookTokenFor(validTenant),
    };
  }

  open(tenant: string): Db {
    const validTenant = assertValidTenantId(tenant);
    const now = Date.now();
    this.webhookTokenFor(validTenant);
    this.evictExpired(now);

    const cached = this.cache.get(validTenant);
    if (cached) {
      // Refresh LRU recency by moving key to the end of Map insertion order.
      this.cache.delete(validTenant);
      cached.lastAccess = now;
      this.cache.set(validTenant, cached);
      return cached.db;
    }

    this.evictLruIfNeeded();
    const db = new Database(this.isMemory ? ':memory:' : this.path(validTenant));
    applyStorageQuotaPragma(db, this.maxTenantBytes);

    const fresh = !db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get();
    if (fresh) {
      db.exec(SCHEMA);
      for (const migrate of this.migrations) migrate(db);
      db.transaction(() => this.seed(db, { secret: this.secret, tenant: validTenant }))();
      ensureTenantSchemaUpgrades(db, validTenant);
    } else {
      ensureTenantSchemaUpgrades(db, validTenant);
      for (const migrate of this.migrations) migrate(db);
      backfillTenantIds(db, validTenant);
    }
    this.cache.set(validTenant, { db, lastAccess: now, createdAt: now });
    return db;
  }

  /** TEN-032 / TEN-033: Reset a single tenant without touching any other tenant. */
  reset(tenant: string): Db {
    const validTenant = assertValidTenantId(tenant);
    const existing = this.cache.get(validTenant);
    if (existing) {
      existing.db.close();
      this.cache.delete(validTenant);
    }
    this.tenantCache.clearTenant(validTenant);
    this.rateLimiter.clearTenant(validTenant);
    for (const fn of this.resetListeners) fn(validTenant);
    if (!this.isMemory) {
      for (const s of ['', '-wal', '-shm']) rmSync(this.path(validTenant) + s, { force: true });
    }
    return this.open(validTenant);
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

  /** TEN-036: Detailed tenant capacity & storage statistics. */
  getTenantStats(): TenantStats {
    this.evictExpired();
    return {
      activeMemory: this.cache.size,
      totalTenants: this.countTenants(),
      maxTenants: this.maxTenants,
      ttlMs: this.ttlMs,
      maxTenantBytes: this.maxTenantBytes,
      isMemory: this.isMemory,
    };
  }

  /** TEN-021: Run a background task strictly scoped to a specific tenant context & DB. */
  async runTenantTask<T>(
    tenant: string,
    fn: (db: Db) => Promise<T> | T,
    labId = 'background',
  ): Promise<T> {
    const validTenant = assertValidTenantId(tenant);
    const db = this.open(validTenant);
    return await runWithTenantContext({ tenantId: validTenant, labId, db }, () => fn(db));
  }
}
