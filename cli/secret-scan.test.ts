import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { scanText } from './secret-scan.ts';

// Chuỗi test được ghép lúc chạy để file này không tự khớp luật quét.
const fakePrivateKey = ['-----', 'BEGIN ', 'RSA PRIVATE KEY', '-----'].join('');
const fakeAws = 'AKIA' + 'ABCDEFGHIJKLMNOP';
const longSecret = 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6';

describe('secret-scan (REP-035)', () => {
  it('chặn chuỗi giống khoá riêng', () => {
    assert.equal(scanText('x.pem', `${fakePrivateKey}\nMIIE...`).length, 1);
  });
  it('chặn khoá AWS và gán secret dài', () => {
    assert.equal(scanText('a.ts', `const k = '${fakeAws}'`).length, 1);
    assert.equal(scanText('.env', `MASTER_SECRET=${longSecret}`).length, 1);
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
    assert.equal(scanText('a', `ok\nok\nMASTER_SECRET=${longSecret}`)[0]?.line, 3);
  });
});
