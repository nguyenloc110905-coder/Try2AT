import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER = 'test-master-secret-test-master-secret-00';
const env = {
  MASTER_SECRET: MASTER,
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An,b:u_b:Bình,t:u_t:Thầy:staff',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(() => {
  srv = createApp(loadConfig(env), new MemoryStore()).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('API-057..060: /api/admin/*', () => {
  it('học viên bị chặn 403 trên mọi route /api/admin/*', async () => {
    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    for (const p of [
      '/api/admin/users',
      '/api/admin/users/u_a',
      '/api/admin/suspicious',
      '/api/admin/stats',
    ]) {
      assert.equal((await a.get(p)).status, 403);
    }
  });

  it('staff xem được danh sách người học, chi tiết, hàng chờ đáng ngờ và thống kê độ khó', async () => {
    const a = new Client(base);
    const b = new Client(base);
    const t = new Client(base);
    await a.post('/api/login', { code: 'a' });
    await b.post('/api/login', { code: 'b' });
    await t.post('/api/login', { code: 't' });

    const flagA = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_a');
    await a.post('/api/labs/ch01-orders-idor/submit', { flag: flagA });
    // u_b nộp nhầm flag của u_a -> vào hàng chờ suspicious
    await b.post('/api/labs/ch01-orders-idor/submit', { flag: flagA });

    const users = await t.get('/api/admin/users');
    assert.equal(users.status, 200);
    assert.equal(users.json().find((u: { id: string }) => u.id === 'u_a').solvedCount, 1);

    const detail = await t.get('/api/admin/users/u_a');
    assert.equal(detail.status, 200);
    assert.equal(detail.json().user.id, 'u_a');
    assert.equal(detail.json().submissions.length, 1);

    assert.equal((await t.get('/api/admin/users/khong-ton-tai')).status, 404);

    const susp = await t.get('/api/admin/suspicious');
    assert.equal(susp.status, 200);
    assert.equal(susp.json().length, 1);
    assert.equal(susp.json()[0].ownerUid, 'u_a');

    const stats = await t.get('/api/admin/stats');
    assert.equal(stats.status, 200);
    const ch01 = stats.json().find((s: { labId: string }) => s.labId === 'ch01-orders-idor');
    assert.equal(ch01.started, 2);
    assert.equal(ch01.solved, 1);
    assert.equal(ch01.solveRate, 0.5);
  });
});
