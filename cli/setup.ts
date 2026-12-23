// npm run setup: tạo .env với MASTER_SECRET ngẫu nhiên. Không ghi đè .env có sẵn.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env đã có, giữ nguyên.');
  process.exit(0);
}
const env = readFileSync('.env.example', 'utf8')
  .replace('change-me-to-64-hex-chars', randomBytes(32).toString('hex'))
  .replace(/^INVITES=.*$/m, `INVITES="${randomBytes(4).toString('hex')}:u_admin:Quản trị:staff"`);
writeFileSync('.env', env, { mode: 0o600 });
console.log('Đã tạo .env (quyền 600). Mã mời staff đầu tiên nằm trong INVITES.');
