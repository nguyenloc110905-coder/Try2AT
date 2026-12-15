import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

/** L01-020: Seed dữ liệu riêng cho lab 2 (sửa giá / giỏ hàng), tách biệt theo tenant. */
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const insUser = db.prepare('INSERT INTO users(username,password,role,display) VALUES (?,?,?,?)');
  insUser.run('alice', 'alice123', 'customer', 'Alice');
  insUser.run('admin', 'admin-' + derive(secret, 'pw', tenant, 'admin').slice(0, 12), 'admin', 'Admin');

  const base = 2000 + (parseInt(derive(secret, 'cart-tamper', tenant).slice(0, 6), 16) % 5000);
  const insOrder = db.prepare('INSERT INTO orders(id,user_id,total,status,note_kind,note) VALUES (?,?,?,?,?,?)');
  insOrder.run(base, 1, 150_000, 'đã giao', 'text', 'Đơn hàng mẫu');
  insOrder.run(base + 1, 2, 1, 'đã giao', 'flag', null);
};
export default seed;
