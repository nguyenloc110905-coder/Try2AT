import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['candidate', 'candidate123', 'customer', 'Exam Candidate', 'candidate@tradehub.local', 50000],
    [
      'settlement_ops',
      'ops-' + derive(secret, 'pw', tenant, 'settlement-ops').slice(0, 12),
      'admin',
      'Settlement Operations Lead',
      'settlement@tradehub.local',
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
      'RFID Pallet Tracking Gateway',
      'Logistics',
      58000,
      'Enterprise UHF RFID dock reader with PoE uplink and TLS telemetry.',
      'TH-EX-101',
    ],
    [
      2,
      'Automated Carton Sealing Tape (36x)',
      'Supplies',
      14200,
      'Heavy-duty reinforced acrylic sealing tape for fulfillment lines.',
      'TH-EX-102',
    ],
    [
      3,
      'Managed Industrial Fiber Switch 16-Port',
      'Networking',
      46900,
      'DIN-rail managed switch with dual redundant DC power inputs.',
      'TH-EX-103',
    ],
    [
      4,
      'Calibrated Parcel Scale 150kg',
      'Hardware',
      21500,
      'Stainless-steel shipping platform scale with USB/RS-232 export.',
      'TH-EX-104',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
