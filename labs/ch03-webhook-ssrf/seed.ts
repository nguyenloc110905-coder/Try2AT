import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

/** LAB-143/150: Seed dữ liệu cho lab chương 3 (SSRF / Webhook). */
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const insUser = db.prepare('INSERT INTO users(username,password,role,display) VALUES (?,?,?,?)');
  insUser.run('alice', 'alice123', 'customer', 'Alice');
  insUser.run('bot', 'bot-' + derive(secret, 'pw', tenant, 'bot').slice(0, 12), 'admin', 'Admin Bot');

  const base = 6000 + (parseInt(derive(secret, 'ssrf-3', tenant).slice(0, 6), 16) % 5000);
  const insOrder = db.prepare('INSERT INTO orders(id,user_id,total,status,note_kind,note) VALUES (?,?,?,?,?,?)');
  insOrder.run(base, 1, 55_000, 'đã giao', 'text', 'Webhook OK');
  insOrder.run(base + 1, 2, 10, 'nội bộ', 'flag', null);
};
export default seed;
