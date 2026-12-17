import type express from 'express';
import type { Db } from '../tenant.ts';
import type { ModuleRouteDeps } from './wallet.ts';

/**
 * Commercial Toggleable Business Modules:
 * - `coupons`: Promo/voucher engine with single-use & usage-cap tracking
 * - `reviews`: Verified buyer product reviews & admin moderation queue
 * - `tickets`: Customer support tickets & attachment metadata
 * - `loyalty`: Points earning, league tier calculation & point-to-wallet redemption (MOD-024, depends on `wallet`)
 * - `webhooks`: Merchant order webhook subscriptions & delivery logs
 * - `notifications`: In-app alert center & unread badges
 *
 * Every table carries `tenant_id` and operates inside the isolated per-tenant SQLite database.
 */

export class ModuleBizError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ModuleBizError';
  }
}

function getUserRole(db: Db, userId: number): string | null {
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as
    { role: string } | undefined;
  return row?.role ?? null;
}

function requireAdmin(db: Db, actorId: number, action: string): void {
  const role = getUserRole(db, actorId);
  if (role !== 'admin' && role !== 'staff') {
    throw new ModuleBizError(403, `Forbidden: admin role required to ${action}.`);
  }
}

/* ============================================================================
 * 1. COUPONS MODULE (Promo & Voucher Engine)
 * ========================================================================== */

export const COUPONS_SCHEMA = `
CREATE TABLE IF NOT EXISTS promo_vouchers (
  code TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  value INTEGER NOT NULL CHECK (value > 0),
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS promo_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL REFERENCES promo_vouchers(code),
  user_id INTEGER NOT NULL,
  order_total INTEGER NOT NULL CHECK (order_total >= 0),
  discount_applied INTEGER NOT NULL CHECK (discount_applied >= 0),
  redeemed_at INTEGER NOT NULL,
  UNIQUE(code, user_id)
);
CREATE INDEX IF NOT EXISTS idx_promo_vouchers_tenant ON promo_vouchers(tenant_id, active);
`;

export function migrateCoupons(db: Db): void {
  db.exec(COUPONS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'coupons_v1',
    Date.now(),
  );
}

export function createVoucher(
  db: Db,
  actorId: number,
  input: { code: string; discountType?: 'fixed' | 'percent'; value: number; maxUses?: number },
  tenantId = '',
) {
  requireAdmin(db, actorId, 'create vouchers');
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) throw new ModuleBizError(400, 'Invalid voucher code.');
  const discountType = input.discountType ?? 'fixed';
  if (discountType !== 'fixed' && discountType !== 'percent') {
    throw new ModuleBizError(400, 'discountType must be fixed or percent.');
  }
  if (!Number.isInteger(input.value) || input.value <= 0) {
    throw new ModuleBizError(400, 'Voucher value must be a positive integer.');
  }
  if (discountType === 'percent' && input.value > 90) {
    throw new ModuleBizError(400, 'Percent voucher cannot exceed 90%.');
  }
  const maxUses = input.maxUses ?? 1;
  if (!Number.isInteger(maxUses) || maxUses <= 0) {
    throw new ModuleBizError(400, 'maxUses must be positive.');
  }
  db.prepare(
    'INSERT INTO promo_vouchers(code, tenant_id, discount_type, value, max_uses, used_count, active, created_at) VALUES (?, ?, ?, ?, ?, 0, 1, ?)',
  ).run(code, tenantId, discountType, input.value, maxUses, Date.now());
  return db.prepare('SELECT * FROM promo_vouchers WHERE code = ?').get(code);
}

