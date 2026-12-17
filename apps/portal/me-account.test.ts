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
let store: MemoryStore;

before(async () => {
  store = new MemoryStore();
  srv = createApp(loadConfig(env), store).listen(0);
  base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
});

after(() => srv.close());

describe('PAG-054 / LEG-008 / LEG-007: /api/me account lifecycle', () => {
  it('PATCH /api/me từ chối chưa đăng nhập và tên rỗng, cập nhật tên hợp lệ', async () => {
    const anon = await new Client(base).patch('/api/me', { name: 'X' });
    assert.equal(anon.status, 401);

    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);

    const blank = await a.patch('/api/me', { name: '   ' });
    assert.equal(blank.status, 400);

    const ok = await a.patch('/api/me', { name: '  An Nguyễn  ' });
    assert.equal(ok.status, 200);
    assert.equal(ok.json().name, 'An Nguyễn');

    const me = await a.get('/api/me');
    assert.equal(me.status, 200);
    assert.equal(me.json().name, 'An Nguyễn');
  });

  it('GET /api/me/export xuất đủ collection của người gọi và không lộ người khác', async () => {
    const anon = await new Client(base).get('/api/me/export');
    assert.equal(anon.status, 401);

    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);
    await a.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{sai}' });
    await store.addNote('u_a', 'ch01-orders-idor', 'ghi chú riêng của An');
    await store.linkIdentity('google:a-sub', 'u_a');

    const b = new Client(base);
    assert.equal((await b.post('/api/login', { code: 'b' })).status, 200);
    await b.post('/api/labs/ch01-orders-idor/submit', { flag: 'FLAG{sai_b}' });

    const exp = await a.get('/api/me/export');
    assert.equal(exp.status, 200);
    assert.match(
      exp.headers.get('content-disposition') ?? '',
      /attachment; filename="try2at-export-u_a\.json"/,
    );

    const body = exp.json();
    assert.equal(body.user.id, 'u_a');
    assert.ok(body.progress['ch01-orders-idor']);
    assert.equal(body.notes['ch01-orders-idor'][0], 'ghi chú riêng của An');
    assert.ok(body.submissions.every((s: { uid: string }) => s.uid === 'u_a'));
    assert.ok(body.events.every((e: { uid: string }) => e.uid === 'u_a'));
    assert.deepEqual(body.identities, ['google:a-sub']);
  });

  it('DELETE /api/me xoá sạch dữ liệu của người gọi và giữ nguyên người khác', async () => {
    const anon = await new Client(base).delete('/api/me');
    assert.equal(anon.status, 401);

    const a = new Client(base);
    assert.equal((await a.post('/api/login', { code: 'a' })).status, 200);

    const del = await a.delete('/api/me');
    assert.equal(del.status, 200);
    assert.equal(del.json().ok, true);

    const afterMe = await a.get('/api/me');
    assert.equal(afterMe.status, 401);

    const remainingA = await store.exportUserData('u_a');
    assert.equal(remainingA.user, null);
    assert.deepEqual(remainingA.progress, {});
    assert.deepEqual(remainingA.submissions, []);
    assert.deepEqual(remainingA.notes, {});
    assert.deepEqual(remainingA.reviews, []);
    assert.deepEqual(remainingA.events, []);
    assert.deepEqual(remainingA.identities, []);

    const remainingB = await store.exportUserData('u_b');
    assert.equal(remainingB.user?.id, 'u_b');
    assert.ok(remainingB.submissions.length >= 1);
  });
});
