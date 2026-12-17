import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { recordCapstoneStep } from '../../core/hints.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const env = {
  MASTER_SECRET: 'test-master-secret-test-master-secret-00',
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'staff1:u_staff:GV:staff,stu1:u_stu:HV',
  FIREBASE_PROJECT_ID: 'test',
} as NodeJS.ProcessEnv;

let srv: Server;
let base: string;

before(async () => {
  srv = createApp(loadConfig(env), new MemoryStore()).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('CAP-015/021, INF-017 & OBS-014/015/017', () => {
  it('recordCapstoneStep ghi nhận bước ở server và không đếm trùng khi lặp lại', () => {
    let steps: string[] = [];
    steps = recordCapstoneStep(steps, 'step-1');
    steps = recordCapstoneStep(steps, 'step-1');
    steps = recordCapstoneStep(steps, 'step-2');
    steps = recordCapstoneStep(steps, '  ');
    assert.deepEqual(steps, ['step-1', 'step-2']);
  });

  it('GET /api/version trả phiên bản portal và GET /api/admin/metrics chỉ mở cho staff', async () => {
    const anon = new Client(base);
    const ver = await anon.get('/api/version');
    assert.equal(ver.status, 200);
    assert.ok(typeof ver.json().version === 'string' && ver.json().version.length > 0);

    assert.equal((await anon.get('/api/admin/metrics')).status, 401);

    const stu = new Client(base);
    assert.equal((await stu.post('/api/login', { code: 'stu1' })).status, 200);
    assert.equal((await stu.get('/api/admin/metrics')).status, 403);

    const staff = new Client(base);
    assert.equal((await staff.post('/api/login', { code: 'staff1' })).status, 200);
    const m = await staff.get('/api/admin/metrics');
    assert.equal(m.status, 200);
    assert.ok(m.json().requestCount >= 1);
    assert.equal(typeof m.json().avgLatencyMs, 'number');
    assert.equal(typeof m.json().launches, 'number');
    assert.equal(typeof m.json().solves, 'number');

    const inst = await stu.get('/api/labs/ch01-orders-idor/instance');
    assert.equal(inst.status, 200);
    assert.equal(inst.json().status, 'ready');

    assert.equal((await stu.get('/api/labs/ch01-orders-idor/hints')).status, 200);
    const hh = await staff.get('/api/admin/hints-history');
    assert.equal(hh.status, 200);
    assert.ok(hh.json().history.length >= 1);
  });

  it('LEG-005: pruneOldSubmissions xoá bản ghi quá hạn lưu trữ', async () => {
    const s = new MemoryStore();
    await s.addSubmission({
      uid: 'u1',
      labId: 'l1',
      value: 'x',
      correct: false,
      ts: Date.now() - 10_000,
    });
    await s.addSubmission({ uid: 'u1', labId: 'l1', value: 'y', correct: true, ts: Date.now() });
    assert.equal(await s.pruneOldSubmissions(5_000), 1);
    assert.equal((await s.listSubmissions({})).length, 1);
  });
});
