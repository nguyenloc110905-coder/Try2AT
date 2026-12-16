import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const CH01_ASSIGNMENT = [
  { id: 'ch01-orders-idor', theme: 'minimart' },
  { id: 'ch01-profile-mass-assign', theme: 'fashion' },
  { id: 'ch01-admin-access', theme: 'electronics' },
  { id: 'ch01-checkout-workflow', theme: 'bookstore' },
] as const;

test('THM-035: không có hai lab liền nhau dùng cùng theme và lab 1 khớp lab.yaml', () => {
  for (let i = 1; i < CH01_ASSIGNMENT.length; i++) {
    assert.notEqual(
      CH01_ASSIGNMENT[i].theme,
      CH01_ASSIGNMENT[i - 1].theme,
      `Trùng theme liền kề giữa ${CH01_ASSIGNMENT[i - 1].id} và ${CH01_ASSIGNMENT[i].id}`,
    );
  }

  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const lab1Yaml = readFileSync(join(root, 'labs', 'ch01-orders-idor', 'lab.yaml'), 'utf8');
  assert.match(lab1Yaml, /^theme:\s*minimart\b/m);
});
