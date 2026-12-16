import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

interface ElectronicsProduct {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description: string;
  attributes: {
    brand: string;
    warrantyMonths: number;
    specs: Record<string, string>;
  };
}

interface ThemeDataset {
  theme: string;
  brand: string;
  currency: string;
  products: ElectronicsProduct[];
}

const here = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(
  readFileSync(join(here, 'electronics.products.json'), 'utf8'),
) as ThemeDataset;

test('THM-021: Theme 3 điện tử có đủ sản phẩm kèm thông số kỹ thuật (specs) và bảo hành (warrantyMonths)', () => {
  assert.equal(dataset.theme, 'electronics');
  assert.equal(dataset.currency, 'VND');
  assert.ok(dataset.products.length >= 40 && dataset.products.length <= 60);

  const skus = new Set<string>();
  for (const p of dataset.products) {
    assert.ok(p.sku.startsWith('EL-'));
    assert.equal(skus.has(p.sku), false, `Duplicate SKU: ${p.sku}`);
    skus.add(p.sku);
    assert.ok(p.price >= 50000 && p.price <= 50000000, `Unexpected price: ${p.price}`);
    assert.ok(p.attributes.brand.trim().length > 0, `Missing brand: ${p.sku}`);
    assert.ok(
      Number.isInteger(p.attributes.warrantyMonths) && p.attributes.warrantyMonths >= 6,
      `Invalid warrantyMonths: ${p.sku}`,
    );
    assert.ok(
      Object.keys(p.attributes.specs).length >= 3,
      `Need at least 3 technical specs: ${p.sku}`,
    );
  }
});
