import type express from 'express';
import type { Db } from '../tenant.ts';

export interface WalletTx {
  id: number;
  user_id: number;
  kind: 'topup' | 'payment';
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
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('topup', 'payment')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user ON wallet_transactions(user_id, id DESC);
`;

export function migrateWallet(db: Db): void {
  db.exec(WALLET_SCHEMA);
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

/** MOD-026: Hoàn tiền vào ví khi huỷ đơn hàng. */
export function refundWallet(
  db: Db,
  userId: number,
  amount: number,
  orderId: number,
): { balance: number; transaction: WalletTx } {
  return topupWallet(db, userId, amount, `Hoàn tiền huỷ đơn #${orderId}`);
}

function assertPositiveInt(amount: unknown): number {
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0) {
    throw new WalletError(400, 'Số tiền phải là số nguyên dương.');
  }
  return amount;
}

export function getWalletState(
  db: Db,
  userId: number,
): { balance: number; transactions: WalletTx[] } {
  const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as
    { balance: number } | undefined;
  const transactions = db
    .prepare(
      'SELECT id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50',
    )
    .all(userId) as WalletTx[];
  return { balance: row?.balance ?? 0, transactions };
}

/** MOD-027: Đối soát số dư hiện tại với tổng giao dịch topup/payment. */
export function reconcileWallet(
  db: Db,
  userId: number,
): { userId: number; balance: number; computedBalance: number; matched: boolean; txCount: number } {
  const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId) as
    { balance: number } | undefined;
  const agg = db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN kind = 'topup' THEN amount ELSE -amount END), 0) AS net, COUNT(*) AS cnt FROM wallet_transactions WHERE user_id = ?",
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
): { balance: number; transaction: WalletTx } {
  const amount = assertPositiveInt(rawAmount);
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'INSERT INTO wallets(user_id, balance, updated_at) VALUES (?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(userId, now);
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
        'INSERT INTO wallet_transactions(user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(userId, 'topup', amount, balance, String(note).slice(0, 200), now);
    const transaction = db
      .prepare(
        'SELECT id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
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
): { balance: number; transaction: WalletTx } {
  const amount = assertPositiveInt(rawAmount);
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'INSERT INTO wallets(user_id, balance, updated_at) VALUES (?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(userId, now);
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
        'INSERT INTO wallet_transactions(user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(userId, 'payment', amount, balance, String(note).slice(0, 200), now);
    const transaction = db
      .prepare(
        'SELECT id, user_id, kind, amount, balance_after, note, created_at FROM wallet_transactions WHERE id = ?',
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
  migrate: migrateWallet,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/wallet', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      res.json(getWalletState(db, s.actor));
    });

    app.get('/api/wallet/reconcile', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      res.json(reconcileWallet(db, s.actor));
    });

    app.post('/api/wallet/topup', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { amount, note } = (req.body ?? {}) as { amount?: unknown; note?: string };
        res.json(topupWallet(db, s.actor, amount, note ?? ''));
      } catch (err) {
        if (err instanceof WalletError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/wallet/pay', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { amount, note } = (req.body ?? {}) as { amount?: unknown; note?: string };
        res.json(payWithWallet(db, s.actor, amount, note ?? ''));
      } catch (err) {
        if (err instanceof WalletError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};
