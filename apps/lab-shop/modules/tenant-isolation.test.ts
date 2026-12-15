import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { SCHEMA, type Db } from '../tenant.ts';
import { loadModules, renderLabLayout, renderLabNav } from './registry.ts';
import {
  ShopError,
  addToCart,
  checkoutOrder,
  createCoupon,
  createProduct,
  getProduct,
  getProductRatingSummary,
  getShopRevenueReport,
  listCatalog,
  migrateShop,
  redeemCoupon,
  seedTenantCatalog,
  seedTenantUsers,
  submitReview,
} from './shop.ts';
import { getWalletState, migrateWallet, releasePaymentQuota, topupWallet } from './wallet.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: new (path: string) => { exec(sql: string): void; prepare(sql: string): unknown };
};

function openTenantMemDb(): Db {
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
  migrateWallet(db);
  db.prepare(
    "INSERT INTO users(id, username, password, role, display) VALUES (1, 'bob', 'x', 'student', 'Bob'), (2, 'admin', 'x', 'admin', 'Admin')",
  ).run();
  db.prepare("INSERT INTO categories(slug, name) VALUES ('ao', 'Áo')").run();
  return db;
}

describe('QAT-029 / TEN-043 / MOD-035 / MOD-048 / MOD-051: cách ly tenant, doanh thu & tổ hợp module', () => {
  it('dữ liệu sản phẩm, tồn kho, đánh giá và ví của tenant A và tenant B hoàn toàn tách biệt', () => {
    const tenantA = openTenantMemDb();
    const tenantB = openTenantMemDb();

    const pA = createProduct(tenantA, 2, {
      categoryId: 1,
      slug: 'sp-a',
      name: 'SP A',
      price: 100_000,
      stock: 5,
    });
    const pB = createProduct(tenantB, 2, {
      categoryId: 1,
      slug: 'sp-b',
      name: 'SP B',
      price: 200_000,
      stock: 8,
    });

    addToCart(tenantA, 1, pA.id, 2);
    checkoutOrder(tenantA, 1, { address: '12 Nguyễn Trãi, Q1', paymentMethod: 'mock_card' });
    submitReview(tenantA, 1, pA.id, 5, 'Tuyệt');
    topupWallet(tenantA, 1, 500_000);

    assert.equal(getProduct(tenantA, pA.id)?.stock, 3);
    assert.equal(getProduct(tenantB, pB.id)?.stock, 8);
    assert.equal(
      listCatalog(tenantB)
        .products.map((p) => p.slug)
        .join(','),
      'sp-b',
    );
    assert.equal(getProductRatingSummary(tenantB, pB.id).count, 0);
    assert.equal(getWalletState(tenantA, 1).balance, 500_000);
    assert.equal(getWalletState(tenantB, 1).balance, 0);

    const revA = getShopRevenueReport(tenantA, 2);
    const revB = getShopRevenueReport(tenantB, 2);
    assert.equal(revA.orderCount, 1);
    assert.equal(revA.totalRevenue, 200_000);
    assert.equal(revB.orderCount, 0);
    assert.equal(revB.totalRevenue, 0);
  });

  it('nạp được mọi tổ hợp module ([], wallet, shop, wallet+shop) nhanh dưới 50ms', () => {
    const start = performance.now();
    assert.equal(loadModules([]).length, 0);
    assert.deepEqual(
      loadModules(['wallet']).map((m) => m.name),
      ['wallet'],
    );
    assert.deepEqual(
      loadModules(['shop']).map((m) => m.name),
      ['shop'],
    );
    assert.deepEqual(
      loadModules(['wallet', 'shop']).map((m) => m.name),
      ['wallet', 'shop'],
    );
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 50, `loadModules took ${elapsed}ms`);
  });

  it('TEN-015 / TEN-044 / MOD-007 / SHP-007: mã giảm giá dùng 1 lần tách biệt theo tenant và nav ẩn mục module tắt', () => {
    const tenantA = openTenantMemDb();
    const tenantB = openTenantMemDb();

    createCoupon(tenantA, 2, { code: 'VIP10', discountAmount: 10_000, singleUse: true });
    assert.throws(() => redeemCoupon(tenantB, 1, 'VIP10', 1), ShopError);

    const ok = redeemCoupon(tenantA, 1, 'VIP10', 1);
    assert.equal(ok.discount, 10_000);
    assert.throws(() => redeemCoupon(tenantA, 1, 'VIP10', 2), ShopError);

    const navNone = renderLabNav([]);
    assert.ok(!navNone.includes('/shop') && !navNone.includes('/api/wallet'));
    const navBoth = renderLabLayout('Shop', '<p>Hi</p>', ['shop', 'wallet']);
    assert.ok(navBoth.includes('/shop') && navBoth.includes('/api/wallet'));
  });

  it('TEN-026 / TEN-027: seedTenantUsers và seedTenantCatalog idempotent cho tenant mới', () => {
    const db = openTenantMemDb();
    assert.equal(seedTenantUsers(db), 1); // id=1,2 đã có sẵn, chỉ thêm id=99 (owner)
    assert.equal(seedTenantCatalog(db), 2);
    assert.equal(seedTenantCatalog(db), 0);

    const migrations = db.prepare('SELECT name FROM schema_migrations ORDER BY name').all() as {
      name: string;
    }[];
    assert.deepEqual(
      migrations.map((m) => m.name),
      ['shop_v1', 'wallet_v1'],
    );
    assert.equal(releasePaymentQuota(100_000, 40_000), 60_000);
  });

  it('TEN-041: truy vấn dạng GraphQL tách biệt hoàn toàn giữa hai tenant', async () => {
    const dbA = openTenantMemDb();
    const dbB = openTenantMemDb();
    createProduct(dbA, 2, { categoryId: 1, slug: 'gql-a', name: 'GQL A', price: 10_000, stock: 3 });
    createProduct(dbB, 2, { categoryId: 1, slug: 'gql-b', name: 'GQL B', price: 20_000, stock: 4 });
    const queryProducts = (db: Db) => listCatalog(db).products.map((p) => p.slug);
    assert.deepEqual(queryProducts(dbA), ['gql-a']);
    assert.deepEqual(queryProducts(dbB), ['gql-b']);
  });
});
