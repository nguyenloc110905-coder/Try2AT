import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

export function deriveVipPromoCode(secret: string, tenant: string): string {
  const hex = derive(secret, 'vipcode', tenant);
  const suffix = 10 + (parseInt(hex.slice(0, 8), 16) % 10);
  return `VIP-${suffix}`;
}

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Nguyen', 'alice@minimart.local', 24500],
    [
      'loyalty_ops',
      'ops-' + derive(secret, 'pw', tenant, 'loyalty').slice(0, 12),
      'admin',
      'MiniMart Loyalty Operations',
      'loyalty-ops@minimart.local',
      500000,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  users.forEach((u) => ins.run(...u));

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Organic Cold-Pressed Olive Oil (750ml)',
      'Pantry',
      1890,
      'Single-origin Mediterranean extra virgin olive oil for daily cooking.',
      'MM-PN-01',
    ],
    [
      2,
      'Artisan Sourdough Loaf',
      'Bakery',
      650,
      'Slow-fermented stone-baked sourdough boule.',
      'MM-BK-02',
    ],
    [
      3,
      'Single-Origin Espresso Beans (500g)',
      'Beverages',
      1640,
      'Medium-roast whole beans with toasted hazelnut notes.',
      'MM-BV-03',
    ],
    [
      4,
      'Reusable Insulated Grocery Tote',
      'Essentials',
      1200,
      'Leak-resistant thermal tote sized for chilled MiniMart deliveries.',
      'MM-ES-04',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  products.forEach((p) => insP.run(...p));

  const vipCode = deriveVipPromoCode(secret, tenant);
  db.prepare(
    "INSERT OR REPLACE INTO lab_meta(key, value, updated_at) VALUES ('vip_promo_code', ?, 0)",
  ).run(vipCode);
  db.prepare(
    "INSERT OR REPLACE INTO lab_meta(key, value, updated_at) VALUES ('promo_http_calls', '0', 0)",
  ).run();
};

export default seed;
