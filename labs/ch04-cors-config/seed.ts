import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users: [string, string, string, string, string, number][] = [
    ['alice', 'alice123', 'customer', 'Alice Tran (Procurement)', 'alice@tradehub.local', 92000],
    [
      'ops_admin',
      'ops-' + derive(secret, 'pw', tenant, 'ops_admin').slice(0, 12),
      'admin',
      'TradeHub Partner Ops',
      'ops@tradehub.local',
      500000,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Enterprise Hardware Security Key (5-Pack)',
      'Security',
      29500,
      'FIDO2/WebAuthn USB-C authenticators for workforce SSO rollout.',
      'TH-SEC-01',
    ],
    [
      2,
      'Managed PoE+ Branch Switch 16-Port',
      'Networking',
      42000,
      'Silent fanless gigabit switch with VLAN segmentation and telemetry.',
      'TH-NET-02',
    ],
    [
      3,
      'Encrypted NVMe Backup Dock',
      'Storage',
      31000,
      'Dual-bay hardware-encrypted backup enclosure for branch offices.',
      'TH-STO-03',
    ],
    [
      4,
      'Structured Cat6A Patch Bundle (25x)',
      'Supplies',
      11500,
      'Shielded low-smoke patch cables pre-tested for 10GbE racks.',
      'TH-SUP-04',
    ],
  ];
  const insProd = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  for (const p of products) insProd.run(...p);
};

export default seed;
