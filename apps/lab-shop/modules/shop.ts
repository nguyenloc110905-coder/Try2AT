import type express from 'express';
import type { Db } from '../tenant.ts';
import type { ModuleRouteDeps } from './wallet.ts';

export interface CategoryRow {
  id: number;
  slug: string;
  name: string;
}

export interface ProductRow {
  id: number;
  category_id: number;
  slug: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  image_url: string;
}

export interface OrderStatusEvent {
  id: number;
  order_id: number;
  from_status: string;
  to_status: string;
  changed_at: number;
}

export interface ProductReviewRow {
  id: number;
  product_id: number;
  user_id: number;
  rating: number;
  comment: string;
  created_at: number;
}

/** SHP-033: Sơ đồ chuyển trạng thái đơn hàng hợp lệ. */
export const ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['shipping', 'cancelled'],
  shipping: ['delivered'],
  delivered: [],
  cancelled: [],
};

export interface CartItemView {
  product_id: number;
  name: string;
  price: number;
  qty: number;
  subtotal: number;
  image_url: string;
}

export class ShopError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const SHOP_SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL DEFAULT 0,
  slug TEXT UNIQUE DEFAULT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price >= 0),
  released INTEGER NOT NULL DEFAULT 1,
  sku TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url TEXT NOT NULL DEFAULT '',
  secret_kind TEXT DEFAULT NULL
);
CREATE TABLE IF NOT EXISTS cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_price INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, product_id)
);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0)
);
CREATE TABLE IF NOT EXISTS order_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  from_status TEXT NOT NULL DEFAULT '',
  to_status TEXT NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS product_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  product_id INTEGER NOT NULL REFERENCES products(id),
  user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY,
  discount INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  redeemed INTEGER NOT NULL DEFAULT 0,
  redeemed_by INTEGER DEFAULT NULL,
  single_use INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS coupon_redemptions (
  code TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL,
  redeemed_at INTEGER NOT NULL,
  PRIMARY KEY (code, user_id)
);
`;

function tableColumns(db: Db, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

/** SHP-010: Di trú schema sản phẩm, danh mục, giỏ hàng và chi tiết đơn hàng. */
export function migrateShop(db: Db): void {
  db.exec(SHOP_SCHEMA);

  const productCols = tableColumns(db, 'products');
  if (productCols.length > 0) {
    if (!productCols.includes('category_id')) {
      db.exec('ALTER TABLE products ADD COLUMN category_id INTEGER NOT NULL DEFAULT 0');
    }
    if (!productCols.includes('slug')) {
      db.exec('ALTER TABLE products ADD COLUMN slug TEXT DEFAULT NULL');
    }
    if (!productCols.includes('image_url')) {
      db.exec("ALTER TABLE products ADD COLUMN image_url TEXT NOT NULL DEFAULT ''");
    }
  }

  const cartCols = tableColumns(db, 'cart_items');
  if (cartCols.length > 0 && !cartCols.includes('unit_price')) {
    db.exec('ALTER TABLE cart_items ADD COLUMN unit_price INTEGER NOT NULL DEFAULT 0');
  }

  const couponCols = tableColumns(db, 'coupons');
  if (couponCols.length > 0) {
    if (!couponCols.includes('discount_amount')) {
      db.exec('ALTER TABLE coupons ADD COLUMN discount_amount INTEGER NOT NULL DEFAULT 0');
    }
    if (!couponCols.includes('single_use')) {
      db.exec('ALTER TABLE coupons ADD COLUMN single_use INTEGER NOT NULL DEFAULT 1');
    }
    if (!couponCols.includes('used_count')) {
      db.exec('ALTER TABLE coupons ADD COLUMN used_count INTEGER NOT NULL DEFAULT 0');
    }
    if (!couponCols.includes('created_at')) {
      db.exec('ALTER TABLE coupons ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
    }
  }

  const orderCols = tableColumns(db, 'orders');
  if (orderCols.length > 0) {
    if (!orderCols.includes('shipping_address')) {
      db.exec("ALTER TABLE orders ADD COLUMN shipping_address TEXT NOT NULL DEFAULT ''");
    }
    if (!orderCols.includes('payment_method')) {
      db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cod'");
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug ON products(slug) WHERE slug IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_user_product ON cart_items(user_id, product_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_product ON product_reviews(product_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id, id ASC);
    CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);
  `);
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'shop_v1',
    Date.now(),
  );
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function assertPositiveInt(v: unknown, label: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
    throw new ShopError(400, `${label} phải là số nguyên dương.`);
  }
  return v;
}

