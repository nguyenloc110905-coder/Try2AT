import type express from 'express';
import type { Db } from '../tenant.ts';

export type WalletTxKind = 'topup' | 'payment' | 'transfer_in' | 'transfer_out' | 'refund';

export interface WalletTx {
  id: number;
  tenant_id?: string;
  user_id: number;
  kind: WalletTxKind;
  amount: number;
  balance_after: number;
  note: string;
  created_at: number;
}

export class WalletError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const WALLET_SCHEMA = `
CREATE TABLE IF NOT EXISTS wallets (
  user_id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('topup', 'payment', 'transfer_in', 'transfer_out', 'refund')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_tenant ON wallet_transactions(tenant_id, user_id, id DESC);
`;

function tableCols(db: Db, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

export function migrateWallet(db: Db): void {
  db.exec(WALLET_SCHEMA);
  for (const tbl of ['wallets', 'wallet_transactions']) {
    const cols = tableCols(db, tbl);
    if (cols.length > 0 && !cols.includes('tenant_id')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN tenant_id TEXT NOT NULL DEFAULT ''`);
    }
  }
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'wallet_v1',
    Date.now(),
  );
}

/** MOD-044: Giải phóng hạn mức tạm giữ sau khi thanh toán hoàn tất. */
export function releasePaymentQuota(heldAmount: number, paidAmount: number): number {
  return Math.max(0, heldAmount - Math.max(0, paidAmount));
}

function assertPositiveInt(amount: unknown): number {
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) {
    throw new WalletError(400, 'Số tiền phải là số nguyên dương.');
  }
  return amount;
}

function assertWalletAdmin(db: Db, actorId: number): void {
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(actorId) as
    { role: string } | undefined;
  if (!row || (row.role !== 'admin' && row.role !== 'staff')) {
    throw new WalletError(403, 'Chỉ quản trị viên mới có quyền hoàn tiền.');
  }
}

export function getWalletState(
  db: Db,
  userId: number,
): { balance: number; transactions: WalletTx[] } {
  const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as
    { balance: number } | undefined;
  const transactions = db
    .prepare(
      'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50',
    )
    .all(userId) as WalletTx[];
  return { balance: row?.balance ?? 0, transactions };
}

/** MOD-023: Lịch sử giao dịch ví có phân trang. */
export function listWalletTransactions(
  db: Db,
  userId: number,
  opts: { page?: number; pageSize?: number } = {},
): {
  balance: number;
  transactions: WalletTx[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(opts.pageSize ?? 10)));
  const offset = (page - 1) * pageSize;
  const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as
    { balance: number } | undefined;
  const { total } = db
    .prepare('SELECT COUNT(*) AS total FROM wallet_transactions WHERE user_id = ?')
    .get(userId) as { total: number };
  const transactions = db
    .prepare(
      'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?',
    )
    .all(userId, pageSize, offset) as WalletTx[];
  return {
    balance: row?.balance ?? 0,
    transactions,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** MOD-027: Đối soát số dư hiện tại với tổng giao dịch topup/refund/transfer_in - payment/transfer_out. */
export function reconcileWallet(
  db: Db,
  userId: number,
): { userId: number; balance: number; computedBalance: number; matched: boolean; txCount: number } {
  const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as
    { balance: number } | undefined;
  const agg = db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN kind IN ('topup', 'transfer_in', 'refund') THEN amount ELSE -amount END), 0) AS net, COUNT(*) AS cnt FROM wallet_transactions WHERE user_id = ?",
    )
    .get(userId) as { net: number; cnt: number };
  const balance = row?.balance ?? 0;
  return {
    userId,
    balance,
    computedBalance: agg.net,
    matched: balance === agg.net,
    txCount: agg.cnt,
  };
}

/** MOD-020: Nạp tiền vào ví, tăng số dư và ghi nhận giao dịch. */
export function topupWallet(
  db: Db,
  userId: number,
  rawAmount: unknown,
  note = '',
  tenantId = '',
): { balance: number; transaction: WalletTx } {
  const amount = assertPositiveInt(rawAmount);
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'INSERT INTO wallets(user_id, tenant_id, balance, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(userId, tenantId, now);
    db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
      amount,
      now,
      userId,
    );
    const { balance } = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as {
      balance: number;
    };
    const info = db
      .prepare(
        'INSERT INTO wallet_transactions(tenant_id, user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(tenantId, userId, 'topup', amount, balance, String(note).slice(0, 200), now);
    const transaction = db
      .prepare(
        'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
      )
      .get(Number(info.lastInsertRowid)) as WalletTx;
    return { balance, transaction };
  })();
}

/** MOD-021: Trừ tiền khi thanh toán bằng ví, không cho phép số dư âm. */
export function payWithWallet(
  db: Db,
  userId: number,
  rawAmount: unknown,
  note = '',
  tenantId = '',
): { balance: number; transaction: WalletTx } {
  const amount = assertPositiveInt(rawAmount);
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'INSERT INTO wallets(user_id, tenant_id, balance, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(userId, tenantId, now);
    const upd = db
      .prepare(
        'UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?',
      )
      .run(amount, now, userId, amount);
    if (upd.changes === 0) {
      throw new WalletError(400, 'Số dư ví không đủ.');
    }
    const { balance } = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as {
      balance: number;
    };
    const info = db
      .prepare(
        'INSERT INTO wallet_transactions(tenant_id, user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(tenantId, userId, 'payment', amount, balance, String(note).slice(0, 200), now);
    const transaction = db
      .prepare(
        'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
      )
      .get(Number(info.lastInsertRowid)) as WalletTx;
    return { balance, transaction };
  })();
}

/** MOD-022 / MOD-025: Chuyển tiền nguyên tử giữa hai ví trong cùng tenant, hai bên khớp sổ. */
export function transferWallet(
  db: Db,
  fromUserId: number,
  toUserId: number,
  rawAmount: unknown,
  note = '',
  tenantId = '',
): { fromBalance: number; toBalance: number; debitTx: WalletTx; creditTx: WalletTx } {
  const amount = assertPositiveInt(rawAmount);
  if (!Number.isInteger(toUserId) || toUserId <= 0 || fromUserId === toUserId) {
    throw new WalletError(400, 'Người nhận chuyển khoản không hợp lệ.');
  }
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'INSERT INTO wallets(user_id, tenant_id, balance, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(fromUserId, tenantId, now);
    db.prepare(
      'INSERT INTO wallets(user_id, tenant_id, balance, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(toUserId, tenantId, now);

    const debit = db
      .prepare(
        'UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND balance >= ?',
      )
      .run(amount, now, fromUserId, amount);
    if (debit.changes === 0) {
      throw new WalletError(400, 'Số dư ví không đủ để chuyển.');
    }
    db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
      amount,
      now,
      toUserId,
    );

    const fromBal = (
      db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(fromUserId) as {
        balance: number;
      }
    ).balance;
    const toBal = (
      db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(toUserId) as {
        balance: number;
      }
    ).balance;

    const cleanNote = String(note).slice(0, 180);
    const debitInfo = db
      .prepare(
        'INSERT INTO wallet_transactions(tenant_id, user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        tenantId,
        fromUserId,
        'transfer_out',
        amount,
        fromBal,
        cleanNote || `To #${toUserId}`,
        now,
      );
    const creditInfo = db
      .prepare(
        'INSERT INTO wallet_transactions(tenant_id, user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        tenantId,
        toUserId,
        'transfer_in',
        amount,
        toBal,
        cleanNote || `From #${fromUserId}`,
        now,
      );

    const debitTx = db
      .prepare(
        'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
      )
      .get(Number(debitInfo.lastInsertRowid)) as WalletTx;
    const creditTx = db
      .prepare(
        'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
      )
      .get(Number(creditInfo.lastInsertRowid)) as WalletTx;

    return { fromBalance: fromBal, toBalance: toBal, debitTx, creditTx };
  })();
}

