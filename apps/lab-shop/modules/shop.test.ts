import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import express from 'express';
import { SCHEMA, type Db } from '../tenant.ts';
import { loadModules } from './registry.ts';
import {
  ORDER_TRANSITIONS,
  ShopError,
  addToCart,
  checkoutOrder,
  createProduct,
  getCart,
  getMyOrderDetail,
  getProduct,
  getProductRatingSummary,
  listAllOrders,
  listCatalog,
  listMyOrders,
  migrateShop,
  removeCartItem,
  submitReview,
  transitionOrderStatus,
  updateCartItem,
  updateProduct,
} from './shop.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: new (path: string) => { exec(sql: string): void; prepare(sql: string): unknown };
};

function openShopTestDb(): Db {
  const raw = new DatabaseSync(':memory:');
  const adapter = {
    exec: (sql: string) => raw.exec(sql),
    prepare: (sql: string) => raw.prepare(sql),
    transaction: <T extends (...args: never[]) => unknown>(fn: T) => {
      return (...args: Parameters<T>): ReturnType<T> => {
        raw.exec('BEGIN');
        try {
          const out = fn(...args);
          raw.exec('COMMIT');
          return out as ReturnType<T>;
        } catch (err) {
          raw.exec('ROLLBACK');
          throw err;
        }
      };
    },
  };
  const db = adapter as unknown as Db;
  db.exec(SCHEMA);
  migrateShop(db);
  db.prepare("INSERT INTO categories(slug, name) VALUES ('ao', 'Áo thun')").run();
  db.prepare(
    "INSERT INTO products(category_id, slug, name, description, price, stock, image_url) VALUES (1, 'ao-den', 'Áo đen', 'Vải cotton', 120000, 5, '/img/ao-den.png')",
  ).run();
  db.prepare(
    "INSERT INTO products(category_id, slug, name, description, price, stock, image_url) VALUES (1, 'ao-trang', 'Áo trắng', 'Vải mát', 150000, 3, '/img/ao-trang.png')",
  ).run();
  return db;
}

describe('SHP-010 / SHP-019 / SHP-022: schema, danh mục & chi tiết sản phẩm', () => {
  it('migrateShop tạo đủ bảng và bổ sung cột cho orders', () => {
    const db = openShopTestDb();
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('categories','products','cart_items','order_items') ORDER BY name",
      )
      .all() as { name: string }[];
    assert.deepEqual(
      tables.map((t) => t.name),
      ['cart_items', 'categories', 'order_items', 'products'],
    );
    const cols = (db.prepare('PRAGMA table_info(orders)').all() as { name: string }[]).map(
      (c) => c.name,
    );
    assert.ok(cols.includes('shipping_address'));
    assert.ok(cols.includes('payment_method'));
  });

  it('listCatalog và getProduct trả về ảnh, giá, mô tả, tồn kho', () => {
    const db = openShopTestDb();
    const cat = listCatalog(db, { category: 'ao' });
    assert.equal(cat.categories.length, 1);
    assert.equal(cat.products.length, 2);
    const [firstProduct] = cat.products;
    assert.ok(firstProduct);
    assert.equal(firstProduct.image_url, '/img/ao-den.png');

    const p = getProduct(db, 1);
    assert.ok(p);
    assert.equal(p.description, 'Vải cotton');
    assert.equal(p.stock, 5);
    assert.equal(p.price, 120_000);
  });

  it('loadModules nạp được shop cùng wallet và đăng ký route không lỗi', () => {
    const mods = loadModules(['wallet', 'shop']);
    assert.deepEqual(
      mods.map((m) => m.name),
      ['wallet', 'shop'],
    );
    const app = express();
    const noop: express.RequestHandler = (_q, _r, next) => next();
    for (const m of mods) m.registerRoutes(app, { needTenant: noop, needActor: noop });
  });
});

