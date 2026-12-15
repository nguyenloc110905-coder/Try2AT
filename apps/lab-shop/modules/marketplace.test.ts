import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { BotService, renderBotSubmitWidget } from '../../bot/index.ts';
import { HrStore, renderHrLayout } from '../../hr-portal/index.ts';
import { Orchestrator, OrchestratorError } from '../../orchestrator/index.ts';
import { SCHEMA, type Db } from '../tenant.ts';
import {
  assignProductToStore,
  deriveTenantAccount,
  formatLabLog,
  listApprovalQueue,
  migrateMarketplace,
  placeQuotaOrder,
  registerStore,
  reviewOrderApproval,
} from './marketplace.ts';
import { loadModules } from './registry.ts';
import { migrateShop } from './shop.ts';
import { migrateWallet, payWithWallet, refundWallet, topupWallet } from './wallet.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: new (path: string) => { exec(sql: string): void; prepare(sql: string): unknown };
};

function openFullDb(): Db {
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
  migrateWallet(db);
  migrateShop(db);
  migrateMarketplace(db);
  db.prepare(
    "INSERT INTO users(id, username, password, role, display) VALUES (1, 'alice', 'x', 'customer', 'Alice'), (2, 'approver1', 'x', 'approver', 'Approver')",
  ).run();
  return db;
}

describe('Mega-Batch 2: marketplace, approvals, wallet refund, HR org/workflows, bot load & orc disk', () => {
  it('MOD-049, MOD-026, MOD-030..036, MOD-012..041, VER-004, OBS-004', () => {
    const all4 = loadModules(['wallet', 'shop', 'marketplace', 'approvals']);
    assert.equal(all4.length, 4);

    const db = openFullDb();
    topupWallet(db, 1, 100_000);
    payWithWallet(db, 1, 40_000);
    const ref = refundWallet(db, 1, 40_000, 99);
    assert.equal(ref.balance, 100_000);

    const st = registerStore(db, 1, 'Alice-Shop', 'Tiệm Alice');
    assert.equal(st.slug, 'alice-shop');
    assignProductToStore(db, 1, st.id, 10);

    const q = placeQuotaOrder(db, 1, 500_000, 1_000_000);
    assert.equal(listApprovalQueue(db).length, 1);
    assert.equal(reviewOrderApproval(db, 2, q.id, 'approved', 'Đủ điều kiện').status, 'approved');
    assert.equal(listApprovalQueue(db).length, 0);

    assert.equal(deriveTenantAccount('sec', 't1', 'alice').password, 'alice123');
    assert.ok(deriveTenantAccount('sec', 't1', 'bob').password.startsWith('bob-'));
    assert.ok(formatLabLog('ch01', 't1', 'GET', '/shop', 200).includes('"labId":"ch01"'));
  });

  it('HRP-003..033: cây tổ chức, bảng công tháng, đơn nghỉ phép/mua sắm, uỷ quyền duyệt & danh bạ', () => {
    const hr = new HrStore();
    hr.importEmployees([
      { id: 'm1', name: 'Quản lý A', department: 'Eng', role: 'manager' },
      { id: 'm2', name: 'Quản lý B', department: 'Eng', role: 'manager' },
      { id: 'e1', name: 'Nhân viên 1', department: 'Eng', role: 'employee', managerId: 'm1' },
    ]);
    assert.equal(hr.getSubordinates('m1').length, 1);

    const ts = Date.UTC(2027, 4, 10, 8, 0, 0);
    hr.checkIn('e1', ts);
    hr.checkOut('e1', ts + 3600_000);
    assert.equal(hr.getTeamTimesheets('m1', '2027-05')[0].sessions, 1);

    // Uỷ quyền từ m1 sang m2
    hr.delegateApproval('m1', 'm2');
    const leave = hr.submitRequest('e1', 'leave', 'Nghỉ phép năm');
    const proc = hr.submitRequest('e1', 'procurement', 'Mua màn hình', 5_000_000);
    assert.equal(hr.listManagerQueue('m2').length, 2);
    assert.equal(hr.listNotifications('m2').length, 2);

    assert.equal(hr.reviewRequest('m2', leave.id, 'approved').status, 'approved');
    assert.equal(hr.reviewRequest('m2', proc.id, 'rejected').status, 'rejected');
    assert.equal(hr.searchDirectory('nhân viên').length, 1);
    assert.equal(hr.summaryReport().totalEmployees, 3);
    assert.ok(renderHrLayout('Bảng công', '<p>OK</p>').includes('HR Portal Nội Bộ'));
  });

  it('BOT-021/023/035 & ORC-058 / ADM-039: tải song song bot, kiểm đĩa đầy và huỷ instance', async () => {
    const bot = new BotService(async () => {}, 500);
    const urls = Array.from({ length: 10 }, (_, i) => `http://127.0.0.1:4100/p/${i}`);
    const logs = await bot.runBatch(urls, 4);
    assert.equal(logs.length, 10);
    assert.ok(logs.every((l) => l.ok));
    assert.ok(renderBotSubmitWidget().includes('Gửi cho Admin Bot'));

    const lowDiskOrc = new Orchestrator({ minFreeDiskMb: 1024, freeDiskMbFn: () => 128 });
    await assert.rejects(
      () => lowDiskOrc.launch({ uid: 'u1', labId: 'l1', flag: 'F' }),
      (e: unknown) => e instanceof OrchestratorError && e.status === 507,
    );

    const orc = new Orchestrator();
    const launched = await orc.launch({ uid: 'u1', labId: 'l1', flag: 'F' });
    assert.equal(launched.state, 'ready');
    assert.equal(orc.cancel(launched.instance.id), true);
    assert.equal(orc.listRunning().length, 0);
  });
});