/** SHP-020: Tìm kiếm theo tên/mô tả và phân trang danh mục sản phẩm. */
export function listCatalog(
  db: Db,
  opts: { category?: string; q?: string; page?: number; pageSize?: number } = {},
): {
  categories: CategoryRow[];
  products: ProductRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const categories = db
    .prepare('SELECT id, slug, name FROM categories ORDER BY id')
    .all() as CategoryRow[];
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (opts.category) {
    clauses.push('c.slug = ?');
    params.push(opts.category);
  }
  if (opts.q) {
    clauses.push('(p.name LIKE ? OR p.description LIKE ?)');
    const like = `%${opts.q}%`;
    params.push(like, like);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(opts.pageSize ?? 20)));
  const offset = (page - 1) * pageSize;
  const { total } = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p LEFT JOIN categories c ON c.id = p.category_id ${where}`,
    )
    .get(...params) as { total: number };
  const products = db
    .prepare(
      `SELECT p.id, p.category_id, p.slug, p.name, p.description, p.price, p.stock, p.image_url
       FROM products p LEFT JOIN categories c ON c.id = p.category_id ${where} ORDER BY p.id LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as ProductRow[];
  return {
    categories,
    products,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function getProduct(db: Db, id: number): ProductRow | null {
  return (
    (db
      .prepare(
        'SELECT id, category_id, slug, name, description, price, stock, image_url FROM products WHERE id = ?',
      )
      .get(id) as ProductRow | undefined) ?? null
  );
}

/** SHP-023: Lấy giỏ hàng và tính tổng tiền phía máy chủ. */
export function getCart(db: Db, userId: number): { items: CartItemView[]; total: number } {
  const rows = db
    .prepare(
      `SELECT ci.product_id, p.name, p.price, ci.qty, p.image_url
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ? ORDER BY ci.product_id`,
    )
    .all(userId) as Omit<CartItemView, 'subtotal'>[];
  const items: CartItemView[] = rows.map((r) => ({ ...r, subtotal: r.price * r.qty }));
  const total = items.reduce((sum, it) => sum + it.subtotal, 0);
  return { items, total };
}

export function addToCart(db: Db, userId: number, productIdRaw: unknown, qtyRaw: unknown) {
  const productId = assertPositiveInt(productIdRaw, 'Mã sản phẩm');
  const qty = assertPositiveInt(qtyRaw, 'Số lượng');
  const prod = getProduct(db, productId);
  if (!prod) throw new ShopError(404, 'Không tìm thấy sản phẩm.');
  const existing = db
    .prepare('SELECT qty FROM cart_items WHERE user_id = ? AND product_id = ?')
    .get(userId, productId) as { qty: number } | undefined;
  const nextQty = (existing?.qty ?? 0) + qty;
  if (nextQty > prod.stock) throw new ShopError(400, 'Số lượng vượt quá tồn kho.');
  db.prepare(
    'INSERT INTO cart_items(user_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, product_id) DO UPDATE SET qty = excluded.qty, unit_price = excluded.unit_price',
  ).run(userId, productId, nextQty, prod.price);
  return getCart(db, userId);
}

export function updateCartItem(db: Db, userId: number, productId: number, qtyRaw: unknown) {
  if (typeof qtyRaw !== 'number' || !Number.isInteger(qtyRaw) || qtyRaw < 0) {
    throw new ShopError(400, 'Số lượng phải là số nguyên không âm.');
  }
  if (qtyRaw === 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
      userId,
      productId,
    );
    return getCart(db, userId);
  }
  const prod = getProduct(db, productId);
  if (!prod) throw new ShopError(404, 'Không tìm thấy sản phẩm.');
  if (qtyRaw > prod.stock) throw new ShopError(400, 'Số lượng vượt quá tồn kho.');
  const res = db
    .prepare('UPDATE cart_items SET qty = ? WHERE user_id = ? AND product_id = ?')
    .run(qtyRaw, userId, productId);
  if (res.changes === 0) throw new ShopError(404, 'Sản phẩm chưa có trong giỏ hàng.');
  return getCart(db, userId);
}

