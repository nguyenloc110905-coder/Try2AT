/**
 * @module apps/lab-shop/tenant-repo
 *
 * Strict Multi-Tenant Repository Layer (`TEN-004`, `TEN-005`, `TEN-007`, `TEN-008`, `TEN-009`).
 *
 * Security invariants:
 * - Tenant ID MUST come from the authenticated `TenantContext` (AsyncLocalStorage bound to an
 *   HMAC-verified session cookie), NEVER from query/body/header parameters (`TEN-007`).
 * - Calling `TenantRepo.fromContext()` outside an active tenant context throws loudly (`TEN-009`).
 * - Every query binds `tenant_id = this.tenantId` in addition to operating on an isolated
 *   per-tenant SQLite database (double defense-in-depth).
 * - Profile updates enforce a strict field allowlist (`display`, `email`) to prevent mass
 *   assignment (`SHP-052`).
 * - GraphQL execution enforces resolver-level RBAC (`SHP-054`) and disables schema introspection
 *   by default (`SHP-055`).
 */
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  assertValidTenantId,
  requireTenantContext,
  type Db,
  type TenantContext,
} from './tenant.ts';

export class RepoError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'RepoError';
  }
}

/* -------------------------------------------------------------------------- */
/* Password Hashing (SHP-013 / SHP-014)                                       */
/* -------------------------------------------------------------------------- */

