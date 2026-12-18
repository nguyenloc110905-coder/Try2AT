import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['candidate', 'candidate123', 'customer', 'Exam Candidate', 'candidate@volttech.local', 50000],
    [
      'registry_admin',
      'reg-' + derive(secret, 'pw', tenant, 'registry-admin').slice(0, 12),
      'admin',
      'Registry Operations Admin',
      'registry-admin@volttech.local',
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
      'VoltTech Power Telemetry Gateway',
      'Diagnostics',
      64000,
      'Industrial rack telemetry bridge with isolated CAN-bus and TLS reporting.',
      'VT-EX-201',
    ],
    [
      2,
      'Modular BMS Load Controller',
      'Power Systems',
      48500,
      'Programmable battery management controller with real-time thermal cutoff.',
      'VT-EX-202',
    ],
    [
      3,
      'USB-PD Protocol Analyzer Pro',
      'Bench Tools',
      29900,
      'High-speed USB-C power delivery capture probe for lab bench verification.',
      'VT-EX-203',
    ],
    [
      4,
      'Precision Busbar Current Sensor',
      'Sensors',
      17800,
      'Hall-effect non-invasive DC current transducer rated up to 400A.',
      'VT-EX-204',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
