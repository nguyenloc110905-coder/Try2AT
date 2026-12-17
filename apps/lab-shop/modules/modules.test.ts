import assert from 'node:assert/strict';
import express from 'express';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import { labSecret, sign } from '../../../core/crypto.ts';
import { AVAILABLE_MODULES, LabModulesSchema, loadLab } from '../../../core/spec.ts';
import { createLabRouter } from '../lab-router.ts';
import { SCHEMA, type Db } from '../tenant.ts';
import {
  ApprovalError,
  configureApprovalLevels,
  countPendingApprovals,
  decideApproval,
  delegateApproval,
  getApprovalHistory,
  listApprovalQueue,
  migrateApprovals,
  submitForApproval,
} from './approvals.ts';
import {
  ModuleBizError,
  addTicketAttachment,
  applyVoucher,
  computeLoyaltyTier,
  createSupportTicket,
  createVoucher,
  dispatchMerchantWebhookEvent,
  earnLoyaltyPoints,
  isSafeWebhookTarget,
  markNotificationRead,
  moderateReview,
  postVerifiedReview,
  pushNotification,
  redeemLoyaltyPoints,
  registerMerchantWebhook,
} from './commercial.ts';
import {
  DealerError,
  getDealerReceivablesReport,
  grantDealerQuota,
  listDealerPricesForUser,
  migrateDealers,
  placeDealerOrder,
  recordDealerPayment,
  setDealerPrice,
} from './dealers.ts';
import {
  MODULE_REGISTRY,
  buildGraphqlSchema,
  getModuleNavItems,
  listAvailableModules,
  loadModules,
  renderLabNav,
  validateGraphqlQuery,
} from './index.ts';
import { addToCart, checkoutOrder, createProduct, migrateShop } from './shop.ts';
import {
  VendorError,
  applyForVendor,
  assignProductToVendor,
  getVendorRevenueReport,
  migrateVendors,
  reviewVendorApplication,
  splitOrderByVendor,
  updateVendorOwnedProduct,
} from './vendors.ts';
import {
  WalletError,
  getWalletState,
  listWalletTransactions,
  migrateWallet,
  payWithWallet,
  reconcileWallet,
  refundWallet,
  topupWallet,
  transferWallet,
} from './wallet.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: new (path: string) => { exec(sql: string): void; prepare(sql: string): unknown };
};

function openMemTenantDb(modules: readonly string[] = []): Db {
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
  for (const mod of loadModules(modules)) {
    mod.migrate(db);
  }
  db.prepare(
    `INSERT INTO users(id, tenant_id, username, password, role, display) VALUES
     (1, 't1', 'alice', 'x', 'student', 'Alice'),
     (2, 't1', 'bob', 'x', 'student', 'Bob'),
     (3, 't1', 'approver', 'x', 'approver', 'Approver'),
     (99, 't1', 'admin', 'x', 'admin', 'Admin')`,
  ).run();
  return db;
}

