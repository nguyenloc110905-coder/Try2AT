import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@linenloom.local', 5000],
    [
      'stylist',
      'sty-' + derive(secret, 'pw', tenant, 'stylist').slice(0, 12),
      'admin',
      'Studio Director',
      'studio@linenloom.local',
      90000,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  users.forEach((u) => ins.run(...u));

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Tailored Belgian Linen Coat',
      'Outerwear',
      42000,
      'Relaxed single-breasted drape woven from heavyweight flax.',
      'LL-OW-101',
    ],
    [
      2,
      'Merino Ribbed Crewneck',
      'Knitwear',
      16500,
      'Extra-fine merino wool knitted in a breathable medium gauge.',
      'LL-KN-204',
    ],
    [
      3,
      'Wide-Leg Pleated Trousers',
      'Tailoring',
      19000,
      'High-rise studio silhouette with double front pleats.',
      'LL-TL-309',
    ],
    [
      4,
      'Canvas Studio Tote',
      'Accessories',
      4500,
      'Reinforced organic cotton carryall with interior laptop sleeve.',
      'LL-AC-402',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 15)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
