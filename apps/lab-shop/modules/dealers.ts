import type express from 'express';
import type { Db } from '../tenant.ts';
import { releasePaymentQuota, type ModuleRouteDeps } from './wallet.ts';

/**
 * MOD-039..MOD-046: B2B Dealer / Reseller & Credit Quota module.
 * Supports admin credit-limit provisioning with history, quota-enforced ordering,
 * dealer-isolated custom pricing, accounts receivable billing cycles, and quota release on payment.
 */

export class DealerError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DealerError';
  }
}

export interface DealerRow {
  id: number;
  tenant_id: string;
  user_id: number;
  company_name: string;
  credit_limit: number;
  used_quota: number;
  billing_cycle_days: number;
  updated_at: number;
}

export interface DealerInvoiceRow {
  id: number;
  tenant_id: string;
  dealer_id: number;
  amount: number;
  paid_amount: number;
  status: 'open' | 'paid';
  due_at: number;
  created_at: number;
}

export const DEALERS_SCHEMA = `
CREATE TABLE IF NOT EXISTS dealers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  credit_limit INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  used_quota INTEGER NOT NULL DEFAULT 0 CHECK (used_quota >= 0),
  billing_cycle_days INTEGER NOT NULL DEFAULT 30 CHECK (billing_cycle_days > 0),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS dealer_quota_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  dealer_id INTEGER NOT NULL REFERENCES dealers(id),
  previous_limit INTEGER NOT NULL,
  new_limit INTEGER NOT NULL,
  changed_by INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  changed_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS dealer_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  dealer_id INTEGER NOT NULL REFERENCES dealers(id),
  product_id INTEGER NOT NULL,
  custom_price INTEGER NOT NULL CHECK (custom_price >= 0),
  UNIQUE(dealer_id, product_id)
);
CREATE TABLE IF NOT EXISTS dealer_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  dealer_id INTEGER NOT NULL REFERENCES dealers(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  paid_amount INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  due_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dealers_tenant ON dealers(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_dealer_prices_dealer ON dealer_prices(tenant_id, dealer_id, product_id);
CREATE INDEX IF NOT EXISTS idx_dealer_invoices_dealer ON dealer_invoices(tenant_id, dealer_id, status);
`;

export function migrateDealers(db: Db): void {
  db.exec(DEALERS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'dealers_v1',
    Date.now(),
  );
}

function getUserRole(db: Db, userId: number): string | null {
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as
    { role: string } | undefined;
  return row?.role ?? null;
}

