import type express from 'express';
import type { Db } from '../tenant.ts';
import type { ModuleRouteDeps } from './wallet.ts';

/**
 * MOD-030..MOD-038: Multi-Vendor Storefront module (depends on `shop`).
 * Supports vendor registration & admin approval, single-vendor product assignment,
 * vendor owner RBAC, multi-vendor order splitting into sub-orders, and per-vendor revenue reports.
 */

export class VendorError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'VendorError';
  }
}

export interface VendorRow {
  id: number;
  tenant_id: string;
  owner_user_id: number;
  slug: string;
  name: string;
  status: 'active' | 'suspended';
  created_at: number;
}

export interface VendorSubOrderRow {
  id: number;
  tenant_id: string;
  parent_order_id: number;
  vendor_id: number;
  subtotal: number;
  status: string;
  created_at: number;
}

export const VENDORS_SCHEMA = `
CREATE TABLE IF NOT EXISTS vendors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  owner_user_id INTEGER NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS vendor_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  applicant_user_id INTEGER NOT NULL,
  store_slug TEXT NOT NULL,
  store_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by INTEGER DEFAULT NULL,
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER DEFAULT NULL
);
CREATE TABLE IF NOT EXISTS vendor_products (
  product_id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL DEFAULT '',
  vendor_id INTEGER NOT NULL REFERENCES vendors(id),
  assigned_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS vendor_sub_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  parent_order_id INTEGER NOT NULL,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vendors_tenant ON vendors(tenant_id, owner_user_id);
CREATE INDEX IF NOT EXISTS idx_vendor_products_vendor ON vendor_products(tenant_id, vendor_id);
CREATE INDEX IF NOT EXISTS idx_vendor_sub_orders_vendor ON vendor_sub_orders(tenant_id, vendor_id, parent_order_id);
`;

export function migrateVendors(db: Db): void {
  db.exec(VENDORS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'vendors_v1',
    Date.now(),
  );
}

function getUserRole(db: Db, userId: number): string | null {
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as
    { role: string } | undefined;
  return row?.role ?? null;
}

/** MOD-036: Submit a request to open a vendor storefront. */
export function applyForVendor(
  db: Db,
  userId: number,
  storeSlug: string,
  storeName: string,
  tenantId = '',
) {
  const slug = storeSlug.trim().toLowerCase();
  const name = storeName.trim();
  if (!/^[a-z0-9-]{2,48}$/.test(slug) || name.length < 2) {
    throw new VendorError(400, 'Invalid store slug or name.');
  }
  const now = Date.now();
  const info = db
    .prepare(
      `INSERT INTO vendor_applications(tenant_id, applicant_user_id, store_slug, store_name, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?)`,
    )
    .run(tenantId, userId, slug, name, now);
  return db
    .prepare('SELECT * FROM vendor_applications WHERE id = ?')
    .get(Number(info.lastInsertRowid));
}

/** MOD-036 / MOD-037: Admin-only review of vendor registration application. */
export function reviewVendorApplication(
  db: Db,
  adminId: number,
  applicationId: number,
  decision: 'approved' | 'rejected',
  tenantId = '',
): { application: unknown; vendor: VendorRow | null } {
  if (getUserRole(db, adminId) !== 'admin') {
    throw new VendorError(403, 'Only admins may approve or reject vendor applications.');
  }
  const app = db.prepare('SELECT * FROM vendor_applications WHERE id = ?').get(applicationId) as
    | {
        id: number;
        tenant_id: string;
        applicant_user_id: number;
        store_slug: string;
        store_name: string;
        status: string;
      }
    | undefined;
  if (!app) throw new VendorError(404, 'Application not found.');
  if (app.status !== 'pending') throw new VendorError(400, 'Application already reviewed.');

  const now = Date.now();
  return db.transaction(() => {
    db.prepare(
      'UPDATE vendor_applications SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?',
    ).run(decision, adminId, now, applicationId);

    let vendor: VendorRow | null = null;
    if (decision === 'approved') {
      const vInfo = db
        .prepare(
          "INSERT INTO vendors(tenant_id, owner_user_id, slug, name, status, created_at) VALUES (?, ?, ?, ?, 'active', ?)",
        )
        .run(tenantId || app.tenant_id, app.applicant_user_id, app.store_slug, app.store_name, now);
      db.prepare("UPDATE users SET role = 'merchant' WHERE id = ? AND role != 'admin'").run(
        app.applicant_user_id,
      );
      vendor = db
        .prepare('SELECT * FROM vendors WHERE id = ?')
        .get(Number(vInfo.lastInsertRowid)) as VendorRow;
    }
    const updatedApp = db
      .prepare('SELECT * FROM vendor_applications WHERE id = ?')
      .get(applicationId);
    return { application: updatedApp, vendor };
  })();
}

