import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

/** LAB-016/026/031/036/202: Seed dữ liệu cho lab chương 4. */
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const insUser = db.prepare('INSERT INTO users(username,password,role,display) VALUES (?,?,?,?)');
  insUser.run('alice', 'alice123', 'customer', 'Alice');
  insUser.run('auditor', 'auditor-' + derive(secret, 'pw', tenant, 'ch4').slice(0, 12), 'admin', 'Kiểm toán');

  const base = 7000 + (parseInt(derive(secret, 'chain-4', tenant).slice(0, 6), 16) % 5000);
  const insOrder = db.prepare('INSERT INTO orders(id,user_id,total,status,note_kind,note) VALUES (?,?,?,?,?,?)');
  insOrder.run(base, 1, 220_000, 'đang giao', 'text', 'Đơn thường');
  insOrder.run(base + 1, 2, 500_000, 'nội bộ', 'flag', null);
};
export default seed;
