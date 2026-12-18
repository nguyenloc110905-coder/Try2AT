import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Nguyen (Customer)', 'alice@volttech.local', 92000],
    [
      'ops_lead',
      'ops-' + derive(secret, 'pw', tenant, 'ops-lead').slice(0, 12),
      'admin',
      'VoltTech Ops Lead',
      'ops@volttech.local',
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
      'VoltCore 140W GaN Desktop Power Hub',
      'Power',
      12900,
      'Four-port USB-C PD 3.1 desktop power station with thermal load balancing.',
      'VT-PW-01',
    ],
    [
      2,
      'ThunderDock Pro 16-in-1 Workstation Hub',
      'Docks',
      24900,
      'Dual-4K USB4 docking station with 2.5GbE Ethernet and NVMe expansion bay.',
      'VT-DK-02',
    ],
    [
      3,
      'VoltSense Smart Energy Monitor Plug (4x)',
      'Smart Home',
      8900,
      'Real-time wattage telemetry plugs with local Matter over Thread support.',
      'VT-SH-03',
    ],
    [
      4,
      'ProLink Braided 240W USB-C Telemetry Cable',
      'Accessories',
      3400,
      'E-marker certified 2-meter power cable with inline LED wattage display.',
      'VT-AC-04',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
