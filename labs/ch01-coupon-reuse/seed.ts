import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

/** L01-038: Seed dữ liệu riêng cho lab 4 (mã giảm giá & trạng thái đơn), tách biệt theo tenant. */
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const insUser = db.prepare('INSERT INTO users(username,password,role,display) VALUES (?,?,?,?)');
  insUser.run('alice', 'alice123', 'customer', 'Alice');
  insUser.run('staff', 'staff-' + derive(secret, 'pw', tenant, 'staff').slice(0, 12), 'admin', 'Vận hành');

  const base = 4000 + (parseInt(derive(secret, 'coupon-reuse', tenant).slice(0, 6), 16) % 5000);
  const insOrder = db.prepare('INSERT INTO orders(id,user_id,total,status,note_kind,note) VALUES (?,?,?,?,?,?)');
  insOrder.run(base, 1, 120_000, 'đã giao', 'text', 'Áp mã GIAM10');
  insOrder.run(base + 1, 2, 0, 'đã thanh toán', 'flag', null);
};
export default seed;
