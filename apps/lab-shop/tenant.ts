import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export type Db = Database.Database;
export type SeedFn = (db: Db, ctx: { secret: string; tenant: string }) => void;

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
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  released INTEGER NOT NULL DEFAULT 1,
  description TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 25,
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
  discount INTEGER NOT NULL,
  redeemed INTEGER NOT NULL DEFAULT 0,
  redeemed_by INTEGER DEFAULT NULL
);
CREATE TABLE cart_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL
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
`;

/**
 * Hard tenant boundary: one SQLite database file per (lab, tenant).
 * Tenant ID comes strictly from the HMAC-signed session cookie, never from request parameters.
 */
export class Tenants {
  private cache = new Map<string, Db>();
  constructor(
    private dir: string,
    private secret: string,
    private seed: SeedFn,
    private migrations: ((db: Db) => void)[] = [],
  ) {
    mkdirSync(dir, { recursive: true });
  }

  private path(tenant: string) {
    return join(this.dir, createHash('sha256').update(tenant).digest('hex').slice(0, 24) + '.db');
  }

  open(tenant: string): Db {
    let db = this.cache.get(tenant);
    if (!db) {
      db = new Database(this.path(tenant));
      const fresh = !db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get();
      if (fresh) {
        db.exec(SCHEMA);
        for (const migrate of this.migrations) migrate(db);
        db.transaction(() => this.seed(db!, { secret: this.secret, tenant }))();
      } else {
        for (const migrate of this.migrations) migrate(db);
      }
      this.cache.set(tenant, db);
    }
    return db;
  }

  reset(tenant: string) {
    this.cache.get(tenant)?.close();
    this.cache.delete(tenant);
    for (const s of ['', '-wal', '-shm']) rmSync(this.path(tenant) + s, { force: true });
    return this.open(tenant);
  }

  /** TEN-036: Count existing tenant databases on disk. */
  countTenants(): number {
    return readdirSync(this.dir).filter((f) => f.endsWith('.db')).length;
  }

  /** TEN-021: Run a background task scoped to a specific tenant DB. */
  async runTenantTask<T>(tenant: string, fn: (db: Db) => Promise<T> | T): Promise<T> {
    const db = this.open(tenant);
    return await fn(db);
  }
}