export function removeCartItem(db: Db, userId: number, productId: number) {
  db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(userId, productId);
  return getCart(db, userId);
}

const VALID_METHODS = new Set(['cod', 'mock_card', 'wallet']);

/** SHP-027: Luồng đặt hàng giả lập, kiểm kho và đổi trạng thái đơn. */
export function checkoutOrder(
  db: Db,
  userId: number,
  input: { address?: unknown; paymentMethod?: unknown },
): { orderId: number; total: number; status: string } {
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  if (address.length < 5) throw new ShopError(400, 'Địa chỉ giao hàng không hợp lệ.');
  const method = typeof input.paymentMethod === 'string' ? input.paymentMethod : 'cod';
  if (!VALID_METHODS.has(method)) throw new ShopError(400, 'Phương thức thanh toán không hợp lệ.');

  return db.transaction(() => {
    const cart = getCart(db, userId);
    if (cart.items.length === 0) throw new ShopError(400, 'Giỏ hàng đang trống.');
    for (const item of cart.items) {
      const upd = db
        .prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?')
        .run(item.qty, item.product_id, item.qty);
      if (upd.changes === 0) throw new ShopError(400, `Sản phẩm ${item.name} không đủ tồn kho.`);
    }
    const status = method === 'cod' ? 'pending' : 'paid';
    const orderRes = db
      .prepare(
        "INSERT INTO orders(user_id, total, status, note_kind, note, shipping_address, payment_method) VALUES (?, ?, ?, 'text', ?, ?, ?)",
      )
      .run(userId, cart.total, status, `Thanh toán qua ${method}`, address, method);
    const orderId = Number(orderRes.lastInsertRowid);
    const insItem = db.prepare(
      'INSERT INTO order_items(order_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)',
    );
    for (const item of cart.items) {
      insItem.run(orderId, item.product_id, item.qty, item.price);
    }
    db.prepare(
      "INSERT INTO order_status_history(order_id, from_status, to_status, changed_at) VALUES (?, '', ?, ?)",
    ).run(orderId, status, Date.now());
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
    return { orderId, total: cart.total, status };
  })();
}

/** SHP-031: Lịch sử đơn hàng của người dùng có phân trang. */
export function listMyOrders(
  db: Db,
  userId: number,
  opts: { page?: number; pageSize?: number } = {},
) {
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(opts.pageSize ?? 10)));
  const offset = (page - 1) * pageSize;
  const { total } = db
    .prepare('SELECT COUNT(*) AS total FROM orders WHERE user_id = ?')
    .get(userId) as { total: number };
  const orders = db
    .prepare(
      'SELECT id, user_id, total, status, shipping_address, payment_method FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?',
    )
    .all(userId, pageSize, offset) as {
    id: number;
    user_id: number;
    total: number;
    status: string;
    shipping_address: string;
    payment_method: string;
  }[];
  return { orders, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** SHP-032: Chi tiết đơn hàng gồm mặt hàng, tổng tiền, trạng thái và lịch sử chuyển trạng thái. */
export function getMyOrderDetail(db: Db, userId: number, orderId: number) {
  const order = db
    .prepare(
      'SELECT id, user_id, total, status, shipping_address, payment_method FROM orders WHERE id = ? AND user_id = ?',
    )
    .get(orderId, userId) as
    | {
        id: number;
        user_id: number;
        total: number;
        status: string;
        shipping_address: string;
        payment_method: string;
      }
    | undefined;
  if (!order) return null;
  const items = db
    .prepare(
      `SELECT oi.product_id, p.name, oi.qty, oi.unit_price
       FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ? ORDER BY oi.id`,
    )
    .all(orderId) as { product_id: number; name: string | null; qty: number; unit_price: number }[];
  const history = db
    .prepare(
      'SELECT id, order_id, from_status, to_status, changed_at FROM order_status_history WHERE order_id = ? ORDER BY id ASC',
    )
    .all(orderId) as OrderStatusEvent[];
  return { order, items, history };
}

/** SHP-033: Chuyển trạng thái đơn hàng theo sơ đồ hợp lệ, chặn chuyển sai trạng thái. */
export function transitionOrderStatus(
  db: Db,
  orderId: number,
  nextStatus: string,
): { orderId: number; status: string } {
  const order = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(orderId) as
    { id: number; status: string } | undefined;
  if (!order) throw new ShopError(404, 'Không tìm thấy đơn hàng.');
  const allowed = ORDER_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new ShopError(400, `Không thể chuyển trạng thái từ ${order.status} sang ${nextStatus}.`);
  }
  const now = Date.now();
  db.transaction(() => {
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, orderId);
    db.prepare(
      'INSERT INTO order_status_history(order_id, from_status, to_status, changed_at) VALUES (?, ?, ?, ?)',
    ).run(orderId, order.status, nextStatus, now);
  })();
  return { orderId, status: nextStatus };
}

