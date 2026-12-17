import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users: [string, string, string, string, string, number][] = [
    ['reader', 'reader123', 'customer', 'Linh Tran', 'linh@pageturn.local', 15000],
    [
      'curator',
      'cur-' + derive(secret, 'pw', tenant, 'curator').slice(0, 12),
      'admin',
      'PageTurn Archive Curator',
      'curator@pageturn.local',
      50000,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Secure Web Architecture Handbook',
      'Engineering',
      4200,
      'Practical guide to boundary enforcement, containment checks, and defensive design.',
      'PT-ENG-101',
    ],
    [
      2,
      'Modern HTTP & API Contracts',
      'Architecture',
      3850,
      'Deep dive into stateless authorization, content negotiation, and safe routing.',
      'PT-ARC-204',
    ],
    [
      3,
      'Virtual Filesystems & Sandboxing',
      'Systems',
      4600,
      'Designing isolated in-memory storage layers for multi-tenant applications.',
      'PT-SYS-309',
    ],
    [
      4,
      'Frontend Defense in Depth',
      'Web Security',
      3500,
      'Applying CSP, same-origin policies, and safe template encoding in production.',
      'PT-SEC-412',
    ],
  ];
  const insProd = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 25)',
  );
  for (const p of products) insProd.run(...p);
};

export default seed;
