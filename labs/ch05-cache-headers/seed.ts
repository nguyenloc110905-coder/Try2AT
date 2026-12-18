import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  const users = [
    ['alice', 'alice123', 'customer', 'Alice Nguyen (Customer)', 'alice@linenloom.local', 145000],
    [
      'cdn_ops',
      'cdn-' + derive(secret, 'pw', tenant, 'cdn-ops').slice(0, 12),
      'admin',
      'Linen & Loom CDN Ops',
      'cdn-ops@linenloom.local',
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
      'Atelier Belgian Linen Blazer',
      'Outerwear',
      18500,
      'Unstructured tailored blazer woven from breathable long-staple Belgian flax.',
      'LL-OUT-01',
    ],
    [
      2,
      'Merino Ribbed Mock-Neck Knit',
      'Knitwear',
      12800,
      'Fine-gauge extra-soft merino sweater engineered for trans-seasonal layering.',
      'LL-KNT-02',
    ],
    [
      3,
      'Selvedge Organic Cotton Chino',
      'Trousers',
      11500,
      'Relaxed tapered trousers cut from heavyweight Japanese organic cotton twill.',
      'LL-TRS-03',
    ],
    [
      4,
      'Silk-Linen Wrap Midi Dress',
      'Dresses',
      21000,
      'Draped midi silhouette blending mulberry silk sheen with crisp linen texture.',
      'LL-DRS-04',
    ],
  ];
  const insP = db.prepare(
    'INSERT INTO products(id, name, category, price, released, description, sku, stock) VALUES (?, ?, ?, ?, 1, ?, ?, 60)',
  );
  products.forEach((p) => insP.run(...p));
};

export default seed;
