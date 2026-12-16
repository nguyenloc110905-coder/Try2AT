import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ESLint } from 'eslint';

const VIOLATING_SOURCE = `
import Database from 'better-sqlite3';
export const rogueDb = new Database(':memory:');
`;

describe('REP-019: cấm truy vấn SQLite ngoài lớp repository tenant.ts', () => {
  it('import better-sqlite3 trong một module lab-shop mới thì lint đỏ', async () => {
    const eslint = new ESLint();
    const [result] = await eslint.lintText(VIOLATING_SOURCE, {
      filePath: 'apps/lab-shop/modules/rogue-query.ts',
    });
    const hit = result.messages.find((m) => m.ruleId === 'no-restricted-imports');
    assert.ok(hit, 'phải bắt được import better-sqlite3 ngoài lớp repository');
    assert.match(hit!.message, /tenant\.ts/);
  });

  it('cùng đoạn mã đó trong tenant.ts (lớp repository) thì không bị chặn', async () => {
    const eslint = new ESLint();
    const [result] = await eslint.lintText(VIOLATING_SOURCE, {
      filePath: 'apps/lab-shop/tenant.ts',
    });
    const hit = result.messages.find((m) => m.ruleId === 'no-restricted-imports');
    assert.equal(hit, undefined);
  });
});