/** SHP-036: Chấm sao (1..5) và tính điểm trung bình cho sản phẩm. */
export function submitReview(
  db: Db,
  userId: number,
  productId: number,
  ratingRaw: unknown,
  comment = '',
): ProductReviewRow {
  const prod = getProduct(db, productId);
  if (!prod) throw new ShopError(404, 'Không tìm thấy sản phẩm.');
  if (
    typeof ratingRaw !== 'number' ||
    !Number.isInteger(ratingRaw) ||
    ratingRaw < 1 ||
    ratingRaw > 5
  ) {
    throw new ShopError(400, 'Điểm đánh giá phải là số nguyên từ 1 đến 5.');
  }
  const info = db
    .prepare(
      'INSERT INTO product_reviews(product_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(productId, userId, ratingRaw, String(comment).trim().slice(0, 1000), Date.now());
  return db
    .prepare(
      'SELECT id, product_id, user_id, rating, comment, created_at FROM product_reviews WHERE id = ?',
    )
    .get(Number(info.lastInsertRowid)) as ProductReviewRow;
}

export function getProductRatingSummary(
  db: Db,
  productId: number,
): { average: number; count: number; reviews: ProductReviewRow[] } {
  const agg = db
    .prepare(
      'SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS cnt FROM product_reviews WHERE product_id = ?',
    )
    .get(productId) as { avg_rating: number; cnt: number };
  const reviews = db
    .prepare(
      'SELECT id, product_id, user_id, rating, comment, created_at FROM product_reviews WHERE product_id = ? ORDER BY id DESC LIMIT 50',
    )
    .all(productId) as ProductReviewRow[];
  return {
    average: Math.round(agg.avg_rating * 100) / 100,
    count: agg.cnt,
    reviews,
  };
}

function assertShopAdmin(db: Db, userId: number): void {
  const u = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as
    { role: string } | undefined;
  if (!u || (u.role !== 'admin' && u.role !== 'staff')) {
    throw new ShopError(403, 'Chỉ quản trị viên mới có quyền thực hiện.');
  }
}

/** SHP-049: Tạo mới và cập nhật sản phẩm qua REST API. */
export function createProduct(
  db: Db,
  actorId: number,
  input: {
    categoryId?: unknown;
    slug?: unknown;
    name?: unknown;
    description?: unknown;
    price?: unknown;
    stock?: unknown;
    imageUrl?: unknown;
  },
): ProductRow {
  assertShopAdmin(db, actorId);
  const categoryId = assertPositiveInt(input.categoryId, 'Danh mục');
  const slug = typeof input.slug === 'string' ? input.slug.trim() : '';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!slug || !name) throw new ShopError(400, 'Thiếu slug hoặc tên sản phẩm.');
  const price =
    typeof input.price === 'number' && Number.isInteger(input.price) && input.price >= 0
      ? input.price
      : -1;
  const stock =
    typeof input.stock === 'number' && Number.isInteger(input.stock) && input.stock >= 0
      ? input.stock
      : -1;
  if (price < 0 || stock < 0)
    throw new ShopError(400, 'Giá và tồn kho phải là số nguyên không âm.');
  const info = db
    .prepare(
      'INSERT INTO products(category_id, slug, name, description, price, stock, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      categoryId,
      slug,
      name,
      String(input.description ?? ''),
      price,
      stock,
      String(input.imageUrl ?? ''),
    );
  return getProduct(db, Number(info.lastInsertRowid))!;
}

