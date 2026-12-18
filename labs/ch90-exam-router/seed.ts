import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['candidate', 'candidate123', 'customer', 'Exam Candidate', 'candidate@linenloom.local', 50000],
    [
      'webhook_ops',
      'ops-' + derive(secret, 'pw', tenant, 'webhook-ops').slice(0, 12),
      'admin',
      'Webhook Infrastructure Lead',
      'webhook-ops@linenloom.local',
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
      'Tailored Organic Linen Blazer',
      'Outerwear',
      24500,
      'Breathable woven flax blazer with natural horn buttons.',
      'LL-EX-501',
    ],
    [
      2,
      'Merino Knit Crewneck',
      'Knitwear',
      16800,
      'Fine-gauge merino wool sweater designed for year-round layering.',
      'LL-EX-502',
    ],
    [
      3,
      'Selvedge Chambray Overshirt',
      'Shirts',
      14200,
      'Japanese indigo-dyed cotton chambray utility overshirt.',
      'LL-EX-503',
    ],
    [
      4,
      'Structured Canvas Weekender',
      'Accessories',
      19500,
      'Heavyweight waxed canvas travel bag with vegetable-tanned leather trim.',
      'LL-EX-504',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 100)',
  );
  for (const p of products) insP.run(...p);
};

export default seed;
