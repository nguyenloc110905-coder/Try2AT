import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@volttech.local', 45000],
    [
      'ops_admin',
      'adm-' + derive(secret, 'pw', tenant, 'ops').slice(0, 12),
      'admin',
      'Operations Admin',
      'ops@volttech.local',
      100000,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  users.forEach((u) => ins.run(...u));

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Mechanical Tactile Keyboard 75%',
      'Peripherals',
      14900,
      'Hot-swappable aluminum chassis with sound-dampening foam.',
      'VT-KB-75',
    ],
    [
      2,
      'Studio Reference Headphones',
      'Audio',
      22900,
      'Open-back 45mm planar drivers tuned for flat studio response.',
      'VT-AU-45',
    ],
    [
      3,
      'USB-C 140W GaN Dock',
      'Power',
      9900,
      'Dual 4K60 display output with PD 3.1 rapid charging.',
      'VT-PW-140',
    ],
    [
      4,
      'Ergonomic Vertical Mouse',
      'Peripherals',
      7900,
      'Low-latency wireless sensor with 57-degree wrist angle.',
      'VT-MS-57',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 30)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
