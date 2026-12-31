import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { flagFor, labSecret } from '../../core/crypto.ts';
import type { IdentityVerifier } from '../../core/identity.ts';
import { MemoryStore } from '../../core/store.ts';
import { Client } from '../../cli/harness.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const MASTER = 'test-master-secret-test-master-secret-00';
const LAB = 'ch01-orders-idor';
const env = {
  MASTER_SECRET: MASTER,
  ALLOW_UNVERIFIED: '1',
  HEALTH_FILE: '/nonexistent',
  LAB_URL_TEMPLATE: 'http://lab.test',
  INVITES: 'a:u_a:An,b:u_b:Bình,t:u_t:Thầy:staff,c:u_c:Chi,d:u_d:Dũng',
  FIREBASE_PROJECT_ID: 'test',
  OPEN_SIGNUP: '0',
} as NodeJS.ProcessEnv;

// Token giả: "<provider>|<uid>|<đệm cho đủ dài>"; thứ khác thì không xác minh được.
const fakeVerifier: IdentityVerifier = {
  async verify(t) {
    const [provider, uid] = t.split('|');
    return provider === 'google.com' || provider === 'facebook.com'
      ? { key: `${provider}_${uid}`, provider }
      : null;
  },
};
const tok = (provider: string, uid: string) => `${provider}|${uid}|${'x'.repeat(20)}`;
let srv: Server;
let base: string;
let store: MemoryStore;
const login = async (code: string) => {
  const c = new Client(base);
  const r = await c.post('/api/login', { code });
  assert.equal(r.status, 200);
  return c;
};

before(async () => {
  store = new MemoryStore();
  srv = createApp(loadConfig(env), store, fakeVerifier).listen(0);
  base = `http://127.0.0.1:${(srv.address() as any).port}`;
});
after(() => srv.close());

describe('auth & bảo vệ', () => {
  it('chưa đăng nhập thì 401', async () =>
    assert.equal((await new Client(base).get('/api/labs')).status, 401));
  it('mã mời sai thì 401, không lộ gì thêm', async () => {
    const r = await new Client(base).post('/api/login', { code: 'sai' });
    assert.equal(r.status, 401);
    assert.equal(r.json().code, 'invalid_invite');
  });
  it('ghi mà thiếu header chống CSRF thì 403', async () => {
    const r = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"code":"a"}',
    });
    assert.equal(r.status, 403);
  });
  it('sai origin thì 403', async () => {
    const r = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'fetch',
        origin: 'http://evil.test',
      },
      body: '{"code":"a"}',
    });
    assert.equal(r.status, 403);
  });
  it('đầu vào sai kiểu thì 400', async () =>
    assert.equal((await new Client(base).post('/api/login', { code: 123 })).status, 400));
  it('cookie phiên là HttpOnly; logout xoá được', async () => {
    const r = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
      body: '{"code":"a"}',
    });
    assert.match(r.headers.get('set-cookie')!, /HttpOnly/);
    const c = await login('a');
    assert.equal((await c.get('/api/me')).json().id, 'u_a');
    const out = await c.post('/api/logout', {});
    assert.match(out.headers.get('set-cookie')!, /Max-Age=0/);
  });
  it('cookie giả bị từ chối', async () => {
    const c = new Client(base);
    c.jar.set('psess', 'e30.deadbeef');
    assert.equal((await c.get('/api/me')).status, 401);
  });
});