export function applyVoucher(
  db: Db,
  userId: number,
  rawCode: string,
  orderTotal: number,
  tenantId = '',
): { code: string; discountApplied: number; finalTotal: number } {
  const code = rawCode.trim().toUpperCase();
  if (!Number.isInteger(orderTotal) || orderTotal < 0) {
    throw new ModuleBizError(400, 'Invalid orderTotal.');
  }
  return db.transaction(() => {
    const v = db.prepare('SELECT * FROM promo_vouchers WHERE code = ? AND active = 1').get(code) as
      | {
          code: string;
          discount_type: 'fixed' | 'percent';
          value: number;
          max_uses: number;
          used_count: number;
        }
      | undefined;
    if (!v) throw new ModuleBizError(404, 'Voucher not found or inactive.');
    if (v.used_count >= v.max_uses) throw new ModuleBizError(400, 'Voucher usage limit reached.');
    const already = db
      .prepare('SELECT 1 FROM promo_redemptions WHERE code = ? AND user_id = ?')
      .get(code, userId);
    if (already) throw new ModuleBizError(400, 'You have already redeemed this voucher.');

    const rawDiscount =
      v.discount_type === 'percent' ? Math.floor((orderTotal * v.value) / 100) : v.value;
    const discountApplied = Math.min(orderTotal, rawDiscount);
    const upd = db
      .prepare(
        'UPDATE promo_vouchers SET used_count = used_count + 1 WHERE code = ? AND used_count < max_uses',
      )
      .run(code);
    if (upd.changes === 0) throw new ModuleBizError(400, 'Voucher usage limit reached.');

    db.prepare(
      'INSERT INTO promo_redemptions(tenant_id, code, user_id, order_total, discount_applied, redeemed_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(tenantId, code, userId, orderTotal, discountApplied, Date.now());

    return { code, discountApplied, finalTotal: orderTotal - discountApplied };
  })();
}

export const couponsModule = {
  name: 'coupons',
  dependencies: [] as readonly string[],
  tables: ['promo_vouchers', 'promo_redemptions'] as readonly string[],
  graphqlFields: ['promoVouchers', 'myPromoRedemptions'] as readonly string[],
  navItem: { href: '/api/coupons', label: 'Vouchers', key: 'coupons' },
  migrate: migrateCoupons,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/coupons', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const vouchers = db
        .prepare(
          'SELECT code, discount_type, value, max_uses, used_count, active FROM promo_vouchers WHERE active = 1 ORDER BY created_at DESC',
        )
        .all();
      res.json({ vouchers });
    });

    app.post('/api/admin/coupons', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const body = (req.body ?? {}) as {
          code?: string;
          discountType?: 'fixed' | 'percent';
          value?: number;
          maxUses?: number;
        };
        res.status(201).json(
          createVoucher(
            db,
            s.actor,
            {
              code: body.code ?? '',
              discountType: body.discountType,
              value: Number(body.value),
              maxUses: body.maxUses ? Number(body.maxUses) : 1,
            },
            s.tenant ?? '',
          ),
        );
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/coupons/apply', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { code, orderTotal } = (req.body ?? {}) as { code?: string; orderTotal?: number };
        res.json(applyVoucher(db, s.actor, code ?? '', Number(orderTotal), s.tenant ?? ''));
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};

/* ============================================================================
 * 2. REVIEWS MODULE (Verified Buyer Reviews & Moderation)
 * ========================================================================== */

export const REVIEWS_SCHEMA = `
CREATE TABLE IF NOT EXISTS verified_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  product_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  verified_buyer INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  moderated_by INTEGER DEFAULT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_verified_reviews_prod ON verified_reviews(tenant_id, product_id, status);
`;

export function migrateReviews(db: Db): void {
  db.exec(REVIEWS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'reviews_v1',
    Date.now(),
  );
}

