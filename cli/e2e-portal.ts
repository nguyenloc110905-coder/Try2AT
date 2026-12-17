// Kiểm tay xuyên suốt portal -> lab. Chạy: npm run e2e
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, assert } from './harness.ts';
import { flagFor, labSecret } from '../core/crypto.ts';

const MASTER = 'e2e-master-secret-e2e-master-secret-1234';
const STORE_FILE = join(tmpdir(), 'e2e-portal.json');
const LAB_DATA_DIR = join(tmpdir(), 'e2e-lab');
const env = {
  ...process.env,
  MASTER_SECRET: MASTER,
  PORTAL_PORT: '3911',
  STORE_FILE,
  INVITES: 'c1:u_s1:S1,c2:u_s2:S2',
  ALLOW_UNVERIFIED: '1',
  LAB_URL_TEMPLATE: 'http://127.0.0.1:4911',
  STORE: process.env.STORE ?? 'memory',
};
const sp = (f: string, e: Record<string, string | undefined>) =>
  spawn(process.execPath, ['--import', 'tsx', f], {
    env: e as NodeJS.ProcessEnv,
    stdio: 'inherit',
  });
rmSync(STORE_FILE, { force: true });
rmSync(LAB_DATA_DIR, { recursive: true, force: true });
const portal = sp('apps/portal/server.ts', env);
const lab = sp('apps/lab-shop/server.ts', {
  ...env,
  LAB_ID: 'ch01-orders-idor',
  LAB_SECRET: labSecret(MASTER, 'ch01-orders-idor'),
  PORT: '4911',
  DATA_DIR: LAB_DATA_DIR,
  MASTER_SECRET: undefined,
});
async function waitReady(url: string, label: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until service starts listening
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${label} failed to become ready at ${url} within ${timeoutMs}ms`);
}

try {
  await Promise.all([
    waitReady('http://127.0.0.1:3911/healthz', 'portal'),
    waitReady('http://127.0.0.1:4911/healthz', 'lab-shop'),
  ]);
  const p = new Client('http://127.0.0.1:3911');
  assert((await p.get('/api/labs')).status === 401, 'chưa login thì 401');
  assert((await p.post('/api/login', { code: 'sai' })).status === 401, 'mã sai');
  assert((await p.post('/api/login', { code: 'c1' })).status === 200, 'login');
  const labs = (await p.get('/api/labs')).json();
  assert(
    Array.isArray(labs) &&
      labs.length >= 1 &&
      labs.some((x: { id?: string }) => x.id === 'ch01-orders-idor'),
    'thấy danh sách lab có ch01-orders-idor',
  );
  const { url } = (await p.post('/api/labs/ch01-orders-idor/launch', {})).json();
  const l = new Client('http://127.0.0.1:4911');
  assert(
    (await l.get(url.replace('http://127.0.0.1:4911', ''))).status === 302,
    'vào lab bằng token portal',
  );
  await l.post('/api/login', { username: 'alice', password: 'alice123' });
  const mine = (await l.get('/api/orders')).json();
  let flag = '';
  for (let id = mine[0].id - 3; id <= mine.at(-1).id + 3; id++) {
    const r = await l.get(`/api/orders/${id}`);
    if (r.status === 200 && r.json().note?.startsWith('FLAG{')) flag = r.json().note;
  }
  assert(
    flag === flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_s1'),
    'flag lab = flag portal tính',
  );
  assert(
    (await p.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{sai}' })).json().correct ===
      false,
    'sai',
  );
  let h = (await p.get('/api/labs/ch01-orders-idor/hints')).json();
  assert(
    h.level === 1 && h.levels.filter((x: { unlocked?: boolean }) => x.unlocked).length === 2,
    'mới chỉ mở L0-L1',
  );
  assert(
    (await p.post('/api/labs/ch01-orders-idor/submit', { flag })).json().correct === true,
    'đúng',
  );
  h = (await p.get('/api/labs/ch01-orders-idor/hints')).json();
  assert(h.level === 4, 'giải xong mở L4');
  // Flag của người khác vào hàng chờ, phản hồi vẫn là sai.
  const p2 = new Client('http://127.0.0.1:3911');
  await p2.post('/api/login', { code: 'c2' });
  assert(
    (await p2.post('/api/labs/ch01-orders-idor/submit', { flag })).json().correct === false,
    'flag của người khác không đúng',
  );
  for (let i = 0; i < 12; i++)
    await p2.post('/api/labs/ch01-orders-idor/submit', { flag: 'x' + i });
  assert(
    (await p2.post('/api/labs/ch01-orders-idor/submit', { flag: 'y' })).status === 429,
    'rate limit',
  );
  console.log('E2E OK');
} finally {
  portal.kill();
  lab.kill();
  process.exit(process.exitCode ?? 0);
}