describe('lab', () => {
  it('saves one Journal entry when the same request is retried concurrently', async () => {
    const c = await login('c');
    const anotherSession = await login('c');
    const other = await login('d');
    const requestId = '0123456789abcdef0123456789abcdef';
    const text = 'An observation to preserve across a retry.';
    const responses = await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        (index % 2 ? anotherSession : c).post(`/api/labs/${LAB}/notes`, { text, requestId }),
      ),
    );
    assert.ok(responses.every((response) => response.status === 200));
    assert.equal(new Set(responses.map((response) => response.json().id)).size, 1);
    const notes = (await c.get(`/api/labs/${LAB}/notes`)).json();
    const entries = Array.isArray(notes) ? notes : notes.notes;
    assert.equal(entries.filter((entry: { text: string }) => entry.text === text).length, 1);
    const conflict = await c.post(`/api/labs/${LAB}/notes`, {
      text: 'A different note.',
      requestId,
    });
    assert.equal(conflict.status, 409);
    assert.equal(
      (await other.post(`/api/labs/${LAB}/notes`, { text: 'Another learner.', requestId })).status,
      200,
    );
    assert.equal(
      (await c.post(`/api/labs/${LAB}/notes`, { text, requestId: '../bad' })).status,
      400,
    );
  });
  it('danh sách và chi tiết', async () => {
    const c = await login('a');
    const list = (await c.get('/api/labs')).json();
    assert.ok(list.find((l: any) => l.id === LAB));
    const d = (await c.get(`/api/labs/${LAB}`)).json();
    assert.equal(d.solved, false);
    assert.ok(d.brief.includes('alice'));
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
    assert.equal(h.levels[2].unlocked, false);
    assert.ok(h.levels[2].condition.need);
    assert.equal(h.levels[2].text, undefined, 'mức khoá không được lộ nội dung');
    for (let i = 0; i < 5; i++) await c.post(`/api/labs/${LAB}/submit`, { flag: 'x' + i });
    h = (await c.get(`/api/labs/${LAB}/hints`)).json();
    assert.equal(h.level, 2);
    assert.equal(
      (await c.post(`/api/labs/${LAB}/notes`, { text: 'một dòng' })).json().valid,
      false,
    );
    assert.equal((await c.get(`/api/labs/${LAB}/hints`)).json().level, 2);
    assert.equal(
      (await c.post(`/api/labs/${LAB}/notes`, { text: 'đã thử A\nđã thử B\nkết quả C' })).json()
        .valid,
      true,
    );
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
    assert.equal(rows.length, 1);
    assert.equal(rows[0].submitter, 'An');
    assert.equal(rows[0].owner, 'Bình');
  });
  it('giới hạn 10 lần / 5 phút', async () => {
    store.d.rate = {};
    const c = await login('a');
    for (let i = 0; i < 10; i++)
      assert.equal((await c.post(`/api/labs/${LAB}/submit`, { flag: 'z' + i })).status, 200);
    assert.equal((await c.post(`/api/labs/${LAB}/submit`, { flag: 'z' })).status, 429);
  });
  it('mọi lần nộp đều được ghi log', () => assert.ok(store.d.submissions.length === 17));
});

describe('chống dò mã mời', () => {
  it('quá 10 lần thử từ một IP thì 429', async () => {
    store.d.rate = {};
    let last = 0;
    for (let i = 0; i < 12; i++)
      last = (await new Client(base).post('/api/login', { code: 'x' + i })).status;
    assert.equal(last, 429);
  });
});

