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
  INVITES: 'a:u_a:An,b:u_b:Bình',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(() => {
  srv = createApp(loadConfig(env), new MemoryStore()).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('API-033 & API-034: POST /api/labs/:id/reset', () => {
  it('chỉ reset tiến độ làm việc của người gọi, giữ nguyên solvedAt nếu đã giải và không ảnh hưởng người khác', async () => {
    const a = new Client(base);
    const b = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    assert.equal((await b.post('/api/login', { code: 'b' })).status, 200);

    // A makes a wrong attempt before solving; B solves cleanly
    await a.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{wrong-attempt}' });
    const flagA = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_a');
    const flagB = flagFor(labSecret(MASTER, 'ch01-orders-idor'), 'u_b');
    await a.post('/api/labs/ch01-orders-idor/submit', { flag: flagA });
    await b.post('/api/labs/ch01-orders-idor/submit', { flag: flagB });

    const beforeA = (await a.get('/api/labs/ch01-orders-idor')).json();
    assert.equal(beforeA.solved, true);
    assert.equal(beforeA.progress.wrongSubmits, 1);

    const res = await a.post('/api/labs/ch01-orders-idor/reset', {});
    assert.equal(res.status, 200);
    assert.equal(res.json().ok, true);
    assert.equal(res.json().solvedPreserved, true);

    const detailA = (await a.get('/api/labs/ch01-orders-idor')).json();
    const detailB = (await b.get('/api/labs/ch01-orders-idor')).json();
    // Working counters reset for A while earned completion (solvedAt) is preserved
    assert.equal(detailA.solved, true);
    assert.equal(detailA.progress.solvedAt, beforeA.progress.solvedAt);
    assert.equal(detailA.progress.wrongSubmits, 0);
    assert.equal(detailA.progress.activeMinutes, 0);
    // B is completely unaffected
    assert.equal(detailB.solved, true);
  });

  it('giới hạn tần suất reset: quá 5 lần / 5 phút trả 429', async () => {
    const b = new Client(base);
    assert.equal((await b.post('/api/login', { code: 'b' })).status, 200);
    for (let i = 0; i < 5; i++) {
      assert.equal((await b.post('/api/labs/ch01-orders-idor/reset', {})).status, 200);
    }
    const limited = await b.post('/api/labs/ch01-orders-idor/reset', {});
    assert.equal(limited.status, 429);
    assert.equal(limited.json().code, 'rate_limited');
  });
});