/** MOD-031: Assign a product to exactly one vendor storefront. */
export function assignProductToVendor(
  db: Db,
  actorId: number,
  vendorId: number,
  productId: number,
  tenantId = '',
): { productId: number; vendorId: number } {
  const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(vendorId) as
    VendorRow | undefined;
  if (!vendor) throw new VendorError(404, 'Vendor not found.');
  const role = getUserRole(db, actorId);
  if (role !== 'admin' && vendor.owner_user_id !== actorId) {
    throw new VendorError(403, 'Forbidden: only the vendor owner or admin may assign products.');
  }
  const existing = db
    .prepare('SELECT vendor_id FROM vendor_products WHERE product_id = ?')
    .get(productId) as { vendor_id: number } | undefined;
  if (existing && existing.vendor_id !== vendorId) {
    throw new VendorError(409, 'Product is already assigned to another vendor.');
  }
  db.prepare(
    'INSERT OR REPLACE INTO vendor_products(product_id, tenant_id, vendor_id, assigned_at) VALUES (?, ?, ?, ?)',
  ).run(productId, tenantId || vendor.tenant_id, vendorId, Date.now());
  return { productId, vendorId };
}

/** MOD-032 / MOD-033: Vendor owner edits ONLY products owned by their own storefront. */
export function updateVendorOwnedProduct(
  db: Db,
  actorId: number,
  productId: number,
  patch: { name?: string; price?: number; stock?: number },
) {
  const link = db
    .prepare(
      'SELECT vp.vendor_id, v.owner_user_id FROM vendor_products vp JOIN vendors v ON v.id = vp.vendor_id WHERE vp.product_id = ?',
    )
    .get(productId) as { vendor_id: number; owner_user_id: number } | undefined;
  if (!link) throw new VendorError(404, 'Product is not linked to any vendor.');
  const role = getUserRole(db, actorId);
  if (role !== 'admin' && link.owner_user_id !== actorId) {
    throw new VendorError(403, 'Forbidden: cannot modify another vendor’s product.');
  }
  const prod = db
    .prepare('SELECT id, name, price, stock FROM products WHERE id = ?')
    .get(productId) as { id: number; name: string; price: number; stock: number } | undefined;
  if (!prod) throw new VendorError(404, 'Product not found.');
  const nextName = patch.name?.trim() || prod.name;
  const nextPrice =
    typeof patch.price === 'number' && Number.isInteger(patch.price) && patch.price >= 0
      ? patch.price
      : prod.price;
  const nextStock =
    typeof patch.stock === 'number' && Number.isInteger(patch.stock) && patch.stock >= 0
      ? patch.stock
      : prod.stock;
  db.prepare('UPDATE products SET name = ?, price = ?, stock = ? WHERE id = ?').run(
    nextName,
    nextPrice,
    nextStock,
    productId,
  );
  return db.prepare('SELECT id, name, price, stock FROM products WHERE id = ?').get(productId);
}

