import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

interface MinimartProduct {
  sku: string;
  name: string;
  category: string;
  price: number;
  unit: string;
  stock: number;
  description: string;
  attributes: { origin: string; weight: string; shelfLife: string };
}

interface ThemeDataset {
  theme: string;
  brand: string;
  currency: string;
  products: MinimartProduct[];
}

const here = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(
  readFileSync(join(here, 'minimart.products.json'), 'utf8'),
) as ThemeDataset;

test('THM-015: Theme 1 MiniMart có 40–60 sản phẩm, SKU duy nhất, tên và giá hợp lý', () => {
  assert.equal(dataset.theme, 'minimart');
  assert.equal(dataset.currency, 'VND');
  assert.ok(
    dataset.products.length >= 40 && dataset.products.length <= 60,
    `Expected 40-60 products, got ${dataset.products.length}`,
  );

  const skus = new Set<string>();
  const categories = new Set<string>();

  for (const p of dataset.products) {
    assert.ok(p.sku.startsWith('MM-'), `Invalid SKU: ${p.sku}`);
    assert.equal(skus.has(p.sku), false, `Duplicate SKU: ${p.sku}`);
    skus.add(p.sku);
    categories.add(p.category);

    assert.ok(p.name.trim().length >= 5, `Name too short: ${p.sku}`);
    assert.ok(p.price >= 5000 && p.price <= 500000, `Unrealistic price for ${p.sku}: ${p.price}`);
    assert.equal(p.price % 500, 0, `Price should be multiple of 500 VND: ${p.sku}`);
    assert.ok(p.stock > 0, `Stock must be positive: ${p.sku}`);
    assert.ok(p.attributes.origin && p.attributes.weight && p.attributes.shelfLife);
  }

  assert.ok(categories.size >= 6, 'Should cover at least 6 grocery categories');
});
