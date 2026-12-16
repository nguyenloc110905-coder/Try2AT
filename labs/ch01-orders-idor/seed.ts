import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

// Không có flag ở đây. Flag được tính lúc app tiết lộ nó.
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice (bạn)'],
    ['bob', 'bob-' + derive(secret, 'pw', tenant, 'bob').slice(0, 12), 'customer', 'Bob'],
    ['carol', 'carol-' + derive(secret, 'pw', tenant, 'carol').slice(0, 12), 'customer', 'Carol'],
    ['admin', 'admin-' + derive(secret, 'pw', tenant, 'admin').slice(0, 12), 'admin', 'Quản trị'],
  ];
  const ins = db.prepare('INSERT INTO users(username,password,role,display) VALUES (?,?,?,?)');
  users.forEach((u) => ins.run(...u));

  // Dải id riêng từng tenant: payload dán nguyên từ bạn sẽ không trúng.
  const base = 1000 + (parseInt(derive(secret, 'orders', tenant).slice(0, 8), 16) % 9000);
  // user_id 1=alice 2=bob 3=carol 4=admin. Đơn của alice xen kẽ với người khác.
  const rows: [number, number, string, string | null][] = [
    [1, 120, 'đã giao', null],
    [2, 80, 'đã giao', 'Giao giờ hành chính'],
    [1, 45, 'đang giao', null],
    [3, 300, 'đã giao', 'Gói quà'],
    [2, 15, 'chờ duyệt', null],
    [4, 990, 'đã giao', 'Đơn nội bộ'],
    [1, 60, 'chờ duyệt', null],
    [2, 210, 'đã giao', 'FLAG_PLACEHOLDER'],
    [3, 75, 'đang giao', null],
    [4, 20, 'đã giao', null],
  ];
  const o = db.prepare(
    'INSERT INTO orders(id,user_id,total,status,note_kind,note) VALUES (?,?,?,?,?,?)',
  );
  rows.forEach(([uid, total, status, note], i) =>
    note === 'FLAG_PLACEHOLDER'
      ? o.run(base + i, uid, total, status, 'flag', null)
      : o.run(base + i, uid, total, status, 'text', note),
  );
};
export default seed;