const SCRYPT_PREFIX = 'scrypt$';

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 32).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith(SCRYPT_PREFIX)) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const actual = scryptSync(plain, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
  // Legacy plaintext compatibility for deterministic lab demo seeds (e.g., alice/alice123).
  const a = Buffer.from(plain, 'utf8');
  const b = Buffer.from(stored, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/* -------------------------------------------------------------------------- */
/* Shop RBAC Matrix (SHP-016 / SHP-017)                                       */
/* -------------------------------------------------------------------------- */

export type ShopRole = 'guest' | 'buyer' | 'merchant' | 'admin';

export type ShopPermission =
  | 'catalog:read'
  | 'cart:write'
  | 'orders:read_own'
  | 'orders:create'
  | 'orders:cancel_own'
  | 'reviews:write'
  | 'profile:write_own'
  | 'uploads:write'
  | 'products:manage'
  | 'orders:manage_all'
  | 'users:manage'
  | 'coupons:manage'
  | 'reports:revenue'
  | 'admin:panel';

export const ROLE_PERMISSIONS: Readonly<Record<ShopRole, readonly ShopPermission[]>> = {
  guest: ['catalog:read'],
  buyer: [
    'catalog:read',
    'cart:write',
    'orders:read_own',
    'orders:create',
    'orders:cancel_own',
    'reviews:write',
    'profile:write_own',
    'uploads:write',
  ],
  merchant: [
    'catalog:read',
    'cart:write',
    'orders:read_own',
    'orders:create',
    'orders:cancel_own',
    'reviews:write',
    'profile:write_own',
    'uploads:write',
    'products:manage',
    'coupons:manage',
    'reports:revenue',
  ],
  admin: [
    'catalog:read',
    'cart:write',
    'orders:read_own',
    'orders:create',
    'orders:cancel_own',
    'reviews:write',
    'profile:write_own',
    'uploads:write',
    'products:manage',
    'orders:manage_all',
    'users:manage',
    'coupons:manage',
    'reports:revenue',
    'admin:panel',
  ],
};

export function normalizeShopRole(rawRole?: string | null): ShopRole {
  const r = String(rawRole ?? '')
    .trim()
    .toLowerCase();
  if (r === 'admin') return 'admin';
  if (r === 'merchant' || r === 'vendor' || r === 'staff') return 'merchant';
  if (r === 'buyer' || r === 'student' || r === 'customer' || r === 'user') return 'buyer';
  return 'guest';
}

export function hasShopPermission(role: string | null | undefined, perm: ShopPermission): boolean {
  const normalized = normalizeShopRole(role);
  return ROLE_PERMISSIONS[normalized].includes(perm);
}

/* -------------------------------------------------------------------------- */
/* Order State Machine (SHP-033 / SHP-034)                                    */
/* -------------------------------------------------------------------------- */

export const ORDER_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  pending: ['paid', 'cancelled'],
  paid: ['shipping', 'cancelled'],
  shipping: ['delivered'],
  delivered: [],
  cancelled: [],
};

/* -------------------------------------------------------------------------- */
/* Image Upload Validation (SHP-038..042 / TEN-017)                           */
/* -------------------------------------------------------------------------- */

export const MAX_UPLOAD_BYTES = 512 * 1024; // 512 KiB

export type AllowedImageMime = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

/**
 * SHP-039: Validate image type strictly by inspecting magic bytes (not file extension or header).
 */
export function detectImageMagicMime(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Row Types                                                                  */
/* -------------------------------------------------------------------------- */

export interface RepoUser {
  id: number;
  tenant_id: string;
  username: string;
  role: string;
  display: string;
  email: string;
  balance: number;
  api_key: string;
  locked: number;
}

export interface RepoProduct {
  id: number;
  tenant_id: string;
  category_id: number;
  slug: string | null;
  name: string;
  category: string;
  price: number;
  released: number;
  description: string;
  sku: string;
  stock: number;
  image_url: string;
  created_at: number;
  avg_rating?: number;
  review_count?: number;
}

export interface RepoReview {
  id: number;
  tenant_id: string;
  product_id: number;
  user_id: number | null;
  author: string;
  rating: number;
  body: string;
  image_file_id: number | null;
  created_at: number;
}

export interface RepoCartItem {
  product_id: number;
  name: string;
  category: string;
  price: number;
  qty: number;
  stock: number;
  subtotal: number;
}

export interface RepoOrderSummary {
  id: number;
  order_number: number;
  user_id: number;
  total: number;
  status: string;
  shipping_address: string;
  payment_method: string;
  coupon_code: string;
  discount_applied: number;
  created_at: number;
}

export interface RepoOrderItem {
  product_id: number;
  name: string;
  qty: number;
  unit_price: number;
}

export interface RepoOrderStatusHistory {
  id: number;
  order_id: number;
  from_status: string;
  to_status: string;
  changed_at: number;
}

export interface RepoCoupon {
  code: string;
  tenant_id: string;
  discount: number;
  discount_amount: number;
  single_use: number;
  used_count: number;
  active: number;
  created_at: number;
}

export interface RepoUploadedFile {
  id: number;
  tenant_id: string;
  owner_id: number;
  storage_key: string;
  filename: string;
  content_type: string;
  content_base64: string;
  size_bytes: number;
  is_private: number;
  created_at: number;
}

export interface ListProductsQuery {
  category?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'id';
  page?: number;
  pageSize?: number;
  includeHidden?: boolean;
}

export interface GraphQLResult {
  data?: Record<string, unknown>;
  errors?: { message: string; path?: string[] }[];
}

/* -------------------------------------------------------------------------- */
/* TenantRepo Implementation                                                  */
/* -------------------------------------------------------------------------- */

export class TenantRepo {
  readonly tenantId: string;
  private readonly db: Db;

  constructor(db: Db, tenantId: string) {
    this.tenantId = assertValidTenantId(tenantId);
    this.db = db;
  }

  /**
   * TEN-008 / TEN-009: Construct a repository bound to the active authenticated request's
   * AsyncLocalStorage tenant context. Throws loudly if no tenant context is active.
   */
  static fromContext(ctx?: TenantContext): TenantRepo {
    const active = ctx ?? requireTenantContext();
    return new TenantRepo(active.db, active.tenantId);
  }

  /* ------------------------------ Users & Auth ---------------------------- */

  getUserById(id: number): RepoUser | null {
    const row = this.db
      .prepare(
        `SELECT id, tenant_id, username, role, display, email, balance, api_key, locked
         FROM users
         WHERE tenant_id = ? AND id = ?`,
      )
      .get(this.tenantId, id) as RepoUser | undefined;
    return row ?? null;
  }

  findUserByUsername(username: string): (RepoUser & { password: string }) | null {
    const row = this.db
      .prepare(
        `SELECT id, tenant_id, username, password, role, display, email, balance, api_key, locked
         FROM users
         WHERE tenant_id = ? AND username = ?`,
      )
      .get(this.tenantId, username.trim()) as (RepoUser & { password: string }) | undefined;
    return row ?? null;
  }

  authenticateUser(username: string, password: string): RepoUser | null {
    const user = this.findUserByUsername(username);
    if (!user) return null;
    if (user.locked) {
      throw new RepoError(403, 'Account is locked. Contact an administrator.');
    }
    if (!verifyPassword(password, user.password)) return null;
    const { password: _pw, ...safe } = user;
    return safe;
  }

  registerUser(input: {
    username: string;
    password: string;
    display?: string;
    email?: string;
  }): RepoUser {
    const username = input.username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      throw new RepoError(400, 'Username must be 3-32 alphanumeric characters.');
    }
    if (typeof input.password !== 'string' || input.password.length < 6) {
      throw new RepoError(400, 'Password must be at least 6 characters.');
    }
    const existing = this.findUserByUsername(username);
    if (existing) {
      throw new RepoError(409, 'Username is already registered.');
    }
    const display = (input.display?.trim() || username).slice(0, 64);
    const email = (input.email?.trim() || `${username}@example.com`).slice(0, 120);
    const hashed = hashPassword(input.password);
    const maxRow = this.db.prepare('SELECT COALESCE(MAX(id), 100) AS mx FROM users').get() as {
      mx: number;
    };
    const nextId = maxRow.mx + 1;

    this.db
      .prepare(
        `INSERT INTO users(id, tenant_id, username, password, role, display, email, balance, locked)
         VALUES (?, ?, ?, ?, 'buyer', ?, ?, 10000, 0)`,
      )
      .run(nextId, this.tenantId, username, hashed, display, email);

    return this.getUserById(nextId)!;
  }

  /**
   * SHP-018 / SHP-052: Strictly allowlisted profile update (ONLY `display` and `email`).
   * Attempts to supply `role`, `balance`, `locked`, `tenant_id`, or `id` are rejected/ignored.
   */
  updateUserProfile(
    userId: number,
    rawPatch: Record<string, unknown>,
    opts: { rejectUnknownFields?: boolean } = {},
  ): RepoUser {
    const ALLOWED_PROFILE_FIELDS = new Set(['display', 'email']);
    if (opts.rejectUnknownFields) {
      for (const k of Object.keys(rawPatch)) {
        if (!ALLOWED_PROFILE_FIELDS.has(k)) {
          throw new RepoError(400, `Field "${k}" is not permitted on profile updates.`);
        }
      }
    }
    const existing = this.getUserById(userId);
    if (!existing) throw new RepoError(404, 'User not found.');

    const display =
      typeof rawPatch.display === 'string' && rawPatch.display.trim()
        ? rawPatch.display.trim().slice(0, 64)
        : existing.display;
    const email =
      typeof rawPatch.email === 'string' && rawPatch.email.trim()
        ? rawPatch.email.trim().slice(0, 120)
        : existing.email;

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new RepoError(400, 'Invalid email address.');
    }

    this.db
      .prepare('UPDATE users SET display = ?, email = ? WHERE tenant_id = ? AND id = ?')
      .run(display, email, this.tenantId, userId);

    return this.getUserById(userId)!;
  }

  changeUserPassword(userId: number, currentPassword: string, newPassword: string): void {
    const row = this.db
      .prepare('SELECT id, password FROM users WHERE tenant_id = ? AND id = ?')
      .get(this.tenantId, userId) as { id: number; password: string } | undefined;
    if (!row) throw new RepoError(404, 'User not found.');
    if (!verifyPassword(currentPassword, row.password)) {
      throw new RepoError(400, 'Current password is incorrect.');
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      throw new RepoError(400, 'New password must be at least 6 characters.');
    }
    const hashed = hashPassword(newPassword);
    this.db
      .prepare('UPDATE users SET password = ? WHERE tenant_id = ? AND id = ?')
      .run(hashed, this.tenantId, userId);
  }

  listUsers(): RepoUser[] {
    return this.db
      .prepare(
        `SELECT id, tenant_id, username, role, display, email, balance, api_key, locked
         FROM users
         WHERE tenant_id = ?
         ORDER BY id ASC`,
      )
      .all(this.tenantId) as RepoUser[];
  }

  adminUpdateUser(targetId: number, patch: { role?: string; locked?: boolean }): RepoUser {
    const existing = this.getUserById(targetId);
    if (!existing) throw new RepoError(404, 'User not found.');
    const role = patch.role !== undefined ? normalizeShopRole(patch.role) : existing.role;
    const locked = patch.locked !== undefined ? (patch.locked ? 1 : 0) : existing.locked;
    this.db
      .prepare('UPDATE users SET role = ?, locked = ? WHERE tenant_id = ? AND id = ?')
      .run(role, locked, this.tenantId, targetId);
    return this.getUserById(targetId)!;
  }

  /* ----------------------------- Products & Catalog ----------------------- */

  listCategories(): string[] {
    return (
      this.db
        .prepare(
          `SELECT DISTINCT category
           FROM products
           WHERE tenant_id = ? AND released = 1
           ORDER BY category ASC`,
        )
        .all(this.tenantId) as { category: string }[]
    ).map((r) => r.category);
  }

  listProducts(query: ListProductsQuery = {}): {
    items: RepoProduct[];
    categories: string[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  } {
    const clauses: string[] = ['p.tenant_id = ?'];
    const params: unknown[] = [this.tenantId];

    if (!query.includeHidden) {
      clauses.push('p.released = 1');
    }
    if (query.category && query.category.trim()) {
      clauses.push('p.category = ?');
      params.push(query.category.trim());
    }
    if (query.q && query.q.trim()) {
      const like = `%${query.q.trim()}%`;
      clauses.push('(p.name LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)');
      params.push(like, like, like);
    }
    if (
      typeof query.minPrice === 'number' &&
      Number.isFinite(query.minPrice) &&
      query.minPrice >= 0
    ) {
      clauses.push('p.price >= ?');
      params.push(Math.floor(query.minPrice));
    }
    if (
      typeof query.maxPrice === 'number' &&
      Number.isFinite(query.maxPrice) &&
      query.maxPrice >= 0
    ) {
      clauses.push('p.price <= ?');
      params.push(Math.floor(query.maxPrice));
    }

    const whereSql = `WHERE ${clauses.join(' AND ')}`;
    const orderMap: Record<string, string> = {
      newest: 'p.created_at DESC, p.id DESC',
      price_asc: 'p.price ASC, p.id ASC',
      price_desc: 'p.price DESC, p.id ASC',
      rating: 'avg_rating DESC, p.id ASC',
      id: 'p.id ASC',
    };
    const orderBy = orderMap[query.sort ?? 'id'] ?? 'p.id ASC';

    const page = Math.max(1, Math.floor(query.page ?? 1));
    const pageSize = Math.min(48, Math.max(1, Math.floor(query.pageSize ?? 12)));
    const offset = (page - 1) * pageSize;

    const { total } = this.db
      .prepare(`SELECT COUNT(*) AS total FROM products p ${whereSql}`)
      .get(...params) as { total: number };

    const items = this.db
      .prepare(
        `SELECT p.id, p.tenant_id, p.category_id, p.slug, p.name, p.category, p.price,
                p.released, p.description, p.sku, p.stock, p.image_url, p.created_at,
                COALESCE(r.avg_rating, 0) AS avg_rating,
                COALESCE(r.review_count, 0) AS review_count
         FROM products p
         LEFT JOIN (
           SELECT product_id, ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS review_count
           FROM reviews
           WHERE tenant_id = ?
           GROUP BY product_id
         ) r ON r.product_id = p.id
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`,
      )
      .all(this.tenantId, ...params, pageSize, offset) as RepoProduct[];

    return {
      items,
      categories: this.listCategories(),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  getProductById(id: number, opts: { includeHidden?: boolean } = {}): RepoProduct | null {
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = this.db
      .prepare(
        `SELECT p.id, p.tenant_id, p.category_id, p.slug, p.name, p.category, p.price,
                p.released, p.description, p.sku, p.stock, p.image_url, p.created_at,
                COALESCE(r.avg_rating, 0) AS avg_rating,
                COALESCE(r.review_count, 0) AS review_count
         FROM products p
         LEFT JOIN (
           SELECT product_id, ROUND(AVG(rating), 2) AS avg_rating, COUNT(*) AS review_count
           FROM reviews
           WHERE tenant_id = ?
           GROUP BY product_id
         ) r ON r.product_id = p.id
         WHERE p.tenant_id = ? AND p.id = ? ${opts.includeHidden ? '' : 'AND p.released = 1'}`,
      )
      .get(this.tenantId, this.tenantId, id) as RepoProduct | undefined;
    return row ?? null;
  }

  createProduct(input: {
    name: string;
    category?: string;
    price: number;
    stock?: number;
    description?: string;
    sku?: string;
    released?: boolean;
  }): RepoProduct {
    const name = input.name.trim().slice(0, 120);
    if (!name) throw new RepoError(400, 'Product name is required.');
    if (!Number.isInteger(input.price) || input.price < 0) {
      throw new RepoError(400, 'Price must be a non-negative integer (cents).');
    }
    const stock = input.stock ?? 10;
    if (!Number.isInteger(stock) || stock < 0) {
      throw new RepoError(400, 'Stock must be a non-negative integer.');
    }
    const category = (input.category?.trim() || 'general').slice(0, 48);
    const description = (input.description?.trim() || '').slice(0, 1000);
    const sku = (input.sku?.trim() || `SKU-${Date.now().toString(36).toUpperCase()}`).slice(0, 48);
    const released = input.released === false ? 0 : 1;
    const info = this.db
      .prepare(
        `INSERT INTO products(tenant_id, name, category, price, released, description, sku, stock, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        this.tenantId,
        name,
        category,
        input.price,
        released,
        description,
        sku,
        stock,
        Date.now(),
      );
    return this.getProductById(Number(info.lastInsertRowid), { includeHidden: true })!;
  }

  updateProduct(
    productId: number,
    patch: {
      name?: string;
      category?: string;
      price?: number;
      stock?: number;
      description?: string;
      released?: boolean;
    },
  ): RepoProduct {
    const existing = this.getProductById(productId, { includeHidden: true });
    if (!existing) throw new RepoError(404, 'Product not found.');
    const name = patch.name !== undefined ? patch.name.trim().slice(0, 120) : existing.name;
    const category =
      patch.category !== undefined ? patch.category.trim().slice(0, 48) : existing.category;
    const price = patch.price !== undefined ? patch.price : existing.price;
    const stock = patch.stock !== undefined ? patch.stock : existing.stock;
    const description =
      patch.description !== undefined
        ? patch.description.trim().slice(0, 1000)
        : existing.description;
    const released = patch.released !== undefined ? (patch.released ? 1 : 0) : existing.released;

    if (!name) throw new RepoError(400, 'Product name cannot be empty.');
    if (!Number.isInteger(price) || price < 0) {
      throw new RepoError(400, 'Price must be a non-negative integer.');
    }
    if (!Number.isInteger(stock) || stock < 0) {
      throw new RepoError(400, 'Stock must be a non-negative integer.');
    }

    this.db
      .prepare(
        `UPDATE products
         SET name = ?, category = ?, price = ?, stock = ?, description = ?, released = ?
         WHERE tenant_id = ? AND id = ?`,
      )
      .run(name, category, price, stock, description, released, this.tenantId, productId);
    return this.getProductById(productId, { includeHidden: true })!;
  }

  /* ----------------------------- Reviews (SHP-035..037) ------------------- */

  listProductReviews(productId: number): {
    average: number;
    count: number;
    reviews: RepoReview[];
  } {
    const reviews = this.db
      .prepare(
        `SELECT id, tenant_id, product_id, user_id, author, rating, body, image_file_id, created_at
         FROM reviews
         WHERE tenant_id = ? AND product_id = ?
         ORDER BY id DESC`,
      )
      .all(this.tenantId, productId) as RepoReview[];
    const count = reviews.length;
    const average =
      count > 0
        ? Math.round((reviews.reduce((sum, r) => sum + (r.rating || 5), 0) / count) * 100) / 100
        : 0;
    return { average, count, reviews };
  }

  createReview(
    productId: number,
    input: {
      userId?: number | null;
      author: string;
      rating?: number;
      body: string;
      imageFileId?: number | null;
    },
  ): RepoReview {
    const prod = this.getProductById(productId);
    if (!prod) throw new RepoError(404, 'Product not found.');
    const body = input.body.trim().slice(0, 1000);
    if (!body) throw new RepoError(400, 'Review text is required.');
    const author = (input.author.trim() || 'Anonymous').slice(0, 60);
    const rating = input.rating ?? 5;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new RepoError(400, 'Rating must be an integer between 1 and 5.');
    }
    const info = this.db
      .prepare(
        `INSERT INTO reviews(tenant_id, product_id, user_id, author, rating, body, image_file_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        this.tenantId,
        productId,
        input.userId ?? null,
        author,
        rating,
        body,
        input.imageFileId ?? null,
        Date.now(),
      );
    return this.db
      .prepare(
        `SELECT id, tenant_id, product_id, user_id, author, rating, body, image_file_id, created_at
         FROM reviews WHERE tenant_id = ? AND id = ?`,
      )
      .get(this.tenantId, Number(info.lastInsertRowid)) as RepoReview;
  }

  updateReview(
    reviewId: number,
    userId: number,
    patch: { rating?: number; body?: string },
  ): RepoReview {
    const existing = this.db
      .prepare(
        `SELECT id, tenant_id, product_id, user_id, author, rating, body, image_file_id, created_at
         FROM reviews WHERE tenant_id = ? AND id = ?`,
      )
      .get(this.tenantId, reviewId) as RepoReview | undefined;
    if (!existing) throw new RepoError(404, 'Review not found.');
    if (existing.user_id !== userId) {
      throw new RepoError(403, 'You can only edit your own reviews.');
    }
    const rating = patch.rating ?? existing.rating;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new RepoError(400, 'Rating must be an integer between 1 and 5.');
    }
    const body = patch.body !== undefined ? patch.body.trim().slice(0, 1000) : existing.body;
    if (!body) throw new RepoError(400, 'Review text is required.');
    this.db
      .prepare('UPDATE reviews SET rating = ?, body = ? WHERE tenant_id = ? AND id = ?')
      .run(rating, body, this.tenantId, reviewId);
    return this.db
      .prepare(
        `SELECT id, tenant_id, product_id, user_id, author, rating, body, image_file_id, created_at
         FROM reviews WHERE tenant_id = ? AND id = ?`,
      )
      .get(this.tenantId, reviewId) as RepoReview;
  }

  deleteReview(reviewId: number, userId: number, isAdmin = false): void {
    const existing = this.db
      .prepare('SELECT id, user_id FROM reviews WHERE tenant_id = ? AND id = ?')
      .get(this.tenantId, reviewId) as { id: number; user_id: number | null } | undefined;
    if (!existing) throw new RepoError(404, 'Review not found.');
    if (!isAdmin && existing.user_id !== userId) {
      throw new RepoError(403, 'You can only delete your own reviews.');
    }
    this.db
      .prepare('DELETE FROM reviews WHERE tenant_id = ? AND id = ?')
      .run(this.tenantId, reviewId);
  }

  /* ----------------------------- Shopping Cart (SHP-023..025) ------------- */

  getCart(userId: number): { items: RepoCartItem[]; itemCount: number; total: number } {
    const rows = this.db
      .prepare(
        `SELECT ci.product_id, p.name, p.category, p.price, ci.qty, p.stock
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id AND p.tenant_id = ci.tenant_id
         WHERE ci.tenant_id = ? AND ci.user_id = ?
         ORDER BY ci.product_id ASC`,
      )
      .all(this.tenantId, userId) as Omit<RepoCartItem, 'subtotal'>[];
    const items = rows.map((r) => ({ ...r, subtotal: r.price * r.qty }));
    const total = items.reduce((s, it) => s + it.subtotal, 0);
    const itemCount = items.reduce((s, it) => s + it.qty, 0);
    return { items, itemCount, total };
  }

  addToCart(
    userId: number,
    productId: number,
    qty: number,
  ): { items: RepoCartItem[]; itemCount: number; total: number } {
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new RepoError(400, 'Invalid product ID.');
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new RepoError(400, 'Quantity must be a positive integer.');
    }
    const prod = this.getProductById(productId);
    if (!prod) throw new RepoError(404, 'Product not found.');
    const existing = this.db
      .prepare('SELECT qty FROM cart_items WHERE tenant_id = ? AND user_id = ? AND product_id = ?')
      .get(this.tenantId, userId, productId) as { qty: number } | undefined;
    const nextQty = (existing?.qty ?? 0) + qty;
    if (nextQty > prod.stock) {
      throw new RepoError(400, `Insufficient stock: only ${prod.stock} available.`);
    }
    this.db
      .prepare(
        `INSERT INTO cart_items(tenant_id, user_id, product_id, qty, unit_price)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, product_id) DO UPDATE SET qty = excluded.qty, unit_price = excluded.unit_price`,
      )
      .run(this.tenantId, userId, productId, nextQty, prod.price);
    return this.getCart(userId);
  }

  updateCartQty(
    userId: number,
    productId: number,
    qty: number,
  ): { items: RepoCartItem[]; itemCount: number; total: number } {
    if (!Number.isInteger(qty) || qty < 0) {
      throw new RepoError(400, 'Quantity must be a non-negative integer.');
    }
    if (qty === 0) {
      return this.removeCartItem(userId, productId);
    }
    const prod = this.getProductById(productId);
    if (!prod) throw new RepoError(404, 'Product not found.');
    if (qty > prod.stock) {
      throw new RepoError(400, `Insufficient stock: only ${prod.stock} available.`);
    }
    const res = this.db
      .prepare(
        'UPDATE cart_items SET qty = ?, unit_price = ? WHERE tenant_id = ? AND user_id = ? AND product_id = ?',
      )
      .run(qty, prod.price, this.tenantId, userId, productId);
    if (res.changes === 0) throw new RepoError(404, 'Item not in cart.');
    return this.getCart(userId);
  }

  removeCartItem(
    userId: number,
    productId: number,
  ): { items: RepoCartItem[]; itemCount: number; total: number } {
    this.db
      .prepare('DELETE FROM cart_items WHERE tenant_id = ? AND user_id = ? AND product_id = ?')
      .run(this.tenantId, userId, productId);
    return this.getCart(userId);
  }

  clearCart(userId: number): void {
    this.db
      .prepare('DELETE FROM cart_items WHERE tenant_id = ? AND user_id = ?')
      .run(this.tenantId, userId);
  }

  /* ----------------------------- Coupons (SHP-029..030 / SHP-047) --------- */

  listCoupons(): RepoCoupon[] {
    return this.db
      .prepare(
        `SELECT code, tenant_id, discount, discount_amount, single_use, used_count, active, created_at
         FROM coupons WHERE tenant_id = ? ORDER BY code ASC`,
      )
      .all(this.tenantId) as RepoCoupon[];
  }

  createCoupon(input: {
    code: string;
    discountPercent?: number;
    discountAmount?: number;
    singleUse?: boolean;
  }): RepoCoupon {
    const code = input.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,32}$/.test(code)) {
      throw new RepoError(400, 'Coupon code must be 2-32 alphanumeric characters.');
    }
    const pct = input.discountPercent ?? 0;
    const amt = input.discountAmount ?? 0;
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
      throw new RepoError(400, 'Discount percentage must be 0..100.');
    }
    if (!Number.isInteger(amt) || amt < 0) {
      throw new RepoError(400, 'Discount amount must be a non-negative integer.');
    }
    if (pct === 0 && amt === 0) {
      throw new RepoError(400, 'Coupon must specify either a percentage or fixed amount.');
    }
    const singleUse = input.singleUse === false ? 0 : 1;
    const existing = this.db
      .prepare('SELECT 1 FROM coupons WHERE tenant_id = ? AND code = ?')
      .get(this.tenantId, code);
    if (existing) throw new RepoError(409, 'Coupon code already exists.');

    this.db
      .prepare(
        `INSERT INTO coupons(code, tenant_id, discount, discount_amount, single_use, used_count, active, created_at)
         VALUES (?, ?, ?, ?, ?, 0, 1, ?)`,
      )
      .run(code, this.tenantId, pct, amt, singleUse, Date.now());

    return this.db
      .prepare(
        `SELECT code, tenant_id, discount, discount_amount, single_use, used_count, active, created_at
         FROM coupons WHERE tenant_id = ? AND code = ?`,
      )
      .get(this.tenantId, code) as RepoCoupon;
  }

  updateCoupon(
    rawCode: string,
    patch: {
      discountPercent?: number;
      discountAmount?: number;
      singleUse?: boolean;
      active?: boolean;
    },
  ): RepoCoupon {
    const code = rawCode.trim().toUpperCase();
    const existing = this.db
      .prepare(
        `SELECT code, tenant_id, discount, discount_amount, single_use, used_count, active, created_at
         FROM coupons WHERE tenant_id = ? AND code = ?`,
      )
      .get(this.tenantId, code) as RepoCoupon | undefined;
    if (!existing) throw new RepoError(404, 'Coupon not found.');

    const pct = patch.discountPercent ?? existing.discount;
    const amt = patch.discountAmount ?? existing.discount_amount;
    const singleUse =
      patch.singleUse !== undefined ? (patch.singleUse ? 1 : 0) : existing.single_use;
    const active = patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active;

    this.db
      .prepare(
        `UPDATE coupons SET discount = ?, discount_amount = ?, single_use = ?, active = ?
         WHERE tenant_id = ? AND code = ?`,
      )
      .run(pct, amt, singleUse, active, this.tenantId, code);

    return this.db
      .prepare(
        `SELECT code, tenant_id, discount, discount_amount, single_use, used_count, active, created_at
         FROM coupons WHERE tenant_id = ? AND code = ?`,
      )
      .get(this.tenantId, code) as RepoCoupon;
  }

  previewCoupon(
    rawCode: string,
    subtotal: number,
    userId?: number,
  ): { code: string; discount: number; finalTotal: number } {
    const code = rawCode.trim().toUpperCase();
    const c = this.db
      .prepare(
        `SELECT code, discount, discount_amount, single_use, used_count, active
         FROM coupons WHERE tenant_id = ? AND code = ?`,
      )
      .get(this.tenantId, code) as
      | {
          code: string;
          discount: number;
          discount_amount: number;
          single_use: number;
          used_count: number;
          active: number;
        }
      | undefined;
    if (!c || !c.active) throw new RepoError(404, 'Invalid or inactive coupon code.');
    if (c.single_use && c.used_count > 0) {
      throw new RepoError(400, 'Coupon has already been redeemed.');
    }
    if (userId !== undefined) {
      const dup = this.db
        .prepare(
          'SELECT 1 FROM coupon_redemptions WHERE tenant_id = ? AND code = ? AND user_id = ?',
        )
        .get(this.tenantId, code, userId);
      if (dup) throw new RepoError(400, 'You have already used this coupon.');
    }
    const pctOff = c.discount > 0 ? Math.floor((subtotal * c.discount) / 100) : 0;
    const rawDiscount = Math.max(pctOff, c.discount_amount);
    const discount = Math.min(subtotal, Math.max(0, rawDiscount));
    return { code: c.code, discount, finalTotal: Math.max(0, subtotal - discount) };
  }

  /* ----------------------------- Orders & Checkout (SHP-026..034) --------- */

  checkoutOrder(
    userId: number,
    input: { address: string; paymentMethod: string; couponCode?: string },
  ): {
    orderId: number;
    orderNumber: number;
    subtotal: number;
    discount: number;
    total: number;
    status: string;
  } {
    const address = input.address.trim();
    if (address.length < 5) {
      throw new RepoError(400, 'Shipping address must be at least 5 characters.');
    }
    const validMethods = new Set(['cod', 'mock_card', 'wallet']);
    const method = input.paymentMethod.trim();
    if (!validMethods.has(method)) {
      throw new RepoError(400, 'Invalid payment method.');
    }

    return this.db.transaction(() => {
      const cart = this.getCart(userId);
      if (cart.items.length === 0) {
        throw new RepoError(400, 'Your shopping cart is empty.');
      }

      // Check and decrement stock atomically (never negative: SHP-028)
      for (const item of cart.items) {
        const upd = this.db
          .prepare(
            'UPDATE products SET stock = stock - ? WHERE tenant_id = ? AND id = ? AND stock >= ?',
          )
          .run(item.qty, this.tenantId, item.product_id, item.qty);
        if (upd.changes === 0) {
          throw new RepoError(400, `Insufficient stock for "${item.name}".`);
        }
      }

      let couponCode = '';
      let discount = 0;
      if (input.couponCode && input.couponCode.trim()) {
        const preview = this.previewCoupon(input.couponCode, cart.total, userId);
        couponCode = preview.code;
        discount = preview.discount;
      }

      const finalTotal = Math.max(0, cart.total - discount);
      const status = method === 'cod' ? 'pending' : 'paid';
      const now = Date.now();

      // TEN-014: Per-tenant sequential order number starting at 1
      const numRow = this.db
        .prepare('SELECT COALESCE(MAX(order_number), 0) AS mx FROM orders WHERE tenant_id = ?')
        .get(this.tenantId) as { mx: number };
      const orderNumber = numRow.mx + 1;

      const orderRes = this.db
        .prepare(
          `INSERT INTO orders(
             tenant_id, order_number, user_id, total, status, note_kind, note,
             shipping_address, payment_method, coupon_code, discount_applied, created_at
           )
           VALUES (?, ?, ?, ?, ?, 'text', ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          this.tenantId,
          orderNumber,
          userId,
          finalTotal,
          status,
          `Order #${orderNumber} via ${method}`,
          address,
          method,
          couponCode,
          discount,
          now,
        );
      const orderId = Number(orderRes.lastInsertRowid);

      if (couponCode) {
        const cUpd = this.db
          .prepare(
            `UPDATE coupons
             SET used_count = used_count + 1, redeemed = CASE WHEN single_use = 1 THEN 1 ELSE redeemed END, redeemed_by = ?
             WHERE tenant_id = ? AND code = ? AND active = 1 AND (single_use = 0 OR used_count = 0)`,
          )
          .run(userId, this.tenantId, couponCode);
        if (cUpd.changes === 0) {
          throw new RepoError(400, 'Coupon has already been redeemed.');
        }
        this.db
          .prepare(
            `INSERT INTO coupon_redemptions(tenant_id, code, user_id, order_id, redeemed_at)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .run(this.tenantId, couponCode, userId, orderId, now);
      }

      const insItem = this.db.prepare(
        `INSERT INTO order_items(tenant_id, order_id, product_id, qty, unit_price)
         VALUES (?, ?, ?, ?, ?)`,
      );
      for (const item of cart.items) {
        insItem.run(this.tenantId, orderId, item.product_id, item.qty, item.price);
      }

      this.db
        .prepare(
          `INSERT INTO order_status_history(tenant_id, order_id, from_status, to_status, changed_at)
           VALUES (?, ?, '', ?, ?)`,
        )
        .run(this.tenantId, orderId, status, now);

      this.clearCart(userId);
      return { orderId, orderNumber, subtotal: cart.total, discount, total: finalTotal, status };
    })();
  }

  listOrdersForUser(
    userId: number,
    opts: { page?: number; pageSize?: number } = {},
  ): {
    orders: RepoOrderSummary[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  } {
    const page = Math.max(1, Math.floor(opts.page ?? 1));
    const pageSize = Math.min(50, Math.max(1, Math.floor(opts.pageSize ?? 10)));
    const offset = (page - 1) * pageSize;

    const { total } = this.db
      .prepare('SELECT COUNT(*) AS total FROM orders WHERE tenant_id = ? AND user_id = ?')
      .get(this.tenantId, userId) as { total: number };

    const orders = this.db
      .prepare(
        `SELECT id, order_number, user_id, total, status, shipping_address, payment_method,
                coupon_code, discount_applied, created_at
         FROM orders
         WHERE tenant_id = ? AND user_id = ?
         ORDER BY id DESC
         LIMIT ? OFFSET ?`,
      )
      .all(this.tenantId, userId, pageSize, offset) as RepoOrderSummary[];

    return {
      orders,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  getOrderDetail(
    orderId: number,
    userId: number,
    opts: { isAdmin?: boolean } = {},
  ): {
    order: RepoOrderSummary & { customer: string; note_kind: string | null; note: string | null };
    items: RepoOrderItem[];
    history: RepoOrderStatusHistory[];
  } | null {
    const sql = opts.isAdmin
      ? `SELECT o.id, o.order_number, o.user_id, o.total, o.status, o.shipping_address,
                o.payment_method, o.coupon_code, o.discount_applied, o.created_at,
                o.note_kind, o.note, COALESCE(u.display, 'Customer') AS customer
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id AND u.tenant_id = o.tenant_id
         WHERE o.tenant_id = ? AND o.id = ?`
      : `SELECT o.id, o.order_number, o.user_id, o.total, o.status, o.shipping_address,
                o.payment_method, o.coupon_code, o.discount_applied, o.created_at,
                o.note_kind, o.note, COALESCE(u.display, 'Customer') AS customer
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id AND u.tenant_id = o.tenant_id
         WHERE o.tenant_id = ? AND o.id = ? AND o.user_id = ?`;

    const order = (
      opts.isAdmin
        ? this.db.prepare(sql).get(this.tenantId, orderId)
        : this.db.prepare(sql).get(this.tenantId, orderId, userId)
    ) as
      | (RepoOrderSummary & { customer: string; note_kind: string | null; note: string | null })
      | undefined;

    if (!order) return null;

    const items = this.db
      .prepare(
        `SELECT oi.product_id, COALESCE(p.name, 'Product #' || oi.product_id) AS name, oi.qty, oi.unit_price
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id AND p.tenant_id = oi.tenant_id
         WHERE oi.tenant_id = ? AND oi.order_id = ?
         ORDER BY oi.id ASC`,
      )
      .all(this.tenantId, orderId) as RepoOrderItem[];

    const history = this.db
      .prepare(
        `SELECT id, order_id, from_status, to_status, changed_at
         FROM order_status_history
         WHERE tenant_id = ? AND order_id = ?
         ORDER BY id ASC`,
      )
      .all(this.tenantId, orderId) as RepoOrderStatusHistory[];

    return { order, items, history };
  }

  listAllOrders(
    opts: { status?: string; limit?: number } = {},
  ): (RepoOrderSummary & { customer: string })[] {
    const limit = Math.min(200, Math.max(1, opts.limit ?? 100));
    if (opts.status && opts.status.trim()) {
      return this.db
        .prepare(
          `SELECT o.id, o.order_number, o.user_id, o.total, o.status, o.shipping_address,
                  o.payment_method, o.coupon_code, o.discount_applied, o.created_at,
                  COALESCE(u.display, 'Customer') AS customer
           FROM orders o
           LEFT JOIN users u ON u.id = o.user_id AND u.tenant_id = o.tenant_id
           WHERE o.tenant_id = ? AND o.status = ?
           ORDER BY o.id DESC LIMIT ?`,
        )
        .all(this.tenantId, opts.status.trim(), limit) as (RepoOrderSummary & {
        customer: string;
      })[];
    }
    return this.db
      .prepare(
        `SELECT o.id, o.order_number, o.user_id, o.total, o.status, o.shipping_address,
                o.payment_method, o.coupon_code, o.discount_applied, o.created_at,
                COALESCE(u.display, 'Customer') AS customer
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id AND u.tenant_id = o.tenant_id
         WHERE o.tenant_id = ?
         ORDER BY o.id DESC LIMIT ?`,
      )
      .all(this.tenantId, limit) as (RepoOrderSummary & { customer: string })[];
  }

  transitionOrderStatus(orderId: number, nextStatus: string): { orderId: number; status: string } {
    const order = this.db
      .prepare('SELECT id, status FROM orders WHERE tenant_id = ? AND id = ?')
      .get(this.tenantId, orderId) as { id: number; status: string } | undefined;
    if (!order) throw new RepoError(404, 'Order not found.');
    const allowed = ORDER_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new RepoError(
        400,
        `Cannot transition order from "${order.status}" to "${nextStatus}".`,
      );
    }
    const now = Date.now();
    this.db.transaction(() => {
      this.db
        .prepare('UPDATE orders SET status = ? WHERE tenant_id = ? AND id = ?')
        .run(nextStatus, this.tenantId, orderId);
      this.db
        .prepare(
          `INSERT INTO order_status_history(tenant_id, order_id, from_status, to_status, changed_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(this.tenantId, orderId, order.status, nextStatus, now);
    })();
    return { orderId, status: nextStatus };
  }

  /** SHP-034: Cancel order in allowed states (`pending` / `paid`) and restore product stock atomically. */
  cancelOrder(
    orderId: number,
    userId: number,
    opts: { isAdmin?: boolean } = {},
  ): { orderId: number; status: 'cancelled'; restoredItems: number } {
    return this.db.transaction(() => {
      const order = opts.isAdmin
        ? (this.db
            .prepare('SELECT id, user_id, status FROM orders WHERE tenant_id = ? AND id = ?')
            .get(this.tenantId, orderId) as
            { id: number; user_id: number; status: string } | undefined)
        : (this.db
            .prepare(
              'SELECT id, user_id, status FROM orders WHERE tenant_id = ? AND id = ? AND user_id = ?',
            )
            .get(this.tenantId, orderId, userId) as
            { id: number; user_id: number; status: string } | undefined);

      if (!order) throw new RepoError(404, 'Order not found.');
      const allowed = ORDER_TRANSITIONS[order.status] ?? [];
      if (!allowed.includes('cancelled')) {
        throw new RepoError(400, `Order in status "${order.status}" cannot be cancelled.`);
      }

      const items = this.db
        .prepare('SELECT product_id, qty FROM order_items WHERE tenant_id = ? AND order_id = ?')
        .all(this.tenantId, orderId) as { product_id: number; qty: number }[];
      const restoreStmt = this.db.prepare(
        'UPDATE products SET stock = stock + ? WHERE tenant_id = ? AND id = ?',
      );
      for (const it of items) {
        restoreStmt.run(it.qty, this.tenantId, it.product_id);
      }

      const now = Date.now();
      this.db
        .prepare("UPDATE orders SET status = 'cancelled' WHERE tenant_id = ? AND id = ?")
        .run(this.tenantId, orderId);
      this.db
        .prepare(
          `INSERT INTO order_status_history(tenant_id, order_id, from_status, to_status, changed_at)
           VALUES (?, ?, ?, 'cancelled', ?)`,
        )
        .run(this.tenantId, orderId, order.status, now);

      return { orderId, status: 'cancelled' as const, restoredItems: items.length };
    })();
  }

  /** SHP-048: Daily revenue summary excluding cancelled orders. */
  getDailyRevenueReport(): {
    totalOrders: number;
    totalRevenue: number;
    byDay: { day: string; orderCount: number; revenue: number }[];
  } {
    const rows = this.db
      .prepare(`SELECT total, created_at FROM orders WHERE tenant_id = ? AND status != 'cancelled'`)
      .all(this.tenantId) as { total: number; created_at: number }[];

    const map = new Map<string, { orderCount: number; revenue: number }>();
    let totalRevenue = 0;
    for (const r of rows) {
      const day = new Date(r.created_at || Date.now()).toISOString().slice(0, 10);
      const cur = map.get(day) ?? { orderCount: 0, revenue: 0 };
      cur.orderCount += 1;
      cur.revenue += r.total;
      map.set(day, cur);
      totalRevenue += r.total;
    }
    const byDay = [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({ day, ...v }));
    return { totalOrders: rows.length, totalRevenue, byDay };
  }

  /* ----------------------------- Uploads (SHP-038..042 / TEN-017) --------- */

  /**
   * SHP-038..041 / TEN-017: Validate magic bytes & size limit, then store image outside webroot
   * (tenant-isolated SQLite with unguessable UUID storage key).
   */
  storeUploadedImage(
    ownerId: number,
    input: { originalFilename: string; data: Buffer; isPrivate?: boolean },
  ): RepoUploadedFile {
    if (!Buffer.isBuffer(input.data) || input.data.length === 0) {
      throw new RepoError(400, 'Upload payload is empty.');
    }
    if (input.data.length > MAX_UPLOAD_BYTES) {
      throw new RepoError(413, `Image exceeds maximum allowed size (${MAX_UPLOAD_BYTES} bytes).`);
    }
    const detectedMime = detectImageMagicMime(input.data);
    if (!detectedMime) {
      throw new RepoError(
        400,
        'Unsupported file content: only valid PNG, JPEG, GIF, or WebP images are accepted.',
      );
    }
    const safeExt = detectedMime.split('/')[1] === 'jpeg' ? 'jpg' : detectedMime.split('/')[1];
    const storageKey = `${randomUUID()}.${safeExt}`;
    const safeFilename = `${storageKey}`;
    const base64 = input.data.toString('base64');
    const now = Date.now();
    const isPrivate = input.isPrivate ? 1 : 0;

    const info = this.db
      .prepare(
        `INSERT INTO files(
           tenant_id, owner_id, storage_key, filename, content_type, content, size_bytes, is_private, is_secret, created_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(
        this.tenantId,
        ownerId,
        storageKey,
        safeFilename,
        detectedMime,
        base64,
        input.data.length,
        isPrivate,
        now,
      );

    return {
      id: Number(info.lastInsertRowid),
      tenant_id: this.tenantId,
      owner_id: ownerId,
      storage_key: storageKey,
      filename: safeFilename,
      content_type: detectedMime,
      content_base64: base64,
      size_bytes: input.data.length,
      is_private: isPrivate,
      created_at: now,
    };
  }

  /**
   * SHP-042 / TEN-017: Serve uploaded image strictly within current tenant, enforcing privacy
   * ownership checks (`is_private = 1` visible only to owner or admin).
   */
  getUploadedFile(fileId: number, requesterId?: number, isAdmin = false): RepoUploadedFile | null {
    const row = this.db
      .prepare(
        `SELECT id, tenant_id, owner_id, storage_key, filename, content_type,
                content AS content_base64, size_bytes, is_private, created_at
         FROM files
         WHERE tenant_id = ? AND id = ? AND is_secret = 0`,
      )
      .get(this.tenantId, fileId) as RepoUploadedFile | undefined;
    if (!row) return null;
    if (row.is_private && !isAdmin && row.owner_id !== requesterId) {
      throw new RepoError(403, 'You do not have permission to view this private file.');
    }
    return row;
  }

  /* ----------------------------- Blog / HR / Companion Tools -------------- */

  listBlogPosts(): { id: number; title: string; body: string; published: number }[] {
    return this.db
      .prepare(
        'SELECT id, title, body, published FROM posts WHERE tenant_id = ? AND published = 1 ORDER BY id DESC',
      )
      .all(this.tenantId) as { id: number; title: string; body: string; published: number }[];
  }

  listEmails(): {
    id: number;
    recipient: string;
    sender: string;
    subject: string;
    is_read: number;
    created_at: number;
  }[] {
    return this.db
      .prepare(
        'SELECT id, recipient, sender, subject, is_read, created_at FROM emails WHERE tenant_id = ? ORDER BY id DESC',
      )
      .all(this.tenantId) as {
      id: number;
      recipient: string;
      sender: string;
      subject: string;
      is_read: number;
      created_at: number;
    }[];
  }

  listWebhookEvents(
    limit = 50,
  ): { id: number; method: string; path: string; created_at: number }[] {
    return this.db
      .prepare(
        'SELECT id, method, path, created_at FROM webhook_events WHERE tenant_id = ? ORDER BY id DESC LIMIT ?',
      )
      .all(this.tenantId, limit) as {
      id: number;
      method: string;
      path: string;
      created_at: number;
    }[];
  }

  /* ----------------------------- GraphQL (SHP-053..055 / TEN-041) --------- */

  /**
   * Safe, tenant-scoped GraphQL query executor supporting `products`, `product`, `me`, `orders`,
   * `order`, and `users`.
   * - Introspection (`__schema`, `__type`) is disabled by default (`SHP-055`).
   * - Every sensitive resolver checks authentication & RBAC (`SHP-054`).
   * - Every resolver delegates strictly to `this` (`TenantRepo`) so cross-tenant leakage is impossible (`TEN-041`).
   */
  executeGraphQL(
    query: string,
    variables: Record<string, unknown> = {},
    actor: RepoUser | null = null,
    opts: { allowIntrospection?: boolean } = {},
  ): GraphQLResult {
    const src = String(query ?? '').trim();
    if (!src) {
      return { errors: [{ message: 'GraphQL query is required.' }] };
    }

    // SHP-055: Reject schema introspection by default
    if (!opts.allowIntrospection && /\b(__schema|__type)\b/.test(src)) {
      return { errors: [{ message: 'GraphQL introspection is disabled.' }] };
    }

    const data: Record<string, unknown> = {};
    const errors: { message: string; path?: string[] }[] = [];
    const isAdmin = actor ? normalizeShopRole(actor.role) === 'admin' : false;

    const hasField = (name: string) => new RegExp(`\\b${name}\\b`).test(src);
    const extractIntArg = (field: string, argName: string): number | null => {
      const re = new RegExp(`\\b${field}\\s*\\([^)]*\\b${argName}\\s*:\\s*(\\$\\w+|\\d+)`, 'i');
      const m = re.exec(src);
      if (!m) return null;
      const raw = m[1];
      if (raw.startsWith('$')) {
        const v = Number(variables[raw.slice(1)]);
        return Number.isInteger(v) ? v : null;
      }
      const v = Number(raw);
      return Number.isInteger(v) ? v : null;
    };

    if (hasField('products')) {
      const catalog = this.listProducts({ includeHidden: isAdmin, pageSize: 50 });
      data.products = catalog.items.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        stock: p.stock,
        avgRating: p.avg_rating ?? 0,
      }));
    }

    if (/\bproduct\s*\(/.test(src)) {
      const id = extractIntArg('product', 'id');
      const prod = id ? this.getProductById(id, { includeHidden: isAdmin }) : null;
      data.product = prod
        ? {
            id: prod.id,
            name: prod.name,
            category: prod.category,
            price: prod.price,
            stock: prod.stock,
            description: prod.description,
          }
        : null;
    }

    if (hasField('me')) {
      if (!actor) {
        data.me = null;
        errors.push({ message: 'Authentication required for field "me".', path: ['me'] });
      } else {
        const meObj: Record<string, unknown> = {
          id: actor.id,
          username: actor.username,
          display: actor.display,
          role: actor.role,
          email: actor.email,
          balance: actor.balance,
        };
        if (/\bme\s*\{[^}]*\borders\b/s.test(src)) {
          const myOrders = this.listOrdersForUser(actor.id, { pageSize: 20 }).orders;
          meObj.orders = myOrders.map((o) => ({
            id: o.id,
            orderNumber: o.order_number,
            total: o.total,
            status: o.status,
          }));
        }
        data.me = meObj;
      }
    }

    if (/\borders\b/.test(src) && !/\bme\s*\{[^}]*\borders\b/s.test(src)) {
      if (!actor) {
        data.orders = null;
        errors.push({ message: 'Authentication required for field "orders".', path: ['orders'] });
      } else {
        const list = isAdmin
          ? this.listAllOrders({ limit: 50 })
          : this.listOrdersForUser(actor.id, { pageSize: 50 }).orders;
        data.orders = list.map((o) => ({
          id: o.id,
          orderNumber: o.order_number,
          userId: o.user_id,
          total: o.total,
          status: o.status,
        }));
      }
    }

    if (/\border\s*\(/.test(src)) {
      if (!actor) {
        data.order = null;
        errors.push({ message: 'Authentication required for field "order".', path: ['order'] });
      } else {
        const id = extractIntArg('order', 'id');
        const detail = id ? this.getOrderDetail(id, actor.id, { isAdmin }) : null;
        data.order = detail
          ? {
              id: detail.order.id,
              orderNumber: detail.order.order_number,
              total: detail.order.total,
              status: detail.order.status,
              items: detail.items,
            }
          : null;
      }
    }

    if (hasField('users')) {
      if (!actor || !isAdmin) {
        data.users = null;
        errors.push({
          message: 'Forbidden: admin role required for field "users".',
          path: ['users'],
        });
      } else {
        data.users = this.listUsers().map((u) => ({
          id: u.id,
          username: u.username,
          display: u.display,
          role: u.role,
          email: u.email,
          locked: Boolean(u.locked),
        }));
      }
    }

    if (Object.keys(data).length === 0 && errors.length === 0) {
      errors.push({ message: 'No recognized query fields requested.' });
    }

    return errors.length > 0 ? { data, errors } : { data };
  }
}