/** MOD-034: Split a multi-vendor parent order into per-vendor sub-orders. */
export function splitOrderByVendor(
  db: Db,
  parentOrderId: number,
  tenantId = '',
): VendorSubOrderRow[] {
  const items = db
    .prepare(
      `SELECT oi.product_id, oi.qty, oi.unit_price, vp.vendor_id
       FROM order_items oi
       JOIN vendor_products vp ON vp.product_id = oi.product_id
       WHERE oi.order_id = ?`,
    )
    .all(parentOrderId) as {
    product_id: number;
    qty: number;
    unit_price: number;
    vendor_id: number;
  }[];
  if (items.length === 0) {
    throw new VendorError(400, 'No vendor-assigned items found for this order.');
  }
  const totals = new Map<number, number>();
  for (const item of items) {
    totals.set(item.vendor_id, (totals.get(item.vendor_id) ?? 0) + item.qty * item.unit_price);
  }
  const now = Date.now();
  return db.transaction(() => {
    db.prepare('DELETE FROM vendor_sub_orders WHERE parent_order_id = ?').run(parentOrderId);
    const ins = db.prepare(
      "INSERT INTO vendor_sub_orders(tenant_id, parent_order_id, vendor_id, subtotal, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)",
    );
    for (const [vendorId, subtotal] of totals.entries()) {
      ins.run(tenantId, parentOrderId, vendorId, subtotal, now);
    }
    return db
      .prepare('SELECT * FROM vendor_sub_orders WHERE parent_order_id = ? ORDER BY vendor_id ASC')
      .all(parentOrderId) as VendorSubOrderRow[];
  })();
}

/** MOD-035 / MOD-037: Vendor-scoped revenue report (strict owner or admin access). */
export function getVendorRevenueReport(
  db: Db,
  actorId: number,
  vendorId: number,
): { vendorId: number; subOrderCount: number; totalRevenue: number } {
  const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(vendorId) as
    VendorRow | undefined;
  if (!vendor) throw new VendorError(404, 'Vendor not found.');
  const role = getUserRole(db, actorId);
  if (role !== 'admin' && vendor.owner_user_id !== actorId) {
    throw new VendorError(403, 'Forbidden: cannot view another vendor’s revenue.');
  }
  const row = db
    .prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(subtotal), 0) AS total FROM vendor_sub_orders WHERE vendor_id = ? AND status != 'cancelled'",
    )
    .get(vendorId) as { cnt: number; total: number };
  return { vendorId, subOrderCount: row.cnt, totalRevenue: row.total };
}

export const vendorsModule = {
  name: 'vendors',
  dependencies: ['shop'] as readonly string[],
  tables: [
    'vendors',
    'vendor_applications',
    'vendor_products',
    'vendor_sub_orders',
  ] as readonly string[],
  graphqlFields: ['vendors', 'vendorSubOrders', 'vendorRevenue'] as readonly string[],
  navItem: { href: '/api/vendors/me', label: 'Vendors', key: 'vendors' },
  migrate: migrateVendors,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/vendors/me', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const vendor = db.prepare('SELECT * FROM vendors WHERE owner_user_id = ?').get(s.actor) as
        VendorRow | undefined;
      if (!vendor) return void res.status(404).json({ error: 'No vendor storefront found.' });
      const products = db
        .prepare(
          'SELECT p.id, p.name, p.price, p.stock FROM vendor_products vp JOIN products p ON p.id = vp.product_id WHERE vp.vendor_id = ?',
        )
        .all(vendor.id);
      const subOrders = db
        .prepare('SELECT * FROM vendor_sub_orders WHERE vendor_id = ? ORDER BY id DESC LIMIT 50')
        .all(vendor.id);
      res.json({ vendor, products, subOrders });
    });

    app.post('/api/vendors/apply', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { storeSlug, storeName } = (req.body ?? {}) as {
          storeSlug?: string;
          storeName?: string;
        };
        res
          .status(201)
          .json(applyForVendor(db, s.actor, storeSlug ?? '', storeName ?? '', s.tenant ?? ''));
      } catch (err) {
        if (err instanceof VendorError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/admin/vendors/applications/:id/review', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { decision } = (req.body ?? {}) as { decision?: 'approved' | 'rejected' };
        res.json(
          reviewVendorApplication(
            db,
            s.actor,
            Number(req.params.id),
            decision as 'approved' | 'rejected',
            s.tenant ?? '',
          ),
        );
      } catch (err) {
        if (err instanceof VendorError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.patch('/api/vendors/products/:productId', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(
          updateVendorOwnedProduct(
            db,
            s.actor,
            Number(req.params.productId),
            (req.body ?? {}) as { name?: string; price?: number; stock?: number },
          ),
        );
      } catch (err) {
        if (err instanceof VendorError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/vendors/:vendorId/revenue', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(getVendorRevenueReport(db, s.actor, Number(req.params.vendorId)));
      } catch (err) {
        if (err instanceof VendorError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};