/** MOD-040: Admin grants or updates credit quota for a B2B dealer, recording history. */
export function grantDealerQuota(
  db: Db,
  adminId: number,
  dealerUserId: number,
  companyName: string,
  creditLimit: number,
  reason = '',
  billingCycleDays = 30,
  tenantId = '',
): { dealer: DealerRow; historyCount: number } {
  if (getUserRole(db, adminId) !== 'admin') {
    throw new DealerError(403, 'Only admins may grant or update dealer credit limits.');
  }
  if (!Number.isInteger(creditLimit) || creditLimit < 0) {
    throw new DealerError(400, 'creditLimit must be a non-negative integer.');
  }
  const now = Date.now();
  return db.transaction(() => {
    const existing = db.prepare('SELECT * FROM dealers WHERE user_id = ?').get(dealerUserId) as
      DealerRow | undefined;
    let dealerId: number;
    let prevLimit = 0;
    if (!existing) {
      const info = db
        .prepare(
          'INSERT INTO dealers(tenant_id, user_id, company_name, credit_limit, used_quota, billing_cycle_days, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
        )
        .run(
          tenantId,
          dealerUserId,
          companyName.trim() || `Dealer #${dealerUserId}`,
          creditLimit,
          billingCycleDays,
          now,
        );
      dealerId = Number(info.lastInsertRowid);
    } else {
      dealerId = existing.id;
      prevLimit = existing.credit_limit;
      db.prepare(
        'UPDATE dealers SET company_name = ?, credit_limit = ?, billing_cycle_days = ?, updated_at = ? WHERE id = ?',
      ).run(
        companyName.trim() || existing.company_name,
        creditLimit,
        billingCycleDays,
        now,
        dealerId,
      );
    }
    db.prepare(
      'INSERT INTO dealer_quota_history(tenant_id, dealer_id, previous_limit, new_limit, changed_by, reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(tenantId, dealerId, prevLimit, creditLimit, adminId, String(reason).slice(0, 200), now);

    const dealer = db.prepare('SELECT * FROM dealers WHERE id = ?').get(dealerId) as DealerRow;
    const { cnt } = db
      .prepare('SELECT COUNT(*) AS cnt FROM dealer_quota_history WHERE dealer_id = ?')
      .get(dealerId) as { cnt: number };
    return { dealer, historyCount: cnt };
  })();
}

/** MOD-042: Admin assigns dealer-specific SKU price. */
export function setDealerPrice(
  db: Db,
  adminId: number,
  dealerId: number,
  productId: number,
  customPrice: number,
  tenantId = '',
) {
  if (getUserRole(db, adminId) !== 'admin') {
    throw new DealerError(403, 'Only admins may set custom dealer prices.');
  }
  if (!Number.isInteger(customPrice) || customPrice < 0) {
    throw new DealerError(400, 'customPrice must be a non-negative integer.');
  }
  db.prepare(
    `INSERT INTO dealer_prices(tenant_id, dealer_id, product_id, custom_price) VALUES (?, ?, ?, ?)
     ON CONFLICT(dealer_id, product_id) DO UPDATE SET custom_price = excluded.custom_price`,
  ).run(tenantId, dealerId, productId, customPrice);
  return { dealerId, productId, customPrice };
}

/** MOD-042 / MOD-045: Dealer retrieves ONLY their own negotiated price list (never another dealer's). */
export function listDealerPricesForUser(db: Db, actorUserId: number, targetDealerId?: number) {
  const dealer = db.prepare('SELECT * FROM dealers WHERE user_id = ?').get(actorUserId) as
    DealerRow | undefined;
  const role = getUserRole(db, actorUserId);
  if (targetDealerId !== undefined) {
    if (role !== 'admin' && (!dealer || dealer.id !== targetDealerId)) {
      throw new DealerError(403, 'Forbidden: cannot view another dealer’s custom pricing.');
    }
    return db
      .prepare(
        'SELECT product_id, custom_price FROM dealer_prices WHERE dealer_id = ? ORDER BY product_id',
      )
      .all(targetDealerId) as { product_id: number; custom_price: number }[];
  }
  if (!dealer) throw new DealerError(404, 'Dealer profile not found.');
  return db
    .prepare(
      'SELECT product_id, custom_price FROM dealer_prices WHERE dealer_id = ? ORDER BY product_id',
    )
    .all(dealer.id) as { product_id: number; custom_price: number }[];
}

/** MOD-041: Place a B2B credit order within available quota; blocks orders exceeding limit. */
export function placeDealerOrder(
  db: Db,
  dealerUserId: number,
  amount: number,
  tenantId = '',
): { invoice: DealerInvoiceRow; availableQuota: number } {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new DealerError(400, 'Order amount must be a positive integer.');
  }
  const now = Date.now();
  return db.transaction(() => {
    const dealer = db.prepare('SELECT * FROM dealers WHERE user_id = ?').get(dealerUserId) as
      DealerRow | undefined;
    if (!dealer) throw new DealerError(404, 'Dealer profile not found.');
    const available = dealer.credit_limit - dealer.used_quota;
    if (amount > available) {
      throw new DealerError(
        400,
        `Order exceeds available credit quota (requested ${amount}, available ${available}).`,
      );
    }
    db.prepare('UPDATE dealers SET used_quota = used_quota + ?, updated_at = ? WHERE id = ?').run(
      amount,
      now,
      dealer.id,
    );
    const dueAt = now + dealer.billing_cycle_days * 86_400_000;
    const invInfo = db
      .prepare(
        "INSERT INTO dealer_invoices(tenant_id, dealer_id, amount, paid_amount, status, due_at, created_at) VALUES (?, ?, ?, 0, 'open', ?, ?)",
      )
      .run(tenantId || dealer.tenant_id, dealer.id, amount, dueAt, now);
    const invoice = db
      .prepare('SELECT * FROM dealer_invoices WHERE id = ?')
      .get(Number(invInfo.lastInsertRowid)) as DealerInvoiceRow;
    return { invoice, availableQuota: available - amount };
  })();
}

