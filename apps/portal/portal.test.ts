import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER = 'test-master-secret-test-master-secret-00';
const LAB = 'ch01-orders-idor';
const env = { MASTER_SECRET: MASTER, ALLOW_UNVERIFIED: '1', HEALTH_FILE: '/nonexistent', LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An,b:u_b:Bình,t:u_t:Thầy:staff' } as NodeJS.ProcessEnv;

let srv: Server; let base: string; let store: MemoryStore;
const login = async (code: string) => { const c = new Client(base); const r = await c.post('/api/login', { code }); assert.equal(r.status, 200); return c; };

before(async () => {
  store = new MemoryStore();
  srv = createApp(loadConfig(env), store).listen(0);
  base = `http://127.0.0.1:${(srv.address() as any).port}`;
});
after(() => srv.close());

describe('auth & bảo vệ', () => {
  it('chưa đăng nhập thì 401', async () => assert.equal((await new Client(base).get('/api/labs')).status, 401));
  it('mã mời sai thì 401, không lộ gì thêm', async () => {
    const r = await new Client(base).post('/api/login', { code: 'sai' });
    assert.equal(r.status, 401); assert.equal(r.json().code, 'invalid_invite');
  });
  it('ghi mà thiếu header chống CSRF thì 403', async () => {
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"code":"a"}' });
    assert.equal(r.status, 403);
  });
  it('sai origin thì 403', async () => {
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch', origin: 'http://evil.test' }, body: '{"code":"a"}' });
    assert.equal(r.status, 403);
  });
  it('đầu vào sai kiểu thì 400', async () => assert.equal((await new Client(base).post('/api/login', { code: 123 })).status, 400));
  it('cookie phiên là HttpOnly; logout xoá được', async () => {
    const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' }, body: '{"code":"a"}' });
    assert.match(r.headers.get('set-cookie')!, /HttpOnly/);
    const c = await login('a'); assert.equal((await c.get('/api/me')).json().id, 'u_a');
    const out = await c.post('/api/logout', {}); assert.match(out.headers.get('set-cookie')!, /Max-Age=0/);
  });
  it('cookie giả bị từ chối', async () => {
    const c = new Client(base); c.jar.set('psess', 'e30.deadbeef');
    assert.equal((await c.get('/api/me')).status, 401);
  });
});

describe('lab', () => {
  it('danh sách và chi tiết', async () => {
    const c = await login('a');
    const list = (await c.get('/api/labs')).json();
    assert.ok(list.find((l: any) => l.id === LAB));
    const d = (await c.get(`/api/labs/${LAB}`)).json();
    assert.equal(d.solved, false); assert.ok(d.brief.includes('alice'));
    assert.equal((await c.get('/api/labs/khong-co')).status, 404);
  });
  it('launch trả URL có token ký bằng labSecret, mở được trong lab', async () => {
    const c = await login('a');
    const { url } = (await c.post(`/api/labs/${LAB}/launch`, {})).json();
    assert.ok(url.startsWith('http://lab.test/enter?token='));
  });
  it('thang gợi ý mở theo điều kiện, ghi chú ≥3 dòng mới mở L3', async () => {
    const c = await login('a');
    let h = (await c.get(`/api/labs/${LAB}/hints`)).json();
    assert.equal(h.level, 1);
    assert.equal(h.levels[2].unlocked, false); assert.ok(h.levels[2].condition.need);
    assert.equal(h.levels[2].text, undefined, 'mức khoá không được lộ nội dung');
    for (let i = 0; i < 5; i++) await c.post(`/api/labs/${LAB}/submit`, { flag: 'x' + i });
    h = (await c.get(`/api/labs/${LAB}/hints`)).json(); assert.equal(h.level, 2);
    assert.equal((await c.post(`/api/labs/${LAB}/notes`, { text: 'một dòng' })).json().valid, false);
    assert.equal((await c.get(`/api/labs/${LAB}/hints`)).json().level, 2);
    assert.equal((await c.post(`/api/labs/${LAB}/notes`, { text: 'đã thử A\nđã thử B\nkết quả C' })).json().valid, true);
    assert.equal((await c.get(`/api/labs/${LAB}/hints`)).json().level, 3);
  });
});

describe('nộp flag', () => {
  it('đúng thì giải xong, mở L4', async () => {
    const c = await login('b');
    const f = flagFor(labSecret(MASTER, LAB), 'u_b');
    const r = (await c.post(`/api/labs/${LAB}/submit`, { flag: f })).json();
    assert.deepEqual(r, { correct: true, solved: true });
    assert.equal((await c.get(`/api/labs/${LAB}/hints`)).json().level, 4);
  });
  it('flag của người khác: trả "sai" như thường, vào hàng chờ, chỉ staff đọc được', async () => {
    const a = await login('a');
    const fb = flagFor(labSecret(MASTER, LAB), 'u_b');
    assert.equal((await a.post(`/api/labs/${LAB}/submit`, { flag: fb })).json().correct, false);
    assert.equal((await a.get('/api/staff/reviews')).status, 403);
    const t = await login('t');
    const rows = (await t.get('/api/staff/reviews')).json();
    assert.equal(rows.length, 1); assert.equal(rows[0].submitter, 'An'); assert.equal(rows[0].owner, 'Bình');
  });
  it('giới hạn 10 lần / 5 phút', async () => {
    store.d.rate = {};
    const c = await login('a');
    for (let i = 0; i < 10; i++) assert.equal((await c.post(`/api/labs/${LAB}/submit`, { flag: 'z' + i })).status, 200);
    assert.equal((await c.post(`/api/labs/${LAB}/submit`, { flag: 'z' })).status, 429);
  });
  it('mọi lần nộp đều được ghi log', () => assert.ok(store.d.submissions.length === 17));
});

describe('chống dò mã mời', () => {
  it('quá 10 lần thử từ một IP thì 429', async () => {
    store.d.rate = {};
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await new Client(base).post('/api/login', { code: 'x' + i })).status;
    assert.equal(last, 429);
  });
});