export function updateProduct(
  db: Db,
  actorId: number,
  productId: number,
  patch: { name?: unknown; description?: unknown; price?: unknown; stock?: unknown },
): ProductRow {
  assertShopAdmin(db, actorId);
  const existing = getProduct(db, productId);
  if (!existing) throw new ShopError(404, 'Không tìm thấy sản phẩm.');
  const name =
    typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim() : existing.name;
  const description =
    typeof patch.description === 'string' ? patch.description : existing.description;
  const price =
    patch.price !== undefined
      ? typeof patch.price === 'number' && Number.isInteger(patch.price) && patch.price >= 0
        ? patch.price
        : -1
      : existing.price;
  const stock =
    patch.stock !== undefined
      ? typeof patch.stock === 'number' && Number.isInteger(patch.stock) && patch.stock >= 0
        ? patch.stock
        : -1
      : existing.stock;
  if (price < 0 || stock < 0)
    throw new ShopError(400, 'Giá và tồn kho phải là số nguyên không âm.');
  db.prepare(
    'UPDATE products SET name = ?, description = ?, price = ?, stock = ? WHERE id = ?',
  ).run(name, description, price, stock, productId);
  return getProduct(db, productId)!;
}

/** SHP-045: Quản lý danh sách đơn hàng cho quản trị viên. */
export function listAllOrders(db: Db, actorId: number, status?: string) {
  assertShopAdmin(db, actorId);
  if (status) {
    return db
      .prepare(
        'SELECT id, user_id, total, status, shipping_address, payment_method FROM orders WHERE status = ? ORDER BY id DESC LIMIT 100',
      )
      .all(status);
  }
  return db
    .prepare(
      'SELECT id, user_id, total, status, shipping_address, payment_method FROM orders ORDER BY id DESC LIMIT 100',
    )
    .all();
}

/** MOD-035: Báo cáo doanh thu gian hàng (loại trừ đơn đã huỷ). */
export function getShopRevenueReport(
  db: Db,
  actorId: number,
): { orderCount: number; totalRevenue: number } {
  assertShopAdmin(db, actorId);
  const row = db
    .prepare(
      "SELECT COUNT(*) AS orderCount, COALESCE(SUM(total), 0) AS totalRevenue FROM orders WHERE status != 'cancelled'",
    )
    .get() as { orderCount: number; totalRevenue: number };
  return { orderCount: row.orderCount, totalRevenue: row.totalRevenue };
}

/** TEN-015 / TEN-044: Mã giảm giá theo từng tenant, hỗ trợ dùng một lần. */
export function createCoupon(
  db: Db,
  actorId: number,
  input: { code?: unknown; discountAmount?: unknown; singleUse?: boolean },
): { code: string; discount_amount: number; single_use: number } {
  assertShopAdmin(db, actorId);
  const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
  if (!code) throw new ShopError(400, 'Mã giảm giá không được trống.');
  const amount = assertPositiveInt(input.discountAmount, 'Số tiền giảm');
  const singleUse = input.singleUse === false ? 0 : 1;
  db.prepare(
    'INSERT INTO coupons(code, discount_amount, single_use, used_count, created_at) VALUES (?, ?, ?, 0, ?)',
  ).run(code, amount, singleUse, Date.now());
  return { code, discount_amount: amount, single_use: singleUse };
}

