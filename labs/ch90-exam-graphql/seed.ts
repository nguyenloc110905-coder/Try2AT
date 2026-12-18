import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['candidate', 'candidate123', 'customer', 'Exam Candidate', 'candidate@pageturn.local', 50000],
    [
      'compliance_lead',
      'comp-' + derive(secret, 'pw', tenant, 'compliance-lead').slice(0, 12),
      'admin',
      'Compliance Operations Lead',
      'compliance@pageturn.local',
      500000,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) ins.run(...u);

  const products: [number, string, string, number, string, string][] = [
    [
      1,
      'Applied Threat Modeling Handbook',
      'Security Engineering',
      4800,
      'Structured architectural review patterns for distributed web services.',
      'PT-EX-401',
    ],
    [
      2,
      'API Authorization Patterns',
      'Architecture',
      5200,
      'Design guide for tenant isolation and capability-scoped API gateways.',
      'PT-EX-402',
    ],
    [
      3,
      'Distributed Systems Observability',
      'Operations',
      4400,
      'Practical telemetry, tracing, and audit pipeline recipes.',
      'PT-EX-403',
    ],
    [
      4,
      'Modern Cryptography Field Notes',
      'Cryptography',
      5600,
      'HMAC key derivation, envelope encryption, and token verification primer.',
      'PT-EX-404',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  for (const p of products) insP.run(...p);
};

export default seed;
