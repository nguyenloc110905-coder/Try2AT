import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export type Db = Database.Database;
export type SeedFn = (db: Db, ctx: { secret: string; tenant: string }) => void;

export const SCHEMA = `
CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, password TEXT, role TEXT, display TEXT);
CREATE TABLE orders(id INTEGER PRIMARY KEY, user_id INTEGER, total INTEGER, status TEXT, note_kind TEXT, note TEXT);
`;

/**
 * Ranh giới tenant CỨNG: mỗi (lab, tenant) một file SQLite.
 * Tenant lấy từ cookie đã ký, không bao giờ từ tham số request.
 * Không có đường code nào mở file của tenant khác nên không có filter để quên.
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

  /** TEN-036: Thống kê số lượng tenant đang tồn tại trên đĩa. */
  countTenants(): number {
    return readdirSync(this.dir).filter((f) => f.endsWith('.db')).length;
  }

  /** TEN-021: Chạy tác vụ nền gắn đúng ngữ cảnh DB của từng tenant. */
  async runTenantTask<T>(tenant: string, fn: (db: Db) => Promise<T> | T): Promise<T> {
    const db = this.open(tenant);
    return await fn(db);
  }
}
