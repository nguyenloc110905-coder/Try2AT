import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Chen', 'alice@pageturn.local', 15000],
    [
      'curator',
      'cur-' + derive(secret, 'pw', tenant, 'curator').slice(0, 12),
      'admin',
      'Lead Curator',
      'curator@pageturn.local',
      80000,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  users.forEach((u) => ins.run(...u));

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Designing Resilient Web Services',
      'Engineering',
      4200,
      'Architecture patterns for reliability, observability, and zero-trust gateways.',
      'PT-BK-101',
    ],
    [
      2,
      'Practical Cryptography Handbook',
      'Security',
      4800,
      'Modern authenticated encryption, key derivation, and protocol verification.',
      'PT-BK-202',
    ],
    [
      3,
      'Clean TypeScript Systems',
      'Programming',
      3600,
      'Type-safe domain modeling and modular Node.js services.',
      'PT-BK-303',
    ],
    [
      4,
      'Database Internals Illustrated',
      'Systems',
      5200,
      'B-trees, write-ahead logs, and transactional isolation explained visually.',
      'PT-BK-404',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 20)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
