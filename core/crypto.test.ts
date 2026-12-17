import test from 'node:test';
import assert from 'node:assert/strict';
import { flagFor, labSecret } from './crypto.ts';

const VECTORS = [
  {
    master: 'master-alpha',
    labId: 'ch01-orders-idor',
    uid: 'u1',
    secret: '8c3e2fe56ab08e3a033b97d0ce2166dc2e6102483de97e0ee377e314e7ca56c5',
    flag: 'FLAG{662a70f2f1bdf31369a0}',
  },
  {
    master: 'master-alpha',
    labId: 'ch01-orders-idor',
    uid: 'u2',
    secret: '8c3e2fe56ab08e3a033b97d0ce2166dc2e6102483de97e0ee377e314e7ca56c5',
    flag: 'FLAG{8c6f65440b9cdb87fceb}',
  },
  {
    master: 'master-alpha',
    labId: 'ch02-xss',
    uid: 'u1',
    secret: 'f41f3f7954604d34b7a50d6754f4906165f2d144d4145860d6220d86d304897a',
    flag: 'FLAG{12f43321b37462231b2a}',
  },
  {
    master: 'master-beta',
    labId: 'ch01-orders-idor',
    uid: 'u1',
    secret: '8e05f823b402ca82ebd4720d521ed2a6e266dac47c1a86026e5964706eab8f6e',
    flag: 'FLAG{9cc1fc2bc13e3dbd133c}',
  },
  {
    master: '0000000000000000',
    labId: 'lab-99',
    uid: 'student_42',
    secret: 'fb089deff424cbd46f1b7c299e8d2e49fe37522d11d9efd357f980fd989af591',
    flag: 'FLAG{7f6278b8fdd7db4fda99}',
  },
] as const;

test('FLG-003: labSecret tất định với cùng đầu vào và phân tách theo labId/master', () => {
  for (const v of VECTORS) {
    assert.equal(labSecret(v.master, v.labId), v.secret);
    assert.equal(labSecret(v.master, v.labId), labSecret(v.master, v.labId));
  }
  assert.notEqual(
    labSecret('master-alpha', 'ch01-orders-idor'),
    labSecret('master-alpha', 'ch02-xss'),
  );
  assert.notEqual(
    labSecret('master-alpha', 'ch01-orders-idor'),
    labSecret('master-beta', 'ch01-orders-idor'),
  );
});

test('FLG-004 / FLG-009: flagFor khớp 5 vector test cố định', () => {
  for (const v of VECTORS) {
    assert.equal(flagFor(v.secret, v.uid), v.flag);
  }
});

test('FLG-010: hai uid khác nhau trên cùng một lab cho hai flag khác nhau', () => {
  const s = labSecret('master-alpha', 'ch01-orders-idor');
  assert.notEqual(flagFor(s, 'u1'), flagFor(s, 'u2'));
});