export function postVerifiedReview(
  db: Db,
  userId: number,
  input: { productId: number; rating: number; title?: string; body: string },
  tenantId = '',
) {
  if (!Number.isInteger(input.productId) || input.productId <= 0) {
    throw new ModuleBizError(400, 'Invalid productId.');
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new ModuleBizError(400, 'Rating must be between 1 and 5.');
  }
  const body = input.body.trim();
  if (body.length < 3) throw new ModuleBizError(400, 'Review body is too short.');

  let verifiedBuyer = 0;
  try {
    const purchased = db
      .prepare(
        `SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE o.user_id = ? AND oi.product_id = ? AND o.status != 'cancelled' LIMIT 1`,
      )
      .get(userId, input.productId);
    if (purchased) verifiedBuyer = 1;
  } catch {
    // Orders table may not exist in standalone unit tests
  }

  const info = db
    .prepare(
      `INSERT INTO verified_reviews(tenant_id, product_id, user_id, rating, title, body, verified_buyer, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    )
    .run(
      tenantId,
      input.productId,
      userId,
      input.rating,
      String(input.title ?? '')
        .trim()
        .slice(0, 120),
      body.slice(0, 1500),
      verifiedBuyer,
      Date.now(),
    );
  return db
    .prepare('SELECT * FROM verified_reviews WHERE id = ?')
    .get(Number(info.lastInsertRowid));
}

export function moderateReview(
  db: Db,
  actorId: number,
  reviewId: number,
  status: 'approved' | 'rejected',
) {
  requireAdmin(db, actorId, 'moderate reviews');
  if (status !== 'approved' && status !== 'rejected') {
    throw new ModuleBizError(400, 'Status must be approved or rejected.');
  }
  const upd = db
    .prepare('UPDATE verified_reviews SET status = ?, moderated_by = ? WHERE id = ?')
    .run(status, actorId, reviewId);
  if (upd.changes === 0) throw new ModuleBizError(404, 'Review not found.');
  return db.prepare('SELECT * FROM verified_reviews WHERE id = ?').get(reviewId);
}

export const reviewsModule = {
  name: 'reviews',
  dependencies: [] as readonly string[],
  tables: ['verified_reviews'] as readonly string[],
  graphqlFields: ['verifiedReviews', 'moderationQueue'] as readonly string[],
  navItem: { href: '/api/reviews', label: 'Reviews', key: 'reviews' },
  migrate: migrateReviews,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/reviews', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const productId = req.query.productId ? Number(req.query.productId) : undefined;
      const rows = productId
        ? db
            .prepare(
              "SELECT * FROM verified_reviews WHERE product_id = ? AND status = 'approved' ORDER BY id DESC LIMIT 50",
            )
            .all(productId)
        : db
            .prepare(
              "SELECT * FROM verified_reviews WHERE status = 'approved' ORDER BY id DESC LIMIT 50",
            )
            .all();
      res.json({ reviews: rows });
    });

    app.post('/api/reviews', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { productId, rating, title, body } = (req.body ?? {}) as {
          productId?: number;
          rating?: number;
          title?: string;
          body?: string;
        };
        res
          .status(201)
          .json(
            postVerifiedReview(
              db,
              s.actor,
              { productId: Number(productId), rating: Number(rating), title, body: body ?? '' },
              s.tenant ?? '',
            ),
          );
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.patch('/api/admin/reviews/:id/moderate', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { status } = (req.body ?? {}) as { status?: 'approved' | 'rejected' };
        res.json(
          moderateReview(db, s.actor, Number(req.params.id), status as 'approved' | 'rejected'),
        );
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};

/* ============================================================================
 * 3. TICKETS MODULE (Customer Support Tickets & Attachments)
 * ========================================================================== */

export const TICKETS_SCHEMA = `
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ticket_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id),
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0 AND size_bytes <= 2097152),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(tenant_id, user_id, status);
`;

export function migrateTickets(db: Db): void {
  db.exec(TICKETS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'tickets_v1',
    Date.now(),
  );
}

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'application/pdf',
  'text/plain',
]);

export function createSupportTicket(
  db: Db,
  userId: number,
  input: { subject: string; message: string; priority?: 'low' | 'normal' | 'high' },
  tenantId = '',
) {
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (subject.length < 3 || message.length < 5) {
    throw new ModuleBizError(400, 'Ticket subject and message are required.');
  }
  const priority = input.priority ?? 'normal';
  if (!['low', 'normal', 'high'].includes(priority)) {
    throw new ModuleBizError(400, 'Invalid priority.');
  }
  const now = Date.now();
  const info = db
    .prepare(
      "INSERT INTO support_tickets(tenant_id, user_id, subject, message, priority, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)",
    )
    .run(tenantId, userId, subject.slice(0, 160), message.slice(0, 2000), priority, now, now);
  return db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(Number(info.lastInsertRowid));
}

export function addTicketAttachment(
  db: Db,
  actorId: number,
  ticketId: number,
  input: { filename: string; mimeType: string; sizeBytes: number },
  tenantId = '',
) {
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticketId) as
    { id: number; user_id: number; tenant_id: string } | undefined;
  if (!ticket) throw new ModuleBizError(404, 'Ticket not found.');
  const role = getUserRole(db, actorId);
  if (ticket.user_id !== actorId && role !== 'admin' && role !== 'staff') {
    throw new ModuleBizError(403, 'Forbidden: cannot attach files to another user’s ticket.');
  }
  const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  if (!safeName || !ALLOWED_ATTACHMENT_MIMES.has(input.mimeType)) {
    throw new ModuleBizError(400, 'Unsupported attachment type or filename.');
  }
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > 2_097_152) {
    throw new ModuleBizError(400, 'Attachment exceeds 2 MiB limit.');
  }
  const info = db
    .prepare(
      'INSERT INTO ticket_attachments(tenant_id, ticket_id, filename, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(
      tenantId || ticket.tenant_id,
      ticketId,
      safeName,
      input.mimeType,
      input.sizeBytes,
      Date.now(),
    );
  return db
    .prepare('SELECT * FROM ticket_attachments WHERE id = ?')
    .get(Number(info.lastInsertRowid));
}

export const ticketsModule = {
  name: 'tickets',
  dependencies: [] as readonly string[],
  tables: ['support_tickets', 'ticket_attachments'] as readonly string[],
  graphqlFields: ['mySupportTickets', 'ticketAttachments'] as readonly string[],
  navItem: { href: '/api/tickets', label: 'Support', key: 'tickets' },
  migrate: migrateTickets,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/tickets', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const role = getUserRole(db, s.actor);
      const tickets =
        role === 'admin' || role === 'staff'
          ? db.prepare('SELECT * FROM support_tickets ORDER BY id DESC LIMIT 100').all()
          : db
              .prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY id DESC LIMIT 50')
              .all(s.actor);
      res.json({ tickets });
    });

    app.post('/api/tickets', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { subject, message, priority } = (req.body ?? {}) as {
          subject?: string;
          message?: string;
          priority?: 'low' | 'normal' | 'high';
        };
        res
          .status(201)
          .json(
            createSupportTicket(
              db,
              s.actor,
              { subject: subject ?? '', message: message ?? '', priority },
              s.tenant ?? '',
            ),
          );
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/tickets/:id/attachments', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { filename, mimeType, sizeBytes } = (req.body ?? {}) as {
          filename?: string;
          mimeType?: string;
          sizeBytes?: number;
        };
        res
          .status(201)
          .json(
            addTicketAttachment(
              db,
              s.actor,
              Number(req.params.id),
              { filename: filename ?? '', mimeType: mimeType ?? '', sizeBytes: Number(sizeBytes) },
              s.tenant ?? '',
            ),
          );
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};

/* ============================================================================
 * 4. LOYALTY MODULE (Points, Tiers & Wallet Redemption — MOD-024)
 * ========================================================================== */

export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Master';

export function computeLoyaltyTier(lifetimePoints: number): LoyaltyTier {
  if (lifetimePoints >= 50_000) return 'Master';
  if (lifetimePoints >= 20_000) return 'Diamond';
  if (lifetimePoints >= 10_000) return 'Platinum';
  if (lifetimePoints >= 4_000) return 'Gold';
  if (lifetimePoints >= 1_000) return 'Silver';
  return 'Bronze';
}

export const LOYALTY_SCHEMA = `
CREATE TABLE IF NOT EXISTS loyalty_accounts (
  user_id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  lifetime_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
  tier TEXT NOT NULL DEFAULT 'Bronze',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS loyalty_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('earn', 'redeem')),
  points INTEGER NOT NULL CHECK (points > 0),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_user ON loyalty_ledger(tenant_id, user_id, id DESC);