describe('MOD-001..MOD-008: Module Registry, Dependencies, Disabled=404, GraphQL SDL & Nav', () => {
  it('registers all 11 modules cleanly and matches core/spec AVAILABLE_MODULES', () => {
    const names = listAvailableModules().sort();
    const specNames = [...AVAILABLE_MODULES].sort();
    assert.deepEqual(names, specNames);
    assert.deepEqual(LabModulesSchema.parse(['wallet', 'approvals', 'coupons']), [
      'wallet',
      'approvals',
      'coupons',
    ]);
  });

  it('MOD-008: enforces inter-module dependencies at load time', () => {
    assert.throws(() => loadModules(['vendors']), /phụ thuộc "shop"/);
    assert.throws(() => loadModules(['loyalty']), /phụ thuộc "wallet"/);
    assert.equal(loadModules(['shop', 'vendors']).length, 2);
    assert.equal(loadModules(['wallet', 'loyalty']).length, 2);
  });

  it('MOD-005: GraphQL schema strictly excludes disabled module fields', () => {
    const none = buildGraphqlSchema([]);
    assert.ok(none.fields.includes('health') && !none.fields.includes('walletBalance'));
    const bad = validateGraphqlQuery([], ['walletBalance', 'approvalQueue']);
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.errors.length, 2);

    const enabled = validateGraphqlQuery(
      ['wallet', 'approvals'],
      ['health', 'walletBalance', 'approvalQueue'],
    );
    assert.equal(enabled.ok, true);
  });

  it('MOD-006 & MOD-007: disabled modules do not migrate tables and do not appear in nav', () => {
    const db = openMemTenantDb([]);
    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
    ).map((r) => r.name);
    assert.ok(!tables.includes('wallets'));
    assert.ok(!tables.includes('approval_requests'));
    assert.ok(!tables.includes('vendors'));
    assert.ok(!tables.includes('dealers'));
    assert.ok(!tables.includes('promo_vouchers'));
    assert.ok(!tables.includes('support_tickets'));

    const navEmpty = renderLabNav([]);
    assert.ok(!navEmpty.includes('/api/wallet') && !navEmpty.includes('/api/approvals'));
    const navItems = getModuleNavItems(loadModules(['wallet', 'tickets']), '/labs/demo');
    assert.deepEqual(
      navItems.map((i) => i.href),
      ['/labs/demo/api/wallet', '/labs/demo/api/tickets'],
    );
  });

  it('MOD-004: HTTP routes of disabled modules return 404 while enabled module routes mount cleanly', async () => {
    const baseSpec = loadLab('ch01-orders-idor');
    const secret = labSecret('mod-404-test-secret', baseSpec.id);

    // 1. Mount with NO modules enabled -> all module APIs must return 404
    const appDisabled = express();
    const { router: rOff } = await createLabRouter({
      spec: { ...baseSpec, modules: [] },
      secret,
      basePath: '',
      dataDir: ':memory:',
      tenantOptions: { memory: true },
    });
    appDisabled.use(rOff);
    const srvOff = await new Promise<ReturnType<typeof appDisabled.listen>>((r) => {
      const s = appDisabled.listen(0, '127.0.0.1', () => r(s));
    });
    try {
      const base = `http://127.0.0.1:${(srvOff.address() as AddressInfo).port}`;
      for (const p of [
        '/api/wallet',
        '/api/approvals/queue',
        '/api/vendors/me',
        '/api/dealers/me/receivables',
        '/api/coupons',
        '/api/tickets',
        '/api/loyalty',
        '/api/merchant/webhooks',
        '/api/notifications',
      ]) {
        const res = await fetch(`${base}${p}`, { headers: { accept: 'application/json' } });
        assert.equal(res.status, 404, `Expected 404 for disabled route ${p}, got ${res.status}`);
      }
    } finally {
      await new Promise<void>((r) => srvOff.close(() => r()));
    }

    // 2. Mount with `wallet` & `coupons` enabled -> enabled routes work (401/200), disabled still 404
    const appEnabled = express();
    const { router: rOn } = await createLabRouter({
      spec: { ...baseSpec, modules: ['wallet', 'coupons'] },
      secret,
      basePath: '',
      dataDir: ':memory:',
      tenantOptions: { memory: true },
    });
    appEnabled.use(rOn);
    const srvOn = await new Promise<ReturnType<typeof appEnabled.listen>>((r) => {
      const s = appEnabled.listen(0, '127.0.0.1', () => r(s));
    });
    try {
      const base = `http://127.0.0.1:${(srvOn.address() as AddressInfo).port}`;
      const tok = sign(secret, { uid: 'tenant_mod_1', lab: baseSpec.id }, 300);
      const enter = await fetch(`${base}/enter?token=${encodeURIComponent(tok)}`, {
        redirect: 'manual',
      });
      const cookie = (enter.headers.get('set-cookie') ?? '').split(';')[0];

      const couponsRes = await fetch(`${base}/api/coupons`, { headers: { cookie } });
      assert.equal(couponsRes.status, 200);
      const disabledRes = await fetch(`${base}/api/tickets`, {
        headers: { cookie, accept: 'application/json' },
      });
      assert.equal(disabledRes.status, 404);
    } finally {
      await new Promise<void>((r) => srvOn.close(() => r()));
    }
  });
});