describe('đăng nhập Google/Facebook', () => {
  it('config báo social bật', async () =>
    assert.deepEqual((await new Client(base).get('/api/auth/config')).json(), {
      social: true,
      codeLogin: true,
      openSignup: false,
      providers: {
        google: true,
        github: true,
        facebook: true,
        emailPassword: true,
        inviteCode: true,
      },
    }));
  it('chưa có mã mời thì 403 invite_required, chưa có phiên', async () => {
    const c = new Client(base);
    const r = await c.post('/api/auth/social', { idToken: tok('google.com', 'g1') });
    assert.equal(r.status, 403);
    assert.equal(r.json().code, 'invite_required');
    assert.equal((await c.get('/api/me')).status, 401);
  });
  it('mã mời sai thì 401', async () => {
    const r = await new Client(base).post('/api/auth/social', {
      idToken: tok('google.com', 'g1'),
      code: 'sai',
    });
    assert.equal(r.status, 401);
    assert.equal(r.json().code, 'invalid_invite');
  });
  it('token không xác minh được hoặc không phải Google/Facebook thì 401', async () => {
    for (const t of [tok('password', 'p1'), tok('anonymous', 'a1'), 'rac-roi'.padEnd(30, 'x')])
      assert.equal(
        (await new Client(base).post('/api/auth/social', { idToken: t, code: 'c' })).status,
        401,
      );
  });
  it('lần đầu kèm mã: vào được; lần sau không cần mã', async () => {
    const c = new Client(base);
    const r = await c.post('/api/auth/social', { idToken: tok('google.com', 'g2'), code: 'c' });
    assert.equal(r.status, 200);
    assert.equal(r.json().id, 'u_c');
    assert.equal((await c.get('/api/me')).json().id, 'u_c');
    const again = new Client(base);
    assert.equal(
      (await again.post('/api/auth/social', { idToken: tok('google.com', 'g2') })).json().id,
      'u_c',
    );
  });
  it('mã đã gắn với danh tính này thì dùng lại vẫn được; danh tính khác dùng mã đó thì 409', async () => {
    assert.equal(
      (
        await new Client(base).post('/api/auth/social', {
          idToken: tok('google.com', 'g2'),
          code: 'c',
        })
      ).status,
      200,
    );
    const r = await new Client(base).post('/api/auth/social', {
      idToken: tok('facebook.com', 'f9'),
      code: 'c',
    });
    assert.equal(r.status, 409);
    assert.equal(r.json().code, 'invite_taken');
  });
  it('Facebook cũng được', async () => {
    const r = await new Client(base).post('/api/auth/social', {
      idToken: tok('facebook.com', 'f1'),
      code: 'd',
    });
    assert.equal(r.status, 200);
    assert.equal(r.json().id, 'u_d');
  });
  it('đăng nhập xã hội cũng chịu CSRF', async () => {
    const r = await fetch(`${base}/api/auth/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken: tok('google.com', 'g2') }),
    });
    assert.equal(r.status, 403);
  });
  it('CODE_LOGIN=0 thì /login bằng mã bị khoá, social vẫn chạy', async () => {
    const s2 = createApp(
      loadConfig({ ...env, CODE_LOGIN: '0' }),
      new MemoryStore(),
      fakeVerifier,
    ).listen(0);
    const b2 = `http://127.0.0.1:${(s2.address() as any).port}`;
    try {
      const c = new Client(b2);
      const r = await c.post('/api/login', { code: 'a' });
      assert.equal(r.status, 403);
      assert.equal(r.json().code, 'code_login_disabled');
      assert.equal(
        (await c.post('/api/auth/social', { idToken: tok('google.com', 'z'), code: 'a' })).status,
        200,
      );
    } finally {
      s2.close();
    }
  });
  it('không có verifier thì social trả 404', async () => {
    const s3 = createApp(loadConfig(env), new MemoryStore()).listen(0);
    try {
      const r = await new Client(`http://127.0.0.1:${(s3.address() as any).port}`).post(
        '/api/auth/social',
        { idToken: tok('google.com', 'q'), code: 'a' },
      );
      assert.equal(r.status, 404);
    } finally {
      s3.close();
    }
  });
});

describe('trang chủ (/api/home)', () => {
  before(() => {
    store.d.rate = {};
  }); // bài trước đã làm đầy hạn mức đăng nhập của IP này
  it('cần đăng nhập', async () =>
    assert.equal((await new Client(base).get('/api/home')).status, 401));
  it('học viên mới: chưa giải gì, gợi ý bài đầu tiên, không thấy số hàng chờ', async () => {
    const c = await login('d');
    const labs = (await c.get('/api/labs')).json() as {
      id: string;
      chapter: number;
    }[];
    const h = (await c.get('/api/home')).json();
    assert.equal(h.stats.solved, 0);
    assert.equal(h.stats.total, labs.length);
    assert.ok(h.stats.total >= 1);
    assert.equal(h.next.id, labs[0]!.id);
    assert.equal(h.next.inProgress, false);
    assert.equal(h.allSolved, false);
    assert.equal(h.pendingReviews, null);
    assert.equal(h.user.id, 'u_d');
    assert.ok(h.chapters.length >= 1);
  });
  it('mở bài thì thành "đang làm"; giải hết thì allSolved', async () => {
    const c = await login('c');
    await store.saveEntitlement({
      uid: 'u_c',
      plan: 'pro',
      status: 'active',
      vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
      updatedAt: Date.now(),
    });
    const labs = (await c.get('/api/labs')).json() as { id: string }[];
    await c.post(`/api/labs/${LAB}/launch`, {});
    const afterLaunch = (await c.get('/api/home')).json();
    assert.equal(afterLaunch.next.id, LAB);
    assert.equal(afterLaunch.next.inProgress, true);
    await c.post(`/api/labs/${LAB}/submit`, { flag: flagFor(labSecret(MASTER, LAB), 'u_c') });
    const afterOne = (await c.get('/api/home')).json();
    assert.equal(afterOne.stats.solved, 1);
    if (labs.length > 1) {
      assert.equal(afterOne.allSolved, false);
      assert.ok(afterOne.next && afterOne.next.id !== LAB);
    }
    for (const l of labs) {
      if (l.id === LAB) continue;
      const r = await c.post(`/api/labs/${l.id}/submit`, {
        flag: flagFor(labSecret(MASTER, l.id), 'u_c'),
      });
      assert.equal(r.status, 200);
      assert.equal(r.json().correct, true);
    }
    const h = (await c.get('/api/home')).json();
    assert.equal(h.next, null);
    assert.equal(h.allSolved, true);
    assert.equal(h.stats.solved, labs.length);
  });
  it('staff thấy số mục chờ xem xét', async () => {
    const t = await login('t');
    assert.equal(typeof (await t.get('/api/home')).json().pendingReviews, 'number');
  });
});

describe('log và nhật ký cho staff', () => {
  before(() => {
    store.d.rate = {};
  });
  it('chỉ staff xem được log nộp flag và nhật ký', async () => {
    const a = await login('a');
    for (const p of ['/api/staff/submissions', '/api/staff/events'])
      assert.equal((await a.get(p)).status, 403);
  });
  it('đăng nhập, mở lab, giải xong đều vào nhật ký; lastLoginAt được ghi', async () => {
    const d = await login('d');
    await d.post(`/api/labs/${LAB}/launch`, {});
    await d.post(`/api/labs/${LAB}/submit`, { flag: flagFor(labSecret(MASTER, LAB), 'u_d') });
    const t = await login('t');
    const ev = (await t.get('/api/staff/events')).json();
    const mine = ev.filter((e: any) => e.uid === 'u_d').map((e: any) => e.type);
    for (const k of ['login', 'launch', 'solve']) assert.ok(mine.includes(k), `thiếu sự kiện ${k}`);
    assert.equal(ev.find((e: any) => e.uid === 'u_d').user, 'Dũng');
    assert.ok((await store.getUser('u_d'))!.lastLoginAt! > 0);
    assert.ok((await store.getUser('u_d'))!.createdAt! > 0);
  });
  it('log nộp lọc theo người, có tên và giá trị', async () => {
    const t = await login('t');
    const rows = (await t.get('/api/staff/submissions?uid=u_d')).json();
    assert.ok(rows.length >= 1);
    assert.ok(rows.every((r: any) => r.uid === 'u_d'));
    assert.equal(rows[0].user, 'Dũng');
    assert.ok(rows[0].value.startsWith('FLAG{'));
  });
  it('giải lại lần nữa không tạo thêm sự kiện solve', async () => {
    const d = await login('d');
    await d.post(`/api/labs/${LAB}/submit`, { flag: flagFor(labSecret(MASTER, LAB), 'u_d') });
    const t = await login('t');
    const solves = (await t.get('/api/staff/events'))
      .json()
      .filter((e: any) => e.uid === 'u_d' && e.type === 'solve');
    assert.equal(solves.length, 1);
  });
});