`;

export function migrateLoyalty(db: Db): void {
  db.exec(LOYALTY_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'loyalty_v1',
    Date.now(),
  );
}

/** MOD-024: Earn loyalty points from orders (1 point per 100 cents spent). */
export function earnLoyaltyPoints(
  db: Db,
  userId: number,
  points: number,
  note = '',
  tenantId = '',
): { points: number; lifetimePoints: number; tier: LoyaltyTier } {
  if (!Number.isInteger(points) || points <= 0) {
    throw new ModuleBizError(400, 'Points must be a positive integer.');
  }
  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      "INSERT INTO loyalty_accounts(user_id, tenant_id, points, lifetime_points, tier, updated_at) VALUES (?, ?, 0, 0, 'Bronze', ?) ON CONFLICT(user_id) DO NOTHING",
    ).run(userId, tenantId, now);
    db.prepare(
      'UPDATE loyalty_accounts SET points = points + ?, lifetime_points = lifetime_points + ?, updated_at = ? WHERE user_id = ?',
    ).run(points, points, now, userId);
    const acc = db
      .prepare('SELECT points, lifetime_points FROM loyalty_accounts WHERE user_id = ?')
      .get(userId) as { points: number; lifetime_points: number };
    const tier = computeLoyaltyTier(acc.lifetime_points);
    db.prepare('UPDATE loyalty_accounts SET tier = ? WHERE user_id = ?').run(tier, userId);
    db.prepare(
      "INSERT INTO loyalty_ledger(tenant_id, user_id, kind, points, note, created_at) VALUES (?, ?, 'earn', ?, ?, ?)",
    ).run(tenantId, userId, points, String(note).slice(0, 200), now);
    return { points: acc.points, lifetimePoints: acc.lifetime_points, tier };
  })();
}

/** MOD-024: Redeem loyalty points directly into wallet balance (1 point = 10 balance units). */
export function redeemLoyaltyPoints(
  db: Db,
  userId: number,
  pointsToRedeem: number,
  tenantId = '',
): { remainingPoints: number; creditedAmount: number; walletBalance: number } {
  if (!Number.isInteger(pointsToRedeem) || pointsToRedeem <= 0) {
    throw new ModuleBizError(400, 'pointsToRedeem must be a positive integer.');
  }
  const creditAmount = pointsToRedeem * 10;
  const now = Date.now();
  return db.transaction(() => {
    const upd = db
      .prepare(
        'UPDATE loyalty_accounts SET points = points - ?, updated_at = ? WHERE user_id = ? AND points >= ?',
      )
      .run(pointsToRedeem, now, userId, pointsToRedeem);
    if (upd.changes === 0) {
      throw new ModuleBizError(400, 'Insufficient loyalty points.');
    }
    db.prepare(
      "INSERT INTO loyalty_ledger(tenant_id, user_id, kind, points, note, created_at) VALUES (?, ?, 'redeem', ?, ?, ?)",
    ).run(tenantId, userId, pointsToRedeem, `Redeemed for ${creditAmount} wallet credit`, now);
    db.prepare(
      'INSERT INTO wallets(user_id, tenant_id, balance, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT(user_id) DO NOTHING',
    ).run(userId, tenantId, now);
    db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
      creditAmount,
      now,
      userId,
    );
    const { balance: walletBalance } = db
      .prepare('SELECT balance FROM wallets WHERE user_id = ?')
      .get(userId) as { balance: number };
    db.prepare(
      "INSERT INTO wallet_transactions(tenant_id, user_id, kind, amount, balance_after, note, created_at) VALUES (?, ?, 'topup', ?, ?, ?, ?)",
    ).run(
      tenantId,
      userId,
      creditAmount,
      walletBalance,
      `Loyalty redemption (${pointsToRedeem} pts)`,
      now,
    );
    const acc = db.prepare('SELECT points FROM loyalty_accounts WHERE user_id = ?').get(userId) as {
      points: number;
    };
    return {
      remainingPoints: acc.points,
      creditedAmount: creditAmount,
      walletBalance,
    };
  })();
}

export const loyaltyModule = {
  name: 'loyalty',
  dependencies: ['wallet'] as readonly string[],
  tables: ['loyalty_accounts', 'loyalty_ledger'] as readonly string[],
  graphqlFields: ['loyaltyAccount', 'loyaltyLedger'] as readonly string[],
  navItem: { href: '/api/loyalty', label: 'Rewards', key: 'loyalty' },
  migrate: migrateLoyalty,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/loyalty', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const acc = db
        .prepare('SELECT points, lifetime_points, tier FROM loyalty_accounts WHERE user_id = ?')
        .get(s.actor) as { points: number; lifetime_points: number; tier: LoyaltyTier } | undefined;
      const ledger = db
        .prepare('SELECT * FROM loyalty_ledger WHERE user_id = ? ORDER BY id DESC LIMIT 30')
        .all(s.actor);
      res.json({
        points: acc?.points ?? 0,
        lifetimePoints: acc?.lifetime_points ?? 0,
        tier: acc?.tier ?? 'Bronze',
        ledger,
      });
    });

    app.post('/api/loyalty/earn', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { points, note } = (req.body ?? {}) as { points?: number; note?: string };
        res.json(earnLoyaltyPoints(db, s.actor, Number(points), note ?? '', s.tenant ?? ''));
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/loyalty/redeem', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { points } = (req.body ?? {}) as { points?: number };
        res.json(redeemLoyaltyPoints(db, s.actor, Number(points), s.tenant ?? ''));
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};

/* ============================================================================
 * 5. WEBHOOKS MODULE (Merchant Order Webhook Notifications)
 * ========================================================================== */

export const WEBHOOKS_SCHEMA = `
CREATE TABLE IF NOT EXISTS merchant_webhooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  owner_user_id INTEGER NOT NULL,
  target_url TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'order.created',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS merchant_webhook_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  webhook_id INTEGER NOT NULL REFERENCES merchant_webhooks(id),
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'delivered', 'blocked')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_merchant_webhooks_tenant ON merchant_webhooks(tenant_id, owner_user_id);
`;

export function migrateWebhooks(db: Db): void {
  db.exec(WEBHOOKS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'webhooks_v1',
    Date.now(),
  );
}

export function isSafeWebhookTarget(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function registerMerchantWebhook(
  db: Db,
  actorId: number,
  targetUrl: string,
  eventType = 'order.created',
  tenantId = '',
) {
  requireAdmin(db, actorId, 'register merchant webhooks');
  if (!isSafeWebhookTarget(targetUrl)) {
    throw new ModuleBizError(400, 'Target URL must be a valid public HTTP(S) endpoint.');
  }
  const info = db
    .prepare(
      'INSERT INTO merchant_webhooks(tenant_id, owner_user_id, target_url, event_type, active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
    )
    .run(tenantId, actorId, targetUrl.slice(0, 300), eventType.slice(0, 64), Date.now());
  return db
    .prepare('SELECT * FROM merchant_webhooks WHERE id = ?')
    .get(Number(info.lastInsertRowid));
}

export function dispatchMerchantWebhookEvent(
  db: Db,
  eventType: string,
  payload: Record<string, unknown>,
  tenantId = '',
): number {
  const hooks = db
    .prepare('SELECT id, tenant_id FROM merchant_webhooks WHERE active = 1 AND event_type = ?')
    .all(eventType) as { id: number; tenant_id: string }[];
  const ins = db.prepare(
    "INSERT INTO merchant_webhook_deliveries(tenant_id, webhook_id, event_type, payload_json, status, created_at) VALUES (?, ?, ?, ?, 'delivered', ?)",
  );
  const now = Date.now();
  const body = JSON.stringify(payload);
  for (const h of hooks) {
    ins.run(tenantId || h.tenant_id, h.id, eventType, body, now);
  }
  return hooks.length;
}

export const webhooksModule = {
  name: 'webhooks',
  dependencies: [] as readonly string[],
  tables: ['merchant_webhooks', 'merchant_webhook_deliveries'] as readonly string[],
  graphqlFields: ['merchantWebhooks', 'webhookDeliveries'] as readonly string[],
  navItem: { href: '/api/merchant/webhooks', label: 'Merchant Hooks', key: 'merchant-webhooks' },
  migrate: migrateWebhooks,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/merchant/webhooks', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        requireAdmin(db, s.actor, 'view merchant webhooks');
        const hooks = db.prepare('SELECT * FROM merchant_webhooks ORDER BY id DESC').all();
        const deliveries = db
          .prepare('SELECT * FROM merchant_webhook_deliveries ORDER BY id DESC LIMIT 50')
          .all();
        res.json({ webhooks: hooks, deliveries });
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/merchant/webhooks', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { targetUrl, eventType } = (req.body ?? {}) as {
          targetUrl?: string;
          eventType?: string;
        };
        res
          .status(201)
          .json(
            registerMerchantWebhook(
              db,
              s.actor,
              targetUrl ?? '',
              eventType ?? 'order.created',
              s.tenant ?? '',
            ),
          );
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};

/* ============================================================================
 * 6. NOTIFICATIONS MODULE (In-App Alert Center)
 * ========================================================================== */

export const NOTIFICATIONS_SCHEMA = `
CREATE TABLE IF NOT EXISTS in_app_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'info' CHECK (kind IN ('info', 'success', 'warning')),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON in_app_notifications(tenant_id, user_id, is_read, id DESC);
`;

export function migrateNotifications(db: Db): void {
  db.exec(NOTIFICATIONS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'notifications_v1',
    Date.now(),
  );
}

export function pushNotification(
  db: Db,
  userId: number,
  input: { title: string; body?: string; kind?: 'info' | 'success' | 'warning' },
  tenantId = '',
) {
  const title = input.title.trim();
  if (!title) throw new ModuleBizError(400, 'Notification title is required.');
  const kind = input.kind ?? 'info';
  if (!['info', 'success', 'warning'].includes(kind)) {
    throw new ModuleBizError(400, 'Invalid notification kind.');
  }
  const info = db
    .prepare(
      'INSERT INTO in_app_notifications(tenant_id, user_id, kind, title, body, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    )
    .run(
      tenantId,
      userId,
      kind,
      title.slice(0, 140),
      String(input.body ?? '').slice(0, 500),
      Date.now(),
    );
  return db
    .prepare('SELECT * FROM in_app_notifications WHERE id = ?')
    .get(Number(info.lastInsertRowid));
}

export function markNotificationRead(db: Db, userId: number, notificationId: number) {
  const upd = db
    .prepare('UPDATE in_app_notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(notificationId, userId);
  if (upd.changes === 0) throw new ModuleBizError(404, 'Notification not found.');
  return db.prepare('SELECT * FROM in_app_notifications WHERE id = ?').get(notificationId);
}

export const notificationsModule = {
  name: 'notifications',
  dependencies: [] as readonly string[],
  tables: ['in_app_notifications'] as readonly string[],
  graphqlFields: ['notifications', 'unreadNotificationCount'] as readonly string[],
  navItem: { href: '/api/notifications', label: 'Alerts', key: 'notifications' },
  migrate: migrateNotifications,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/notifications', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const items = db
        .prepare('SELECT * FROM in_app_notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50')
        .all(s.actor);
      const { unread } = db
        .prepare(
          'SELECT COUNT(*) AS unread FROM in_app_notifications WHERE user_id = ? AND is_read = 0',
        )
        .get(s.actor) as { unread: number };
      res.json({ unread, notifications: items });
    });

    app.post('/api/notifications/:id/read', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(markNotificationRead(db, s.actor, Number(req.params.id)));
      } catch (err) {
        if (err instanceof ModuleBizError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};