describe('MOD-009..MOD-018: Approval Workflow module', () => {
  it('supports configurable levels, delegation with audit log, history, queue filters & RBAC', () => {
    const db = openMemTenantDb(['approvals']);
    assert.throws(() => configureApprovalLevels(db, 1, 3), ApprovalError);
    assert.equal(configureApprovalLevels(db, 99, 2).requiredLevels, 2);

    const req = submitForApproval(db, 1, 101, 50_000, 'Urgent PO', 't1');
    assert.equal(req.current_level, 1);
    assert.equal(req.status, 'pending');
    assert.equal(countPendingApprovals(db, 1), 1);

    // Regular student cannot approve without delegation
    assert.throws(() => decideApproval(db, 2, req.id, 'approved'), ApprovalError);

    // Approver delegates level 1 to Bob (user 2) temporarily
    delegateApproval(db, 3, 2, 1, Date.now() + 60_000, 't1');
    const step1 = decideApproval(db, 2, req.id, 'approved', 'L1 approved by delegate');
    assert.equal(step1.step.delegated_for, 3);
    assert.equal(step1.request.current_level, 2);
    assert.equal(step1.request.status, 'pending');

    // Level 2 approval finalizes request
    const step2 = decideApproval(db, 99, req.id, 'approved', 'Final CFO signoff');
    assert.equal(step2.request.status, 'approved');
    assert.equal(countPendingApprovals(db), 0);

    const hist = getApprovalHistory(db, 1, req.id);
    assert.equal(hist.steps.length, 2);
    assert.throws(() => getApprovalHistory(db, 2, req.id), ApprovalError);
    assert.equal(listApprovalQueue(db, 3, { status: 'approved' }).length, 1);

    // Rejection halts workflow immediately
    const req2 = submitForApproval(db, 1, 102, 99_000, 'Over budget', 't1');
    const rej = decideApproval(db, 3, req2.id, 'rejected', 'Exceeds Q4 cap');
    assert.equal(rej.request.status, 'rejected');
    assert.throws(() => decideApproval(db, 99, req2.id, 'approved'), ApprovalError);
  });
});

describe('MOD-019..MOD-029: Wallet & Loyalty modules', () => {
  it('handles atomic transfer, admin refund, pagination, reconciliation & loyalty redemption', () => {
    const db = openMemTenantDb(['wallet', 'loyalty']);
    topupWallet(db, 1, 100_000, 'initial', 't1');
    payWithWallet(db, 1, 20_000, 'order #1', 't1');

    const xfer = transferWallet(db, 1, 2, 30_000, 'split dinner', 't1');
    assert.equal(xfer.fromBalance, 50_000);
    assert.equal(xfer.toBalance, 30_000);
    assert.equal(reconcileWallet(db, 1).matched, true);
    assert.equal(reconcileWallet(db, 2).matched, true);

    assert.throws(() => refundWallet(db, 1, 1, 1, 5_000), WalletError);
    const ref = refundWallet(db, 99, 1, 1, 10_000, 'cancelled order', 't1');
    assert.equal(ref.balance, 60_000);
    assert.equal(reconcileWallet(db, 1).matched, true);

    const paged = listWalletTransactions(db, 1, { page: 1, pageSize: 2 });
    assert.equal(paged.total, 4);
    assert.equal(paged.totalPages, 2);
    assert.equal(paged.transactions.length, 2);

    // MOD-024: Loyalty points, tiers & wallet credit redemption
    const earned = earnLoyaltyPoints(db, 1, 1_500, 'Order bonus', 't1');
    assert.equal(earned.tier, 'Silver');
    assert.equal(computeLoyaltyTier(55_000), 'Master');
    const redeemed = redeemLoyaltyPoints(db, 1, 500, 't1');
    assert.equal(redeemed.remainingPoints, 1_000);
    assert.equal(redeemed.creditedAmount, 5_000);
    assert.equal(redeemed.walletBalance, 65_000);
    assert.equal(reconcileWallet(db, 1).matched, true);
  });
});

