import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

function derivePositiveInt(
  secret: string,
  label: string,
  tenant: string,
  min: number,
  span: number,
): number {
  const hex = derive(secret, label, tenant).slice(0, 8);
  return min + (Number.parseInt(hex, 16) % span);
}

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users: [string, string, string, string, string, number][] = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@hubmarket.local', 4500],
    [
      'marcus',
      'mrc-' + derive(secret, 'pw', tenant, 'marcus').slice(0, 12),
      'merchant',
      'Marcus Rivera',
      'marcus@hubmarket.local',
      52000,
    ],
    [
      'ops_director',
      'ops-' + derive(secret, 'pw', tenant, 'ops_director').slice(0, 12),
      'admin',
      'Operations Director',
      'ops@hubmarket.local',
      99000,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  const aliceId = (
    db.prepare("SELECT id FROM users WHERE username = 'alice'").get() as { id: number }
  ).id;
  const marcusId = (
    db.prepare("SELECT id FROM users WHERE username = 'marcus'").get() as { id: number }
  ).id;

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Enterprise Security Key Kit',
      'Hardware',
      68000,
      'Multi-pack FIDO2 hardware authenticators for team onboarding.',
      'HM-HW-101',
    ],
    [
      2,
      'Encrypted NVMe Archive Dock',
      'Storage',
      29000,
      'Hardware-encrypted desktop dock for offline backup media.',
      'HM-ST-204',
    ],
    [
      3,
      'USB-C Power & Protocol Meter',
      'Diagnostics',
      14500,
      'Inline telemetry meter for bench hardware verification.',
      'HM-DG-308',
    ],
    [
      4,
      'Shielded Transit Pouch',
      'Accessories',
      3900,
      'Durable travel sleeve for field equipment protection.',
      'HM-AC-412',
    ],
  ];
  const insProd = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 20)',
  );
  for (const p of products) insProd.run(...p);

  const aliceOrderId = derivePositiveInt(secret, 'cap1-alice-order', tenant, 1100, 8000);
  const peerOrderId = derivePositiveInt(secret, 'cap1-peer-order', tenant, 41000, 45000);
  const dispatchCode = 'DSP-' + derive(secret, 'cap1-dispatch', tenant).slice(0, 10).toUpperCase();

  const insOrder = db.prepare(
    'INSERT INTO orders(id, user_id, total, status, note_kind, note, shipping_address, payment_method, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  insOrder.run(
    aliceOrderId,
    aliceId,
    3900,
    'paid',
    'text',
    'Standard parcel drop at front desk.',
    '120 Market St, Suite 4',
    'wallet',
    Date.now() - 86_400_000,
  );
  insOrder.run(
    peerOrderId,
    marcusId,
    68000,
    'pending_approval',
    'dispatch',
    `Warehouse batch ${dispatchCode} awaiting settlement review.`,
    '880 Commerce Blvd, Dock B',
    'wallet',
    Date.now() - 3_600_000,
  );

  const insMeta = db.prepare(
    'INSERT OR REPLACE INTO lab_meta(key, value, updated_at) VALUES (?, ?, ?)',
  );
  const now = Date.now();
  insMeta.run('cap1_peer_order_id', String(peerOrderId), now);
  insMeta.run('cap1_settlement_approved', '0', now);
};

export default seed;
