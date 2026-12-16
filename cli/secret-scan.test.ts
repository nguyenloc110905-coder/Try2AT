import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ALLOWLIST, scanText } from './secret-scan.ts';

// Nằm trong ALLOWLIST (cli/secret-scan.test.ts) nên các chuỗi dưới đây không
// cần ghép lúc chạy để né chính bộ quét — đây là chỗ khai báo ngoại lệ tường
// minh mà REP-036 yêu cầu, thay cho mẹo tránh ngầm.
const fakePrivateKey = '-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----';
const fakeAwsKey = 'AKIAABCDEFGHIJKLMNOP';
const fakeGithubToken = 'ghp_0123456789abcdefghijklmnopqrstuvwxyz01';
const fakeLongSecret = 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6';

describe('secret-scan (REP-035)', () => {
  it('chặn chuỗi giống khoá riêng', () => {
    assert.equal(scanText('x.pem', fakePrivateKey).length, 1);
  });
  it('chặn khoá AWS, token GitHub và gán secret dài', () => {
    assert.equal(scanText('a.ts', `const k = '${fakeAwsKey}'`).length, 1);
    assert.equal(scanText('a.ts', `const t = '${fakeGithubToken}'`).length, 1);
    assert.equal(scanText('.env', `MASTER_SECRET=${fakeLongSecret}`).length, 1);
  });
  it('không chặn ví dụ, placeholder và đọc từ env', () => {
    assert.equal(
      scanText('.env.example', 'MASTER_SECRET=change-me-to-a-random-value-32chars').length,
      0,
    );
    assert.equal(scanText('a.ts', 'const s = process.env.MASTER_SECRET').length, 0);
    assert.equal(scanText('a.md', 'LAB_SECRET=<labSecret>').length, 0);
  });
  it('không chặn code bình thường', () => {
    assert.equal(
      scanText('a.ts', 'export const x = 1; // secret handling is documented').length,
      0,
    );
  });
  it('báo đúng số dòng', () => {
    assert.equal(scanText('a', `ok\nok\nMASTER_SECRET=${fakeLongSecret}`)[0]?.line, 3);
  });
});

describe('ALLOWLIST — ngoại lệ tường minh cho cảnh báo giả (REP-036)', () => {
  it('mỗi ngoại lệ bắt buộc có lý do, không để trống', () => {
    for (const entry of ALLOWLIST) {
      assert.ok(entry.path.trim().length > 0, 'ngoại lệ thiếu path');
      assert.ok(entry.reason.trim().length > 10, `ngoại lệ ${entry.path} thiếu lý do`);
    }
  });

  it('không có ngoại lệ thì dòng test fixture của portal bị chặn thật', () => {
    const line = "MASTER_SECRET: 'test-master-secret-test-master-secret-00',";
    // Tên file ngoài mẫu apps/portal/*.test.ts: không được miễn, chứng minh
    // rule gốc vẫn hoạt động và ngoại lệ không làm nó vô hiệu toàn cục.
    assert.equal(scanText('apps/orchestrator/config.ts', line).length, 1);
  });

  it('file khớp mẫu apps/portal/*.test.ts được miễn cảnh báo giả', () => {
    const line = "MASTER_SECRET: 'test-master-secret-test-master-secret-00',";
    assert.equal(scanText('apps/portal/vi-du.test.ts', line).length, 0);
  });

  it('mọi file *.test.ts hiện có trong apps/portal không còn cảnh báo giả', () => {
    const dir = join(import.meta.dirname, '..', 'apps', 'portal');
    const files = readdirSync(dir).filter((f) => f.endsWith('.test.ts'));
    assert.ok(files.length > 0, 'không tìm thấy file test nào để kiểm chứng');
    for (const f of files) {
      const text = readFileSync(join(dir, f), 'utf8');
      assert.equal(scanText(`apps/portal/${f}`, text).length, 0, `cảnh báo giả ở apps/portal/${f}`);
    }
  });

  it('ngoại lệ cho cli/secret-scan.test.ts che đúng nội dung chứa chuỗi giống secret', () => {
    assert.equal(scanText('cli/secret-scan.test.ts', fakePrivateKey).length, 0);
    assert.equal(scanText('cli/secret-scan.test.ts', `const k = '${fakeAwsKey}'`).length, 0);
  });
});
