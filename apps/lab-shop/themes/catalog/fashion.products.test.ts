import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

interface FashionProduct {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description: string;
  attributes: {
    sizes: string[];
    colors: string[];
    material: string;
    fit: string;
  };
}

interface ThemeDataset {
  theme: string;
  brand: string;
  currency: string;
  products: FashionProduct[];
}

const here = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(
  readFileSync(join(here, 'fashion.products.json'), 'utf8'),
) as ThemeDataset;

test('THM-018: Theme 2 thời trang có đủ sản phẩm và thuộc tính riêng cỡ (sizes) và màu (colors)', () => {
  assert.equal(dataset.theme, 'fashion');
  assert.equal(dataset.currency, 'VND');
  assert.ok(dataset.products.length >= 40 && dataset.products.length <= 60);

  const skus = new Set<string>();
  for (const p of dataset.products) {
    assert.ok(p.sku.startsWith('FS-'));
    assert.equal(skus.has(p.sku), false, `Duplicate SKU: ${p.sku}`);
    skus.add(p.sku);
    assert.ok(p.price >= 100000 && p.price <= 3000000, `Unexpected price: ${p.price}`);
    assert.ok(
      Array.isArray(p.attributes.sizes) && p.attributes.sizes.length >= 1,
      `Missing sizes: ${p.sku}`,
    );
    assert.ok(
      Array.isArray(p.attributes.colors) && p.attributes.colors.length >= 2,
      `Need >=2 colors: ${p.sku}`,
    );
    assert.ok(p.attributes.material.trim().length > 0);
    assert.ok(p.attributes.fit.trim().length > 0);
  }
});
