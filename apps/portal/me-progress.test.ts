import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const env = {
  MASTER_SECRET: 'test-master-secret-test-master-secret-00',
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An,b:u_b:Bình',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(async () => {
  const store = new MemoryStore();
  srv = createApp(loadConfig(env), store).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('API-052: GET /api/me/progress', () => {
  it('chưa đăng nhập thì 401', async () => {
    const r = await new Client(base).get('/api/me/progress');
    assert.equal(r.status, 401);
  });

  it('chỉ trả tiến độ của chính người gọi, thử truyền uid người khác vẫn bị bỏ qua', async () => {
    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    assert.equal(
      (await a.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{sai}' })).status,
      200,
    );

    const progA = await a.get('/api/me/progress');
    assert.equal(progA.status, 200);
    assert.equal(progA.json().uid, 'u_a');
    const rowA = progA.json().labs.find((l: { id: string }) => l.id === 'ch01-orders-idor');
    assert.equal(rowA.wrongSubmits, 1);

    const b = new Client(base);
    assert.equal((await b.post('/api/login', { code: 'b' })).status, 200);

    // Thử truyền uid/userId của u_a qua query string: chỉ được trả về dữ liệu của u_b.
    const progB = await b.get('/api/me/progress?uid=u_a&userId=u_a');
    assert.equal(progB.status, 200);
    assert.equal(progB.json().uid, 'u_b');
    const rowB = progB.json().labs.find((l: { id: string }) => l.id === 'ch01-orders-idor');
    assert.equal(rowB.wrongSubmits, 0);
    assert.equal(rowB.started, false);
  });
});
