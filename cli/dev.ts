// npm run dev: chạy portal + web + lab cùng lúc, nạp .env. Ctrl-C tắt hết.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { labSecret } from '../core/crypto.ts';
import { listLabIds, loadLab } from '../core/spec.ts';

if (!existsSync('.env')) { console.error('Chưa có .env. Chạy: npm run setup'); process.exit(1); }
process.loadEnvFile('.env');
const env = { ...process.env, ALLOW_UNVERIFIED: process.env.ALLOW_UNVERIFIED ?? '1', LOG_REQUESTS: process.env.LOG_REQUESTS ?? '1' } as Record<string, string>;
const master = env.MASTER_SECRET;
if (!master || master.length < 32) { console.error('MASTER_SECRET thiếu hoặc quá ngắn'); process.exit(1); }

const labs = listLabIds().map(loadLab).filter((l) => l.class === 'A');
const kids = [
  ['portal', 'tsx', ['apps/portal/server.ts'], env],
  ['web   ', 'next', ['dev', 'apps/web', '-p', '3001'], env],
  // Lab chỉ nhận labSecret của chính nó, không có MASTER_SECRET.
  ...labs.slice(0, 1).map((l) => [`lab   `, 'tsx', ['apps/lab-shop/server.ts'], {
    PATH: env.PATH, LAB_ID: l.id, LAB_SECRET: labSecret(master, l.id), PORT: '4100', DATA_DIR: `data/lab-${l.id}`,
  }] as const),
] as const;

const procs = kids.map(([name, bin, args, e]) => {
  const c = spawn(`node_modules/.bin/${bin}`, [...args], { env: e as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  const pipe = (s: NodeJS.ReadableStream) => s.on('data', (d) => String(d).split('\n').filter(Boolean).forEach((l) => console.log(`[${name}] ${l}`)));
  pipe(c.stdout!); pipe(c.stderr!);
  c.on('exit', (code) => { console.log(`[${name}] thoát (${code}), tắt tất cả`); stop(); });
  return c;
});
function stop() { procs.forEach((p) => p.kill()); setTimeout(() => process.exit(0), 300); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);

const codes = (env.INVITES ?? '').split(',').map((x) => x.trim().split(':')).filter((p) => p[0]);
setTimeout(() => {
  console.log('\n  Web:    http://localhost:3001');
  console.log('  Store:  ' + (env.STORE ?? 'memory'));
  console.log('  Mã mời: ' + codes.map(([c, , n, r]) => `${c} (${n ?? ''}${r === 'staff' ? ', staff' : ''})`).join(' | ') + '\n');
}, 6000);
