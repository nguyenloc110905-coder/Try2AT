import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users: [string, string, string, string, string, number][] = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@minimart.local', 2500],
    [
      'manager',
      'mgr-' + derive(secret, 'pw', tenant, 'manager').slice(0, 12),
      'admin',
      'Store Manager',
      'manager@minimart.local',
      95000,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) ins.run(...u);

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Artisan Reserve Olive Oil Crate',
      'Pantry',
      48000,
      'Single-estate cold-pressed harvest crate reserved for culinary studios.',
      'MM-PN-101',
    ],
    [
      2,
      'Organic Cold-Brew Coffee Pack',
      'Beverages',
      1450,
      'Small-batch steeped arabica concentrate in glass bottles.',
      'MM-BV-204',
    ],
    [
      3,
      'Sourdough Bakery Box',
      'Bakery',
      1200,
      'Country loaf, seeded baguette, and rosemary focaccia.',
      'MM-BK-309',
    ],
    [
      4,
      'Raw Wildflower Honey Jar',
      'Pantry',
      950,
      'Unfiltered local apiary honey harvested in spring.',
      'MM-PN-412',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 20)',
  );
  for (const p of products) insP.run(...p);
};

export default seed;