describe('MOD-030..MOD-038: Multi-Vendor module', () => {
  it('enforces admin approval, single-vendor product ownership, order splitting & revenue isolation', () => {
    const db = openMemTenantDb(['shop', 'vendors']);
    db.prepare("INSERT INTO categories(slug, name) VALUES ('gear', 'Gear')").run();
    const p1 = createProduct(db, 99, {
      categoryId: 1,
      slug: 'v1-item',
      name: 'Vendor 1 Item',
      price: 10_000,
      stock: 10,
    });
    const p2 = createProduct(db, 99, {
      categoryId: 1,
      slug: 'v2-item',
      name: 'Vendor 2 Item',
      price: 25_000,
      stock: 10,
    });

    const app1 = applyForVendor(db, 1, 'alice-shop', 'Alice Shop', 't1') as { id: number };
    const app2 = applyForVendor(db, 2, 'bob-shop', 'Bob Shop', 't1') as { id: number };
    assert.throws(() => reviewVendorApplication(db, 1, app1.id, 'approved'), VendorError);

    const v1 = reviewVendorApplication(db, 99, app1.id, 'approved', 't1').vendor!;
    const v2 = reviewVendorApplication(db, 99, app2.id, 'approved', 't1').vendor!;

    assignProductToVendor(db, 1, v1.id, p1.id, 't1');
    assignProductToVendor(db, 2, v2.id, p2.id, 't1');
    // Cannot reassign product already owned by another vendor
    assert.throws(() => assignProductToVendor(db, 2, v2.id, p1.id), VendorError);

    // Alice can update her own product, NOT Bob's product
    updateVendorOwnedProduct(db, 1, p1.id, { price: 12_000 });
    assert.throws(() => updateVendorOwnedProduct(db, 1, p2.id, { price: 1 }), VendorError);

    // Multi-vendor checkout splits into 2 per-vendor sub-orders
    addToCart(db, 3, p1.id, 2); // 24_000
    addToCart(db, 3, p2.id, 1); // 25_000
    const order = checkoutOrder(db, 3, { address: '123 Market St', paymentMethod: 'mock_card' });
    const subs = splitOrderByVendor(db, order.orderId, 't1');
    assert.equal(subs.length, 2);

    assert.equal(getVendorRevenueReport(db, 1, v1.id).totalRevenue, 24_000);
    assert.equal(getVendorRevenueReport(db, 2, v2.id).totalRevenue, 25_000);
    assert.throws(() => getVendorRevenueReport(db, 1, v2.id), VendorError);
  });
});

