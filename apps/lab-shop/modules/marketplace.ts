/**
 * MOD-012/015/016, MOD-030/031/032/036, MOD-041, SHP-016/043, OBS-004, VER-004:
 * Đa gian hàng (marketplace), vai trò chủ gian/người duyệt và duyệt đơn hạn mức đại lý.
 */
import type express from 'express';
import { derive } from '../../../core/crypto.ts';
import type { Db } from '../tenant.ts';
import { ShopError } from './shop.ts';
import type { ModuleRouteDeps } from './wallet.ts';

export const SHOP_ROLES = ['customer', 'seller', 'approver', 'admin'] as const;
export type ShopRole = (typeof SHOP_ROLES)[number];

export const MARKETPLACE_SCHEMA = `
CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS store_products (
  store_id INTEGER NOT NULL REFERENCES stores(id),
  product_id INTEGER NOT NULL,
  PRIMARY KEY (store_id, product_id)
);
CREATE TABLE IF NOT EXISTS order_approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  quota_limit INTEGER NOT NULL CHECK (quota_limit > 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  approver_id INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
`;

export function migrateMarketplace(db: Db): void {
  db.exec(MARKETPLACE_SCHEMA);
}

/** MOD-036 / MOD-032: Đăng ký mở gian hàng và nâng quyền chủ gian (seller). */
export function registerStore(db: Db, userId: number, slugRaw: string, nameRaw: string) {
  const slug = slugRaw.trim().toLowerCase();
  const name = nameRaw.trim();
  if (!slug || !name) throw new ShopError(400, 'Thiếu slug hoặc tên gian hàng.');
  const info = db
    .prepare('INSERT INTO stores(owner_id, slug, name, created_at) VALUES (?, ?, ?, ?)')
    .run(userId, slug, name, Date.now());
  db.prepare(
    "UPDATE users SET role = 'seller' WHERE id = ? AND role NOT IN ('admin', 'staff')",
  ).run(userId);
  return { id: Number(info.lastInsertRowid), owner_id: userId, slug, name };
}

/** MOD-031: Gán sản phẩm cho gian hàng của chủ gian. */
export function assignProductToStore(db: Db, actorId: number, storeId: number, productId: number) {
  const st = db.prepare('SELECT id, owner_id FROM stores WHERE id = ?').get(storeId) as
    { id: number; owner_id: number } | undefined;
  if (!st) throw new ShopError(404, 'Không tìm thấy gian hàng.');
  if (st.owner_id !== actorId) throw new ShopError(403, 'Không phải chủ gian hàng này.');
  db.prepare('INSERT OR IGNORE INTO store_products(store_id, product_id) VALUES (?, ?)').run(
    storeId,
    productId,
  );
  return { storeId, productId };
}

/** MOD-041 / MOD-016: Đặt hàng trong hạn mức đại lý, đưa vào hàng chờ duyệt và sinh thông báo. */
export function placeQuotaOrder(db: Db, userId: number, amount: number, quotaLimit: number) {
  if (!Number.isInteger(amount) || amount <= 0) throw new ShopError(400, 'Số tiền không hợp lệ.');
  if (amount > quotaLimit) throw new ShopError(400, 'Vượt quá hạn mức đại lý được cấp.');
  const info = db
    .prepare(
      "INSERT INTO order_approvals(user_id, amount, quota_limit, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    )
    .run(userId, amount, quotaLimit, Date.now());
  return {
    id: Number(info.lastInsertRowid),
    status: 'pending' as const,
    notification: 'Có đơn mới chờ duyệt',
  };
}

/** MOD-012 / MOD-015: Hàng chờ và thao tác duyệt / từ chối đơn cho người duyệt. */
export function listApprovalQueue(db: Db) {
  return db
    .prepare(
      "SELECT id, user_id, amount, quota_limit, status, created_at FROM order_approvals WHERE status = 'pending' ORDER BY id ASC",
    )
    .all() as {
    id: number;
    user_id: number;
    amount: number;
    quota_limit: number;
    status: string;
    created_at: number;
  }[];
}

export function reviewOrderApproval(
  db: Db,
  approverId: number,
  approvalId: number,
  decision: 'approved' | 'rejected',
  note = '',
) {
  const u = db.prepare('SELECT role FROM users WHERE id = ?').get(approverId) as
    { role: string } | undefined;
  if (!u || !['approver', 'admin', 'staff'].includes(u.role)) {
    throw new ShopError(403, 'Chỉ người duyệt mới có quyền xử lý.');
  }
  const upd = db
    .prepare(
      "UPDATE order_approvals SET status = ?, approver_id = ?, note = ? WHERE id = ? AND status = 'pending'",
    )
    .run(decision, approverId, note.slice(0, 200), approvalId);
  if (upd.changes === 0) throw new ShopError(404, 'Không tìm thấy đơn chờ duyệt.');
  return { id: approvalId, status: decision };
}

/** VER-004: Tiện ích suy thông tin tài khoản seed tất định của một tenant trong kịch bản kiểm. */
export function deriveTenantAccount(
  secret: string,
  tenant: string,
  username: string,
): { username: string; password: string } {
  if (username === 'alice') return { username, password: 'alice123' };
  return {
    username,
    password: `${username}-${derive(secret, 'pw', tenant, username).slice(0, 12)}`,
  };
}

/** OBS-004: Log có cấu trúc trong app lab. */
export function formatLabLog(
  labId: string,
  tenant: string,
  method: string,
  path: string,
  status: number,
): string {
  return JSON.stringify({ ts: new Date().toISOString(), labId, tenant, method, path, status });
}

export const marketplaceModule = {
  name: 'marketplace',
  migrate: migrateMarketplace,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.post('/api/stores', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res
          .status(201)
          .json(
            registerStore(db, s.actor, String(req.body?.slug ?? ''), String(req.body?.name ?? '')),
          );
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};

export const approvalsModule = {
  name: 'approvals',
  migrate: migrateMarketplace,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/approvals', needTenant, needActor, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      res.json({ pending: listApprovalQueue(db) });
    });

    app.get('/shop/approvals', needTenant, needActor, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const rows = listApprovalQueue(db);
      res
        .type('html')
        .send(
          `<!doctype html><meta charset="utf-8"><title>Hàng chờ duyệt đơn</title><main><h1>Đơn chờ duyệt (${rows.length})</h1></main>`,
        );
    });
  },
};