export function redeemCoupon(
  db: Db,
  userId: number,
  rawCode: string,
  orderId: number,
): { code: string; discount: number } {
  const code = rawCode.trim().toUpperCase();
  const c = db
    .prepare('SELECT code, discount_amount, single_use, used_count FROM coupons WHERE code = ?')
    .get(code) as
    { code: string; discount_amount: number; single_use: number; used_count: number } | undefined;
  if (!c) throw new ShopError(404, 'Mã giảm giá không tồn tại.');
  if (c.single_use && c.used_count > 0) {
    throw new ShopError(400, 'Mã giảm giá đã được sử dụng.');
  }
  const dup = db
    .prepare('SELECT 1 FROM coupon_redemptions WHERE code = ? AND user_id = ?')
    .get(code, userId);
  if (dup) throw new ShopError(400, 'Bạn đã dùng mã này rồi.');
  db.transaction(() => {
    const upd = db
      .prepare(
        'UPDATE coupons SET used_count = used_count + 1 WHERE code = ? AND (? = 0 OR used_count = 0)',
      )
      .run(code, c.single_use);
    if (upd.changes === 0) throw new ShopError(400, 'Mã giảm giá đã được sử dụng.');
    db.prepare(
      'INSERT INTO coupon_redemptions(code, user_id, order_id, redeemed_at) VALUES (?, ?, ?, ?)',
    ).run(code, userId, orderId, Date.now());
  })();
  return { code: c.code, discount: c.discount_amount };
}

/** TEN-026 / TEN-027: Sinh dữ liệu nghiệp vụ và dàn user giả lập cho tenant mới. */
export function seedTenantUsers(db: Db): number {
  const ins = db.prepare(
    'INSERT OR IGNORE INTO users(id, username, password, role, display) VALUES (?, ?, ?, ?, ?)',
  );
  const rows: [number, string, string, string, string][] = [
    [1, 'alice', 'alice123', 'student', 'Alice'],
    [2, 'bob', 'bob123', 'student', 'Bob'],
    [99, 'owner', 'owner123', 'admin', 'Chủ gian'],
  ];
  let n = 0;
  for (const r of rows) n += ins.run(...r).changes;
  return n;
}