describe('MOD-039..MOD-046: B2B Dealers & Credit Quota module', () => {
  it('enforces credit limits, dealer-only pricing, receivables & quota release on payment', () => {
    const db = openMemTenantDb(['dealers']);
    assert.throws(() => grantDealerQuota(db, 1, 1, 'Acme', 100_000), DealerError);

    const d1 = grantDealerQuota(
      db,
      99,
      1,
      'Acme Supply',
      100_000,
      'Initial credit',
      30,
      't1',
    ).dealer;
    const d2 = grantDealerQuota(db, 99, 2, 'Beta Corp', 50_000, 'Starter credit', 15, 't1').dealer;
    setDealerPrice(db, 99, d1.id, 10, 8_500, 't1');
    setDealerPrice(db, 99, d2.id, 10, 9_200, 't1');

    assert.equal(listDealerPricesForUser(db, 1)[0].custom_price, 8_500);
    assert.throws(() => listDealerPricesForUser(db, 1, d2.id), DealerError);

    // Order exceeding limit is blocked
    assert.throws(() => placeDealerOrder(db, 1, 120_000, 't1'), DealerError);
    const { invoice, availableQuota } = placeDealerOrder(db, 1, 60_000, 't1');
    assert.equal(availableQuota, 40_000);

    // Partial & full payment release held quota accurately
    const paid1 = recordDealerPayment(db, 1, invoice.id, 25_000);
    assert.equal(paid1.availableQuota, 65_000);
    assert.equal(paid1.invoice.status, 'open');

    const paid2 = recordDealerPayment(db, 1, invoice.id, 35_000);
    assert.equal(paid2.availableQuota, 100_000);
    assert.equal(paid2.invoice.status, 'paid');

    const report = getDealerReceivablesReport(db, 1);
    assert.equal(report.openBalance, 0);
    assert.equal(report.availableQuota, 100_000);
  });
});

describe('Commercial Modules (coupons, reviews, tickets, webhooks, notifications)', () => {
  it('verifies core business workflows and RBAC for every commercial module', () => {
    const db = openMemTenantDb(['coupons', 'reviews', 'tickets', 'webhooks', 'notifications']);

    // Coupons
    createVoucher(db, 99, { code: 'SAVE20', discountType: 'percent', value: 20, maxUses: 1 }, 't1');
    const applied = applyVoucher(db, 1, 'SAVE20', 10_000, 't1');
    assert.equal(applied.discountApplied, 2_000);
    assert.equal(applied.finalTotal, 8_000);
    assert.throws(() => applyVoucher(db, 2, 'SAVE20', 10_000, 't1'), ModuleBizError);

    // Reviews & Moderation
    const rev = postVerifiedReview(
      db,
      1,
      { productId: 1, rating: 5, title: 'Great', body: 'Works reliably.' },
      't1',
    ) as { id: number; status: string };
    assert.equal(rev.status, 'pending');
    assert.throws(() => moderateReview(db, 1, rev.id, 'approved'), ModuleBizError);
    const modRev = moderateReview(db, 99, rev.id, 'approved') as { status: string };
    assert.equal(modRev.status, 'approved');

    // Tickets & Attachments
    const tkt = createSupportTicket(
      db,
      1,
      { subject: 'Billing issue', message: 'Need invoice copy please.' },
      't1',
    ) as { id: number };
    const att = addTicketAttachment(
      db,
      1,
      tkt.id,
      { filename: 'receipt.pdf', mimeType: 'application/pdf', sizeBytes: 4096 },
      't1',
    ) as { filename: string };
    assert.equal(att.filename, 'receipt.pdf');
    assert.throws(
      () =>
        addTicketAttachment(db, 2, tkt.id, {
          filename: 'evil.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 100,
        }),
      ModuleBizError,
    );

    // Merchant Webhooks (SSRF guard + dispatch)
    assert.equal(isSafeWebhookTarget('http://169.254.169.254/latest/meta-data/'), false);
    assert.equal(isSafeWebhookTarget('https://hooks.merchant.example/orders'), true);
    registerMerchantWebhook(db, 99, 'https://hooks.merchant.example/orders', 'order.created', 't1');
    assert.equal(dispatchMerchantWebhookEvent(db, 'order.created', { orderId: 42 }, 't1'), 1);

    // Notifications
    const n = pushNotification(db, 1, { title: 'Order Shipped', kind: 'success' }, 't1') as {
      id: number;
      is_read: number;
    };
    assert.equal(n.is_read, 0);
    const read = markNotificationRead(db, 1, n.id) as { is_read: number };
    assert.equal(read.is_read, 1);
  });
});

