import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import express from 'express';
import { AVAILABLE_MODULES, LabModulesSchema, loadLab } from '../../../core/spec.ts';
import type { Db } from '../tenant.ts';
import { loadModules } from './registry.ts';
import {
  WalletError,
  getWalletState,
  migrateWallet,
  payWithWallet,
  reconcileWallet,
  topupWallet,
} from './wallet.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: new (path: string) => { exec(sql: string): void; prepare(sql: string): unknown };
};

function openTestDb(): Db {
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
  return adapter as unknown as Db;
}

describe('MOD-002 / MOD-003: khai báo & nạp module lab', () => {
  it('LabModulesSchema chấp nhận module hợp lệ, từ chối module lạ hoặc sai kiểu', () => {
    assert.ok(AVAILABLE_MODULES.includes('wallet'));
    assert.deepEqual(LabModulesSchema.parse(undefined), []);
    assert.deepEqual(LabModulesSchema.parse(['wallet']), ['wallet']);
    assert.equal(LabModulesSchema.safeParse(['unknown-mod']).success, false);
    assert.equal(LabModulesSchema.safeParse('wallet').success, false);
  });

  it('loadLab đọc được lab.yaml có modules mặc định', () => {
    const spec = loadLab('ch01-orders-idor');
    assert.deepEqual(spec.modules, []);
  });

  it('loadModules nạp đúng module đã đăng ký, bỏ trùng lặp và báo lỗi module lạ', () => {
    const mods = loadModules(['wallet', 'wallet']);
    assert.equal(mods.length, 1);
    const [mod] = mods;
    assert.ok(mod);
    assert.equal(mod.name, 'wallet');
    assert.throws(() => loadModules(['nonexistent']), /Module không tồn tại/);

    const app = express();
    const noop: express.RequestHandler = (_q, _r, next) => next();
    mod.registerRoutes(app, { needTenant: noop, needActor: noop });
    assert.ok(app);
  });
});

describe('MOD-019 / MOD-020 / MOD-021: sơ đồ ví, nạp tiền và thanh toán', () => {
  it('migrateWallet tạo đủ bảng wallets và wallet_transactions (idempotent)', () => {
    const db = openTestDb();
    migrateWallet(db);
    migrateWallet(db);
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('wallets','wallet_transactions') ORDER BY name",
      )
      .all() as { name: string }[];
    assert.deepEqual(
      tables.map((t) => t.name),
      ['wallet_transactions', 'wallets'],
    );
  });

  it('topupWallet tăng số dư đúng và ghi giao dịch topup', () => {
    const db = openTestDb();
    migrateWallet(db);

    assert.throws(() => topupWallet(db, 1, 0), WalletError);
    assert.throws(() => topupWallet(db, 1, -50), WalletError);
    assert.throws(() => topupWallet(db, 1, 12.5), WalletError);

    const r1 = topupWallet(db, 1, 50_000, 'nạp lần 1');
    assert.equal(r1.balance, 50_000);
    assert.equal(r1.transaction.kind, 'topup');
    assert.equal(r1.transaction.amount, 50_000);
    assert.equal(r1.transaction.balance_after, 50_000);

    const r2 = topupWallet(db, 1, 25_000, 'nạp lần 2');
    assert.equal(r2.balance, 75_000);

    const state = getWalletState(db, 1);
    assert.equal(state.balance, 75_000);
    assert.equal(state.transactions.length, 2);
  });

  it('payWithWallet trừ tiền đúng và từ chối khi không đủ số dư (không bao giờ âm)', () => {
    const db = openTestDb();
    migrateWallet(db);

    assert.throws(
      () => payWithWallet(db, 2, 10_000),
      (err: unknown) => {
        return err instanceof WalletError && err.status === 400 && /không đủ/.test(err.message);
      },
    );

    topupWallet(db, 2, 40_000);
    const paid = payWithWallet(db, 2, 15_000, 'thanh toán đơn #1');
    assert.equal(paid.balance, 25_000);
    assert.equal(paid.transaction.kind, 'payment');
    assert.equal(paid.transaction.amount, 15_000);
    assert.equal(paid.transaction.balance_after, 25_000);

    assert.throws(
      () => payWithWallet(db, 2, 30_000),
      (err: unknown) => {
        return err instanceof WalletError && err.status === 400;
      },
    );
    assert.equal(getWalletState(db, 2).balance, 25_000);

    const rec = reconcileWallet(db, 2);
    assert.equal(rec.matched, true);
    assert.equal(rec.balance, 25_000);
    assert.equal(rec.computedBalance, 25_000);
    assert.equal(rec.txCount, 2);
  });
});