export function seedTenantCatalog(db: Db): number {
  db.prepare("INSERT OR IGNORE INTO categories(slug, name) VALUES ('general', 'Phổ thông')").run();
  const cat = db.prepare("SELECT id FROM categories WHERE slug = 'general'").get() as {
    id: number;
  };
  const ins = db.prepare(
    'INSERT OR IGNORE INTO products(category_id, slug, name, description, price, stock, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  let n = 0;
  n += ins.run(
    cat.id,
    'starter-kit',
    'Bộ khởi đầu',
    'Sản phẩm mẫu cho tenant mới',
    100_000,
    10,
    '',
  ).changes;
  n += ins.run(cat.id, 'pro-pack', 'Gói nâng cao', 'Gói mở rộng', 250_000, 5, '').changes;
  return n;
}

export const shopModule = {
  name: 'shop',
  migrate: migrateShop,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/products', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const page = req.query.page ? Number(req.query.page) : undefined;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : undefined;
      res.json(listCatalog(db, { category, q, page, pageSize }));
    });

    app.get('/api/products/:id/reviews', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      res.json(getProductRatingSummary(db, Number(req.params.id)));
    });

    app.post('/api/products/:id/reviews', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { rating, comment } = (req.body ?? {}) as { rating?: unknown; comment?: string };
        res
          .status(201)
          .json(submitReview(db, s.actor, Number(req.params.id), rating, comment ?? ''));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/shop/orders', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const page = req.query.page ? Number(req.query.page) : undefined;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : undefined;
      res.json(listMyOrders(db, s.actor, { page, pageSize }));
    });

    app.get('/api/shop/orders/:id', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const detail = getMyOrderDetail(db, s.actor, Number(req.params.id));
      if (!detail) return void res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      res.json(detail);
    });

    app.post('/api/admin/products', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res
          .status(201)
          .json(createProduct(db, s.actor, (req.body ?? {}) as Record<string, unknown>));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.patch('/api/admin/products/:id', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(
          updateProduct(
            db,
            s.actor,
            Number(req.params.id),
            (req.body ?? {}) as Record<string, unknown>,
          ),
        );
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/admin/shop/orders', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        res.json({ orders: listAllOrders(db, s.actor, status) });
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.patch('/api/admin/shop/orders/:id/status', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        assertShopAdmin(db, s.actor);
        const { status } = (req.body ?? {}) as { status?: string };
        res.json(transitionOrderStatus(db, Number(req.params.id), String(status ?? '')));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/admin/shop/revenue', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(getShopRevenueReport(db, s.actor));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/products/:id', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const prod = getProduct(db, Number(req.params.id));
      if (!prod) return void res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
      res.json(prod);
    });

    app.get('/api/cart', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      res.json(getCart(db, s.actor));
    });

    app.post('/api/cart/items', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { productId, qty } = (req.body ?? {}) as { productId?: unknown; qty?: unknown };
        res.json(addToCart(db, s.actor, productId, qty));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.patch('/api/cart/items/:productId', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { qty } = (req.body ?? {}) as { qty?: unknown };
        res.json(updateCartItem(db, s.actor, Number(req.params.productId), qty));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.delete('/api/cart/items/:productId', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      res.json(removeCartItem(db, s.actor, Number(req.params.productId)));
    });

    app.post('/api/checkout/confirm', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const { address, paymentMethod } = (req.body ?? {}) as {
          address?: unknown;
          paymentMethod?: unknown;
        };
        res.status(201).json(checkoutOrder(db, s.actor, { address, paymentMethod }));
      } catch (err) {
        if (err instanceof ShopError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    /** MOD-033: Khu quản lý của chủ gian hàng. */
    app.get('/shop/admin', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const rev = getShopRevenueReport(db, s.actor);
        const orders = listAllOrders(db, s.actor);
        res
          .type('html')
          .send(
            `<!doctype html><meta charset="utf-8"><title>Quản lý gian hàng</title><link rel="stylesheet" href="/theme.css"><main><h1>Quản lý gian hàng</h1><p>Đơn hàng: ${rev.orderCount} · Doanh thu: ${rev.totalRevenue.toLocaleString('vi-VN')} đ</p><p>Tổng số đơn gần nhất: ${orders.length}</p></main>`,
          );
      } catch (err) {
        if (err instanceof ShopError) return void res.status(err.status).send(err.message);
        throw err;
      }
    });

    /** SHP-019: Trang danh mục sản phẩm (có ảnh và giá). */
    app.get('/shop', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const { products } = listCatalog(db);
      const cards = products
        .map(
          (p) =>
            `<article class="card"><img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" width="120" height="120"><h3><a href="/shop/products/${p.id}">${escapeHtml(p.name)}</a></h3><p>${p.price.toLocaleString('vi-VN')} đ</p></article>`,
        )
        .join('');
      res
        .type('html')
        .send(
          `<!doctype html><meta charset="utf-8"><title>Danh mục sản phẩm</title><link rel="stylesheet" href="/theme.css"><main><h1>Danh mục sản phẩm</h1><nav><a href="/shop/checkout">Thanh toán</a></nav><section class="grid">${cards || '<p>Chưa có sản phẩm.</p>'}</section></main>`,
        );
    });

    /** SHP-022: Trang chi tiết sản phẩm (ảnh, mô tả, giá, tồn kho, nút thêm giỏ). */
    app.get('/shop/products/:id', needTenant, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const p = getProduct(db, Number(req.params.id));
      if (!p) return void res.status(404).type('html').send('<h1>Không tìm thấy sản phẩm</h1>');
      res
        .type('html')
        .send(
          `<!doctype html><meta charset="utf-8"><title>${escapeHtml(p.name)}</title><link rel="stylesheet" href="/theme.css"><main><a href="/shop">← Danh mục</a><h1>${escapeHtml(p.name)}</h1><img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" width="240" height="240"><p>${escapeHtml(p.description)}</p><p><strong>Giá:</strong> ${p.price.toLocaleString('vi-VN')} đ</p><p><strong>Tồn kho:</strong> ${p.stock}</p><button id="add" type="button">Thêm vào giỏ</button><pre id="out"></pre><script>document.getElementById('add').onclick=async()=>{const r=await fetch('/api/cart/items',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({productId:${p.id},qty:1})});document.getElementById('out').textContent=r.status+' '+await r.text();};</script></main>`,
        );
    });

    /** SHP-031: Trang lịch sử đơn hàng có phân trang. */
    app.get('/shop/orders', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const page = req.query.page ? Number(req.query.page) : 1;
      const data = listMyOrders(db, s.actor, { page, pageSize: 10 });
      const rows = data.orders
        .map(
          (o) =>
            `<li><a href="/shop/orders/${o.id}">Đơn #${o.id}</a> — ${o.total.toLocaleString('vi-VN')} đ — <strong>${escapeHtml(o.status)}</strong></li>`,
        )
        .join('');
      res
        .type('html')
        .send(
          `<!doctype html><meta charset="utf-8"><title>Lịch sử đơn hàng</title><link rel="stylesheet" href="/theme.css"><main><a href="/shop">← Danh mục</a><h1>Lịch sử đơn hàng</h1><ul>${rows || '<li>Chưa có đơn hàng.</li>'}</ul><p>Trang ${data.page}/${data.totalPages}</p></main>`,
        );
    });

    /** SHP-032: Trang chi tiết đơn hàng. */
    app.get('/shop/orders/:id', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      const detail = getMyOrderDetail(db, s.actor, Number(req.params.id));
      if (!detail)
        return void res.status(404).type('html').send('<h1>Không tìm thấy đơn hàng</h1>');
      const itemsHtml = detail.items
        .map(
          (i) =>
            `<li>${escapeHtml(i.name ?? `#${i.product_id}`)} × ${i.qty} — ${i.unit_price.toLocaleString('vi-VN')} đ</li>`,
        )
        .join('');
      const histHtml = detail.history
        .map((h) => `<li>${escapeHtml(h.from_status || 'mới')} → ${escapeHtml(h.to_status)}</li>`)
        .join('');
      res
        .type('html')
        .send(
          `<!doctype html><meta charset="utf-8"><title>Đơn #${detail.order.id}</title><link rel="stylesheet" href="/theme.css"><main><a href="/shop/orders">← Lịch sử đơn hàng</a><h1>Đơn #${detail.order.id}</h1><p>Trạng thái: <strong>${escapeHtml(detail.order.status)}</strong> · Tổng: ${detail.order.total.toLocaleString('vi-VN')} đ</p><h2>Mặt hàng</h2><ul>${itemsHtml}</ul><h2>Lịch sử trạng thái</h2><ul>${histHtml}</ul></main>`,
        );
    });

    /** SHP-026: Trang thanh toán nhiều bước (địa chỉ -> phương thức -> xác nhận, quay lui được). */
    app.get('/shop/checkout', needTenant, (_req, res) => {
      res
        .type('html')
        .send(
          `<!doctype html><meta charset="utf-8"><title>Thanh toán</title><link rel="stylesheet" href="/theme.css"><main><h1>Thanh toán nhiều bước</h1><div id="step1"><h2>Bước 1: Địa chỉ</h2><input id="addr" placeholder="Số nhà, đường, quận"><button type="button" onclick="go(2)">Tiếp tục</button></div><div id="step2" hidden><h2>Bước 2: Phương thức</h2><select id="pm"><option value="cod">COD</option><option value="mock_card">Thẻ giả lập</option><option value="wallet">Ví nội bộ</option></select><button type="button" onclick="go(1)">Quay lại</button><button type="button" onclick="go(3)">Tiếp tục</button></div><div id="step3" hidden><h2>Bước 3: Xác nhận</h2><p id="summary"></p><button type="button" onclick="go(2)">Quay lại</button><button type="button" onclick="confirmOrder()">Đặt hàng</button></div><pre id="out"></pre><script>function go(n){[1,2,3].forEach(i=>document.getElementById('step'+i).hidden=i!==n);if(n===3)document.getElementById('summary').textContent=document.getElementById('addr').value+' · '+document.getElementById('pm').value;}async function confirmOrder(){const r=await fetch('/api/checkout/confirm',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({address:document.getElementById('addr').value,paymentMethod:document.getElementById('pm').value})});document.getElementById('out').textContent=r.status+' '+await r.text();}</script></main>`,
        );
    });
  },
};