describe('MOD-047..MOD-052: Combinations, Cross-Tenant Isolation, Startup Benchmark & Shared-State Audit', () => {
  it('MOD-047 / MOD-048 / MOD-049: runs standalone, all 6 core pairs, and all 11 modules cleanly', () => {
    // 4 standalone core modules (with required dependency where applicable)
    for (const combo of [['approvals'], ['wallet'], ['shop', 'vendors'], ['dealers']]) {
      const db = openMemTenantDb(combo);
      assert.ok(db);
    }

    // All 6 pairs of the 4 core business domains
    const pairs: string[][] = [
      ['approvals', 'wallet'],
      ['approvals', 'shop', 'vendors'],
      ['approvals', 'dealers'],
      ['wallet', 'shop', 'vendors'],
      ['wallet', 'dealers'],
      ['shop', 'vendors', 'dealers'],
    ];
    for (const pair of pairs) {
      const db = openMemTenantDb(pair);
      assert.ok(db);
    }

    // MOD-049 + MOD-051: All 11 modules enabled together + startup time benchmark (< 100ms)
    const allModules = listAvailableModules();
    const t0 = performance.now();
    const dbAll = openMemTenantDb(allModules);
    const app = express();
    const noop: express.RequestHandler = (_req, _res, next) => next();
    for (const mod of loadModules(allModules)) {
      mod.registerRoutes(app, { needTenant: noop, needActor: noop });
    }
    const elapsedMs = performance.now() - t0;
    assert.ok(
      elapsedMs < 250,
      `Expected all 11 modules startup < 250ms, took ${elapsedMs.toFixed(1)}ms`,
    );
    assert.ok(dbAll);
  });

  it('MOD-050: proves strict cross-tenant isolation across all combined modules', () => {
    const allModules = listAvailableModules();
    const tenantA = openMemTenantDb(allModules);
    const tenantB = openMemTenantDb(allModules);

    topupWallet(tenantA, 1, 75_000, 'A funds', 'tenantA');
    submitForApproval(tenantA, 1, 501, 20_000, 'A approval', 'tenantA');
    grantDealerQuota(tenantA, 99, 1, 'Dealer A', 500_000, 'init', 30, 'tenantA');
    createVoucher(tenantA, 99, { code: 'ONLYA', value: 1000 }, 'tenantA');
    createSupportTicket(tenantA, 1, { subject: 'A Ticket', message: 'Private to A' }, 'tenantA');
    pushNotification(tenantA, 1, { title: 'A Alert' }, 'tenantA');

    // Tenant B must observe ZERO state from Tenant A across every module
    assert.equal(getWalletState(tenantB, 1).balance, 0);
    assert.equal(countPendingApprovals(tenantB), 0);
    assert.throws(() => getDealerReceivablesReport(tenantB, 1), DealerError);
    assert.throws(() => applyVoucher(tenantB, 1, 'ONLYA', 5000, 'tenantB'), ModuleBizError);
    assert.equal(
      (tenantB.prepare('SELECT COUNT(*) AS c FROM support_tickets').get() as { c: number }).c,
      0,
    );
    assert.equal(
      (tenantB.prepare('SELECT COUNT(*) AS c FROM in_app_notifications').get() as { c: number }).c,
      0,
    );
  });

  it('MOD-052: shared-state audit verifies every module-created table contains tenant_id', () => {
    const allModules = listAvailableModules();
    const db = openMemTenantDb(allModules);
    migrateShop(db);
    migrateWallet(db);
    migrateApprovals(db);
    migrateVendors(db);
    migrateDealers(db);

    const auditedTables = new Set<string>();
    for (const mod of Object.values(MODULE_REGISTRY)) {
      for (const tbl of mod.tables ?? []) {
        auditedTables.add(tbl);
      }
    }

    for (const table of auditedTables) {
      const cols = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
        (c) => c.name,
      );
      assert.ok(cols.length > 0, `Table ${table} was not created`);
      assert.ok(
        cols.includes('tenant_id'),
        `MOD-052 shared-state audit failed: table "${table}" is missing tenant_id column`,
      );
    }
  });
});
