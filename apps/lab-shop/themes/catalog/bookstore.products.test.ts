import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

interface BookProduct {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description: string;
  attributes: {
    author: string;
    publisher: string;
    year: number;
    pages: number;
    cover: string;
  };
}

interface ThemeDataset {
  theme: string;
  brand: string;
  currency: string;
  products: BookProduct[];
}

const here = dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(
  readFileSync(join(here, 'bookstore.products.json'), 'utf8'),
) as ThemeDataset;

test('THM-024: Theme 4 nhà sách có đủ đầu sách kèm tác giả, nhà xuất bản và năm xuất bản', () => {
  assert.equal(dataset.theme, 'bookstore');
  assert.equal(dataset.currency, 'VND');
  assert.ok(dataset.products.length >= 40 && dataset.products.length <= 60);

  const skus = new Set<string>();
  for (const p of dataset.products) {
    assert.ok(p.sku.startsWith('BK-'));
    assert.equal(skus.has(p.sku), false, `Duplicate SKU: ${p.sku}`);
    skus.add(p.sku);
    assert.ok(p.price >= 40000 && p.price <= 500000, `Unexpected book price: ${p.price}`);
    assert.ok(p.attributes.author.trim().length > 0, `Missing author: ${p.sku}`);
    assert.ok(p.attributes.publisher.trim().length > 0, `Missing publisher: ${p.sku}`);
    assert.ok(
      Number.isInteger(p.attributes.year) && p.attributes.year >= 1950 && p.attributes.year <= 2026,
      `Invalid year for ${p.sku}: ${p.attributes.year}`,
    );
    assert.ok(Number.isInteger(p.attributes.pages) && p.attributes.pages >= 50);
  }
});
