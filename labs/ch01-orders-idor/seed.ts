import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

// No hardcoded flags here — the flag is computed on demand from the signed tenant session.
const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@minimart.local', 24500],
    [
      'bob',
      'bob-' + derive(secret, 'pw', tenant, 'bob').slice(0, 12),
      'customer',
      'Bob Martinez',
      'bob@minimart.local',
      18000,
    ],
    [
      'carol',
      'carol-' + derive(secret, 'pw', tenant, 'carol').slice(0, 12),
      'customer',
      'Carol Patel',
      'carol@minimart.local',
      31000,
    ],
    [
      'admin',
      'admin-' + derive(secret, 'pw', tenant, 'admin').slice(0, 12),
      'admin',
      'Store Administrator',
      'ops@minimart.local',
      99900,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  users.forEach((u) => ins.run(...u));

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Organic Cold-Brew Coffee',
      'Beverages',
      1499,
      'Single-origin medium roast steeped 18 hours in glass bottles.',
      'MM-BV-101',
    ],
    [
      2,
      'Artisan Sourdough Loaf',
      'Bakery',
      850,
      'Naturally leavened heritage wheat loaf baked fresh each morning.',
      'MM-BK-204',
    ],
    [
      3,
      'Extra Virgin Olive Oil',
      'Pantry',
      2290,
      'First cold-pressed Mediterranean olives with peppery finish.',
      'MM-PN-312',
    ],
    [
      4,
      'Matcha Ceremonial Tin',
      'Beverages',
      3400,
      'Stone-ground first-harvest Uji green tea leaves (60g).',
      'MM-BV-118',
    ],
    [
      5,
      'Wildflower Raw Honey',
      'Pantry',
      1650,
      'Unfiltered seasonal wildflower honey from small apiaries.',
      'MM-PN-329',
    ],
    [
      6,
      'Dark Chocolate Sea Salt Bar',
      'Snacks',
      690,
      '72% cacao single-estate chocolate finished with flaky sea salt.',
      'MM-SN-405',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 40)',
  );
  products.forEach((p) => insP.run(...p));

  // Per-tenant randomized base ID prevents copying order IDs between learners.
  const base = 1000 + (parseInt(derive(secret, 'orders', tenant).slice(0, 8), 16) % 9000);
  const rows: [number, number, string, string | null][] = [
    [1, 12000, 'Delivered', null],
    [2, 8000, 'Delivered', 'Leave at front desk during office hours'],
    [1, 4500, 'In transit', null],
    [3, 30000, 'Delivered', 'Gift wrapped'],
    [2, 1500, 'Pending review', null],
    [4, 99000, 'Delivered', 'Internal restock order'],
    [1, 6000, 'Pending review', null],
    [2, 21000, 'Delivered', 'FLAG_PLACEHOLDER'],
    [3, 7500, 'In transit', null],
    [4, 2000, 'Delivered', null],
  ];
  const o = db.prepare(
    'INSERT INTO orders(id, user_id, total, status, note_kind, note) VALUES (?, ?, ?, ?, ?, ?)',
  );
  rows.forEach(([uid, total, status, note], i) =>
    note === 'FLAG_PLACEHOLDER'
      ? o.run(base + i, uid, total, status, 'flag', null)
      : o.run(base + i, uid, total, status, 'text', note),
  );
};
export default seed;