describe('SHP-023 / SHP-026 / SHP-027: giỏ hàng & thanh toán giả lập', () => {
  it('addToCart, updateCartItem, removeCartItem tính tổng tiền đúng và kiểm tồn kho', () => {
    const db = openShopTestDb();
    let cart = addToCart(db, 1, 1, 2);
    assert.equal(cart.total, 240_000);

    cart = addToCart(db, 1, 2, 1);
    assert.equal(cart.total, 390_000);

    cart = updateCartItem(db, 1, 1, 3);
    assert.equal(cart.total, 510_000);

    assert.throws(() => updateCartItem(db, 1, 1, 99), ShopError);

    cart = removeCartItem(db, 1, 2);
    assert.equal(cart.items.length, 1);
    assert.equal(cart.total, 360_000);
  });

  it('checkoutOrder trừ tồn kho, tạo order + order_items, đổi trạng thái và xoá giỏ', () => {
    const db = openShopTestDb();
    addToCart(db, 1, 1, 2);
    addToCart(db, 1, 2, 1);

    const res = checkoutOrder(db, 1, { address: '123 Lê Lợi, Q1', paymentMethod: 'mock_card' });
    assert.equal(res.total, 390_000);
    assert.equal(res.status, 'paid');

    assert.equal(getCart(db, 1).items.length, 0);
    assert.equal(getProduct(db, 1)?.stock, 3);
    assert.equal(getProduct(db, 2)?.stock, 2);

    const items = db
      .prepare('SELECT product_id, qty, unit_price FROM order_items WHERE order_id = ?')
      .all(res.orderId) as {
      product_id: number;
      qty: number;
      unit_price: number;
    }[];
    assert.equal(items.length, 2);
  });
});

describe('SHP-012 / SHP-020 / SHP-031 / SHP-032 / SHP-033 / SHP-036: tìm kiếm, phân trang, đơn hàng & đánh giá', () => {
  it('listCatalog tìm theo tên/mô tả và phân trang chính xác', () => {
    const db = openShopTestDb();
    const s = listCatalog(db, { q: 'cotton', page: 1, pageSize: 1 });
    assert.equal(s.total, 1);
    const [searchedProduct] = s.products;
    assert.ok(searchedProduct);
    assert.equal(searchedProduct.slug, 'ao-den');

    const p2 = listCatalog(db, { page: 2, pageSize: 1 });
    assert.equal(p2.total, 2);
    assert.equal(p2.totalPages, 2);
    assert.equal(p2.products.length, 1);
  });

  it('listMyOrders, getMyOrderDetail và transitionOrderStatus đúng quyền và chặn chuyển sai trạng thái', () => {
    const db = openShopTestDb();
    addToCart(db, 1, 1, 1);
    const o = checkoutOrder(db, 1, { address: '45 Hai Bà Trưng, Q1', paymentMethod: 'mock_card' });

    const hist = listMyOrders(db, 1, { page: 1, pageSize: 5 });
    assert.equal(hist.total, 1);
    assert.equal(listMyOrders(db, 2).total, 0);

    assert.equal(getMyOrderDetail(db, 2, o.orderId), null);
    assert.ok(ORDER_TRANSITIONS.paid);
    assert.ok(ORDER_TRANSITIONS.paid.includes('shipping'));
    assert.throws(() => transitionOrderStatus(db, o.orderId, 'delivered'), ShopError);

    const s1 = transitionOrderStatus(db, o.orderId, 'shipping');
    assert.equal(s1.status, 'shipping');
    const detail = getMyOrderDetail(db, 1, o.orderId);
    assert.ok(detail);
    assert.equal(detail.items.length, 1);
    assert.deepEqual(
      detail.history.map((h) => h.to_status),
      ['paid', 'shipping'],
    );
  });

  it('submitReview & getProductRatingSummary chấm sao 1..5 và tính trung bình đúng', () => {
    const db = openShopTestDb();
    assert.throws(() => submitReview(db, 1, 1, 6, 'quá'), ShopError);
    submitReview(db, 1, 1, 5, 'Rất tốt');
    submitReview(db, 2, 1, 4, 'Ổn');
    const summary = getProductRatingSummary(db, 1);
    assert.equal(summary.count, 2);
    assert.equal(summary.average, 4.5);
  });

  it('createProduct, updateProduct và listAllOrders chặn user thường và cho admin thao tác', () => {
    const db = openShopTestDb();
    db.prepare(
      "INSERT INTO users(id, username, password, role, display) VALUES (1, 'bob', 'x', 'student', 'Bob'), (2, 'admin', 'x', 'admin', 'Admin')",
    ).run();

    assert.throws(
      () =>
        createProduct(db, 1, { categoryId: 1, slug: 'mu', name: 'Mũ', price: 50_000, stock: 2 }),
      ShopError,
    );
    const created = createProduct(db, 2, {
      categoryId: 1,
      slug: 'mu',
      name: 'Mũ',
      price: 50_000,
      stock: 2,
    });
    assert.equal(created.slug, 'mu');

    const updated = updateProduct(db, 2, created.id, { price: 55_000, stock: 4 });
    assert.equal(updated.price, 55_000);
    assert.equal(updated.stock, 4);

    addToCart(db, 1, created.id, 1);
    checkoutOrder(db, 1, { address: '78 Nguyễn Huệ, Q1', paymentMethod: 'cod' });
    assert.equal(listAllOrders(db, 2).length, 1);
    assert.equal(listAllOrders(db, 2, 'pending').length, 1);
  });
});
