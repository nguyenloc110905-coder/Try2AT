import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Chen (Buyer)', 'alice@tradehub.local', 85000],
    [
      'partner_ops',
      'ops-' + derive(secret, 'pw', tenant, 'partner').slice(0, 12),
      'admin',
      'Partner Ops Lead',
      'ops@tradehub.local',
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
      'Industrial Barcode Scanner Pack (10x)',
      'Logistics',
      64000,
      '2D optical warehouse scanners with USB-C charging cradles.',
      'TH-LG-01',
    ],
    [
      2,
      'Thermal Shipping Label Rolls (50x)',
      'Supplies',
      18500,
      'Direct thermal 4x6 weatherproof adhesive rolls.',
      'TH-SP-02',
    ],
    [
      3,
      'Rackmount Managed Switch 24-Port',
      'Networking',
      49500,
      'Layer-2+ gigabit enterprise switch with SFP+ uplinks.',
      'TH-NW-03',
    ],
    [
      4,
      'ESD Anti-Static Workbench Mat',
      'Hardware',
      9200,
      'Dual-layer dissipative rubber mat with grounding snap.',
      'TH-HW-04',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