/** MOD-043 / MOD-044: Record invoice payment and release credit quota accurately. */
export function recordDealerPayment(
  db: Db,
  actorUserId: number,
  invoiceId: number,
  payAmount: number,
): { invoice: DealerInvoiceRow; dealer: DealerRow; availableQuota: number } {
  if (!Number.isInteger(payAmount) || payAmount <= 0) {
    throw new DealerError(400, 'Payment amount must be a positive integer.');
  }
  return db.transaction(() => {
    const inv = db.prepare('SELECT * FROM dealer_invoices WHERE id = ?').get(invoiceId) as
      DealerInvoiceRow | undefined;
    if (!inv) throw new DealerError(404, 'Invoice not found.');
    const dealer = db.prepare('SELECT * FROM dealers WHERE id = ?').get(inv.dealer_id) as DealerRow;
    const role = getUserRole(db, actorUserId);
    if (role !== 'admin' && dealer.user_id !== actorUserId) {
      throw new DealerError(403, 'Forbidden: cannot settle another dealer’s invoice.');
    }
    const remaining = inv.amount - inv.paid_amount;
    if (remaining <= 0) throw new DealerError(400, 'Invoice is already paid.');
    const applied = Math.min(remaining, payAmount);
    const nextPaid = inv.paid_amount + applied;
    const nextStatus = nextPaid >= inv.amount ? 'paid' : 'open';
    const nextUsed = releasePaymentQuota(dealer.used_quota, applied);

    db.prepare('UPDATE dealer_invoices SET paid_amount = ?, status = ? WHERE id = ?').run(
      nextPaid,
      nextStatus,
      invoiceId,
    );
    db.prepare('UPDATE dealers SET used_quota = ?, updated_at = ? WHERE id = ?').run(
      nextUsed,
      Date.now(),
      dealer.id,
    );

    const updatedInv = db
      .prepare('SELECT * FROM dealer_invoices WHERE id = ?')
      .get(invoiceId) as DealerInvoiceRow;
    const updatedDealer = db
      .prepare('SELECT * FROM dealers WHERE id = ?')
      .get(dealer.id) as DealerRow;
    return {
      invoice: updatedInv,
      dealer: updatedDealer,
      availableQuota: updatedDealer.credit_limit - updatedDealer.used_quota,
    };
  })();
}

/** MOD-043: Accounts receivable & billing cycle statement for a dealer. */
export function getDealerReceivablesReport(db: Db, actorUserId: number) {
  const dealer = db.prepare('SELECT * FROM dealers WHERE user_id = ?').get(actorUserId) as
    DealerRow | undefined;
  if (!dealer) throw new DealerError(404, 'Dealer profile not found.');
  const invoices = db
    .prepare('SELECT * FROM dealer_invoices WHERE dealer_id = ? ORDER BY id DESC')
    .all(dealer.id) as DealerInvoiceRow[];
  const openBalance = invoices.reduce((s, inv) => s + (inv.amount - inv.paid_amount), 0);
  return {
    dealerId: dealer.id,
    companyName: dealer.company_name,
    creditLimit: dealer.credit_limit,
    usedQuota: dealer.used_quota,
    availableQuota: dealer.credit_limit - dealer.used_quota,
    billingCycleDays: dealer.billing_cycle_days,
    openBalance,
    invoices,
  };
}

export const dealersModule = {
  name: 'dealers',
  dependencies: [] as readonly string[],
  tables: [
    'dealers',
    'dealer_quota_history',
    'dealer_prices',
    'dealer_invoices',
  ] as readonly string[],
  graphqlFields: ['dealerProfile', 'dealerPrices', 'dealerReceivables'] as readonly string[],
  navItem: { href: '/api/dealers/me/receivables', label: 'B2B Portal', key: 'dealers' },
  migrate: migrateDealers,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.post('/api/admin/dealers/:userId/quota', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { companyName, creditLimit, reason, billingCycleDays } = (req.body ?? {}) as {
          companyName?: string;
          creditLimit?: unknown;
          reason?: string;
          billingCycleDays?: unknown;
        };
        res.json(
          grantDealerQuota(
            db,
            s.actor,
            Number(req.params.userId),
            companyName ?? '',
            Number(creditLimit),
            reason ?? '',
            billingCycleDays ? Number(billingCycleDays) : 30,
            s.tenant ?? '',
          ),
        );
      } catch (err) {
        if (err instanceof DealerError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/dealers/me/prices', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const dealerId = req.query.dealerId ? Number(req.query.dealerId) : undefined;
        res.json({ prices: listDealerPricesForUser(db, s.actor, dealerId) });
      } catch (err) {
        if (err instanceof DealerError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/dealers/orders', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { amount } = (req.body ?? {}) as { amount?: unknown };
        res.status(201).json(placeDealerOrder(db, s.actor, Number(amount), s.tenant ?? ''));
      } catch (err) {
        if (err instanceof DealerError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/dealers/invoices/:id/pay', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { amount } = (req.body ?? {}) as { amount?: unknown };
        res.json(recordDealerPayment(db, s.actor, Number(req.params.id), Number(amount)));
      } catch (err) {
        if (err instanceof DealerError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/dealers/me/receivables', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(getDealerReceivablesReport(db, s.actor));
      } catch (err) {
        if (err instanceof DealerError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};
