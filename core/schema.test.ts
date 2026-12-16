import assert from 'node:assert/strict';
import test from 'node:test';
import { C, ROOT_COLLECTIONS } from './schema.ts';

test('DAT-001: ROOT_COLLECTIONS khớp đúng danh sách collection gốc trong C', () => {
  const declared = Object.values(C).filter((v) => typeof v === 'string') as string[];
  for (const name of declared) {
    assert.ok(
      (ROOT_COLLECTIONS as readonly string[]).includes(name),
      `collection "${name}" khai báo trong C nhưng thiếu trong ROOT_COLLECTIONS`,
    );
  }
  for (const name of ROOT_COLLECTIONS) {
    assert.ok(
      declared.includes(name),
      `"${name}" nằm trong ROOT_COLLECTIONS nhưng không khai báo trong C — "để dành dùng sau"`,
    );
  }
});
