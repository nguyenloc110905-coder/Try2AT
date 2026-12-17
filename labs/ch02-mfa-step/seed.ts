import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users: [string, string, string, string, string, number][] = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@volttech.local', 15000],
    [
      'ops',
      'ops-' + derive(secret, 'pw', tenant, 'ops').slice(0, 12),
      'admin',
      'VoltTech Operations',
      'ops@volttech.local',
      90000,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'VoltTech Hardware Security Key Pro',
      'Security',
      6900,
      'USB-C FIDO2 security token engineered for phishing-resistant authentication.',
      'VT-SEC-101',
    ],
    [
      2,
      'Thunderbolt 4 Workstation Dock',
      'Accessories',
      24900,
      'Dual-4K docking station with 96W host power delivery and 2.5GbE port.',
      'VT-ACC-208',
    ],
    [
      3,
      'Compact Mechanical Keyboard 75%',
      'Peripherals',
      13900,
      'Hot-swappable tactile switches with anodized aluminum chassis.',
      'VT-PER-314',
    ],
    [
      4,
      'GaN 100W Travel Charger',
      'Power',
      5900,
      'Four-port gallium nitride adapter with smart thermal protection.',
      'VT-PWR-402',
    ],
  ];
  const insProd = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 25)',
  );
  for (const p of products) insProd.run(...p);
};

export default seed;
