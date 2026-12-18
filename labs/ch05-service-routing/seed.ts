import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Nguyen (Customer)', 'alice@pageturn.local', 86000],
    [
      'ops_admin',
      'ops-' + derive(secret, 'pw', tenant, 'ops-admin').slice(0, 12),
      'admin',
      'PageTurn Platform Ops',
      'ops@pageturn.local',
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
      'Designing Resilient Web Services (2nd Ed.)',
      'Architecture',
      4800,
      'Practical guide to service boundaries, egress allowlists, and defense-in-depth routing.',
      'PT-BK-01',
    ],
    [
      2,
      'HTTP & API Security Engineering',
      'Security',
      5400,
      'Hands-on reference covering schema governance, outbound request validation, and telemetry.',
      'PT-BK-02',
    ],
    [
      3,
      'Modern Distributed Systems Patterns',
      'Systems',
      6200,
      'Field manual for private service meshes, health endpoints, and zero-trust gateways.',
      'PT-BK-03',
    ],
    [
      4,
      'Secure Cloud Networking Fundamentals',
      'Networking',
      4500,
      'Deep dive into DNS pinning, egress filtering, and segmented internal control planes.',
      'PT-BK-04',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