/** MOD-026 / MOD-028: Hoàn tiền vào ví khi huỷ đơn (yêu cầu quyền quản trị). */
export function refundWallet(
  db: Db,
  actorId: number,
  userId: number,
  orderId: number,
  rawAmount: unknown,
  note = '',
  tenantId = '',
): { balance: number; transaction: WalletTx } {
  assertWalletAdmin(db, actorId);
  const amount = assertPositiveInt(rawAmount);
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'INSERT INTO wallets(user_id, tenant_id, balance, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(userId, tenantId, now);
    db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
      amount,
      now,
      userId,
    );
    const { balance } = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as {
      balance: number;
    };
    const info = db
      .prepare(
        'INSERT INTO wallet_transactions(tenant_id, user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        tenantId,
        userId,
        'refund',
        amount,
        balance,
        String(note || `Refund order #${orderId}`).slice(0, 200),
        now,
      );
    const transaction = db
      .prepare(
        'SELECT id, tenant_id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
      )
      .get(Number(info.lastInsertRowid)) as WalletTx;
    return { balance, transaction };
  })();
}

export interface ModuleRouteDeps {
  needTenant: express.RequestHandler;
  needActor: express.RequestHandler;
}

export const walletModule = {
  name: 'wallet',
  dependencies: [] as readonly string[],
  tables: ['wallets', 'wallet_transactions'] as readonly string[],
  graphqlFields: ['walletBalance', 'walletTransactions'] as readonly string[],
  navItem: { href: '/api/wallet', label: 'Wallet', key: 'wallet' },
  migrate: migrateWallet,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/wallet', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      res.json(getWalletState(db, s.actor));
    });

    app.get('/api/wallet/transactions', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const page = req.query.page ? Number(req.query.page) : undefined;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : undefined;
      res.json(listWalletTransactions(db, s.actor, { page, pageSize }));
    });

    app.get('/api/wallet/reconcile', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      res.json(reconcileWallet(db, s.actor));
    });

    app.post('/api/wallet/topup', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { amount, note } = (req.body ?? {}) as { amount?: unknown; note?: string };
        res.json(topupWallet(db, s.actor, amount, note ?? '', s.tenant ?? ''));
      } catch (err) {
        if (err instanceof WalletError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/wallet/pay', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { amount, note } = (req.body ?? {}) as { amount?: unknown; note?: string };
        res.json(payWithWallet(db, s.actor, amount, note ?? '', s.tenant ?? ''));
      } catch (err) {
        if (err instanceof WalletError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/wallet/transfer', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { toUserId, amount, note } = (req.body ?? {}) as {
          toUserId?: unknown;
          amount?: unknown;
          note?: string;
        };
        res.json(transferWallet(db, s.actor, Number(toUserId), amount, note ?? '', s.tenant ?? ''));
      } catch (err) {
        if (err instanceof WalletError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/wallet/refund', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { userId, orderId, amount, note } = (req.body ?? {}) as {
          userId?: unknown;
          orderId?: unknown;
          amount?: unknown;
          note?: string;
        };
        res.json(
          refundWallet(
            db,
            s.actor,
            Number(userId),
            Number(orderId),
            amount,
            note ?? '',
            s.tenant ?? '',
          ),
        );
      } catch (err) {
        if (err instanceof WalletError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};
