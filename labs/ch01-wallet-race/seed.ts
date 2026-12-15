import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

/** L01-029: Seed dữ liệu riêng cho lab 3 (ví nội bộ), tách biệt theo tenant. */
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const insUser = db.prepare('INSERT INTO users(username,password,role,display) VALUES (?,?,?,?)');
  insUser.run('alice', 'alice123', 'customer', 'Alice');
  insUser.run('owner', 'owner-' + derive(secret, 'pw', tenant, 'owner').slice(0, 12), 'admin', 'Chủ gian');

  const base = 3000 + (parseInt(derive(secret, 'wallet-race', tenant).slice(0, 6), 16) % 5000);
  const insOrder = db.prepare('INSERT INTO orders(id,user_id,total,status,note_kind,note) VALUES (?,?,?,?,?,?)');
  insOrder.run(base, 1, 50_000, 'chờ duyệt', 'text', 'Giao dịch ví khởi tạo');
  insOrder.run(base + 1, 2, 999_000, 'đã thanh toán', 'flag', null);
};
export default seed;
