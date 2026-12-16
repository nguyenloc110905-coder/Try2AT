import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
process.env.LABS_DIR = join(import.meta.dirname, 'fixtures', 'labs');   // lab giả để thử điều kiện tiên quyết, chứng chỉ

const { flagFor, labSecret } = await import('../../core/crypto.ts');
const { MemoryStore } = await import('../../core/store.ts');
const { Client } = await import('../../cli/harness.ts');
const { createApp } = await import('./app.ts');
const { loadConfig } = await import('./config.ts');
const { streaks } = await import('./profile.ts');

const MASTER = 'feature-master-secret-feature-master-00';
const env = { MASTER_SECRET: MASTER, ALLOW_UNVERIFIED: '1', HEALTH_FILE: '/nonexistent', API_RATE_PER_MIN: '100000',
  INVITES: 'a:u_a:An,b:u_b:Bình,t:u_t:Thầy:staff' } as NodeJS.ProcessEnv;
const flag = (lab: string, uid: string) => flagFor(labSecret(MASTER, lab), uid);

let srv: Server, base: string, store: InstanceType<typeof MemoryStore>;
const login = async (code: string) => { store.d.rate = {}; const c = new Client(base); assert.equal((await c.post('/api/login', { code })).status, 200); return c; };
before(() => { store = new MemoryStore(); srv = createApp(loadConfig(env), store).listen(0); base = `http://127.0.0.1:${(srv.address() as any).port}`; });
after(() => srv.close());

describe('thông tin bài và điều kiện tiên quyết', () => {
  it('danh sách có độ khó, thời lượng; bài có điều kiện thì bị khoá kèm lý do', async () => {
    const c = await login('a');
    const list = (await c.get('/api/labs')).json();
    const A = list.find((l: any) => l.id === 'fx-a'), B = list.find((l: any) => l.id === 'fx-b');
    assert.equal(A.difficulty, 'easy'); assert.equal(A.minutes, 15); assert.equal(A.locked, false);
    assert.equal(B.locked, true); assert.deepEqual(B.requires, [{ id: 'fx-a', title: 'Bài A' }]);
  });
  it('id điều kiện không tồn tại không chặn người học', async () => {
    const cap = (await (await login('a')).get('/api/labs')).json().find((l: any) => l.id === 'fx-cap');
    assert.equal(cap.locked, true);   // vì chưa giải fx-a
    assert.deepEqual(cap.requires.map((r: any) => r.id), ['fx-a']);
  });
  it('bài khoá: chi tiết ẩn đề, không mở lab, không nộp flag được', async () => {
    const c = await login('a');
    const d = (await c.get('/api/labs/fx-b')).json();
    assert.equal(d.brief, ''); assert.equal(d.launchable, false);
    const l = await c.post('/api/labs/fx-b/launch', {}); assert.equal(l.status, 403); assert.equal(l.json().code, 'locked');
    assert.equal((await c.post('/api/labs/fx-b/submit', { flag: flag('fx-b', 'u_a') })).status, 403);
  });
  it('giải xong bài tiên quyết thì mở khoá; chi tiết có mục tiêu', async () => {
    const c = await login('a');
    assert.equal((await c.post('/api/labs/fx-a/submit', { flag: flag('fx-a', 'u_a') })).json().correct, true);
    assert.equal((await c.get('/api/labs')).json().find((l: any) => l.id === 'fx-b').locked, false);
    assert.deepEqual((await c.get('/api/labs/fx-a')).json().objectives, ['Mục tiêu một']);
    assert.equal((await c.post('/api/labs/fx-b/launch', {})).status, 200);
  });
});

describe('phản hồi độ khó', () => {
  it('chưa giải thì không đánh giá được; giải rồi thì được và sửa được', async () => {
    const c = await login('b');
    assert.equal((await c.post('/api/labs/fx-a/feedback', { difficulty: 3 })).status, 403);
    await c.post('/api/labs/fx-a/submit', { flag: flag('fx-a', 'u_b') });
    assert.equal((await c.post('/api/labs/fx-a/feedback', { difficulty: 6 })).status, 400);
    assert.equal((await c.post('/api/labs/fx-a/feedback', { difficulty: 4, comment: 'Hơi khó ở bước 2' })).status, 200);
    assert.equal((await c.get('/api/labs/fx-a/feedback')).json().difficulty, 4);
    await c.post('/api/labs/fx-a/feedback', { difficulty: 2 });
    assert.equal((await c.get('/api/labs/fx-a/feedback')).json().difficulty, 2);
  });
  it('staff thấy tổng hợp theo bài (trung bình, phân bố, bình luận có tên); học viên thì không', async () => {
    const c = await login('a');
    await c.post('/api/labs/fx-a/feedback', { difficulty: 4, comment: 'Vừa sức' });
    assert.equal((await c.get('/api/staff/feedback')).status, 403);
    const t = await login('t');
    const row = (await t.get('/api/staff/feedback')).json().find((r: any) => r.labId === 'fx-a');
    assert.equal(row.count, 2); assert.equal(row.avg, 3); assert.deepEqual(row.dist, [0, 1, 0, 1, 0]); assert.equal(row.declared, 'easy');
    assert.ok(row.comments.some((x: any) => x.user === 'An' && x.comment === 'Vừa sức'));
  });
});

describe('thông báo', () => {
  it('staff đăng, mọi người đọc, học viên không đăng được, staff xoá được', async () => {
    const c = await login('a'), t = await login('t');
    assert.equal((await c.post('/api/staff/announcements', { title: 'x', body: 'y' })).status, 403);
    assert.equal((await t.post('/api/staff/announcements', { title: '', body: 'y' })).status, 400);
    const r = await t.post('/api/staff/announcements', { title: 'Nghỉ buổi sau', body: 'Học bù **thứ bảy**.' });
    assert.equal(r.status, 201);
    const list = (await c.get('/api/announcements')).json();
    assert.equal(list[0].title, 'Nghỉ buổi sau'); assert.equal(list[0].createdBy, 'Thầy');
    await t.req(`/api/staff/announcements/${r.json().id}`, { method: 'DELETE' });
    assert.equal((await c.get('/api/announcements')).json().length, 0);
  });
});

describe('báo lỗi portal', () => {
  it('học viên gửi và xem báo cáo của mình; kiểm tra đầu vào và giới hạn 5 lần mỗi giờ', async () => {
    const c = await login('a');
    assert.equal((await c.post('/api/reports', { title: 'ab', body: 'ngắn' })).status, 400);
    assert.equal((await c.post('/api/reports', { title: 'Nút không bấm được', body: 'Ở trang lab, nút Nộp bị mờ.' })).status, 201);
    assert.equal((await c.get('/api/reports')).json().length, 1);
    for (let i = 0; i < 4; i++) await c.post('/api/reports', { title: `Báo cáo ${i}`, body: 'Nội dung đủ dài rồi.' });
    assert.equal((await c.post('/api/reports', { title: 'Báo cáo thừa', body: 'Nội dung đủ dài rồi.' })).status, 429);
    assert.equal((await (await login('b')).get('/api/reports')).json().length, 0, 'không thấy báo cáo của người khác');
  });
  it('staff phân loại, học viên thấy trạng thái và ghi chú của mình', async () => {
    const t = await login('t');
    const all = (await t.get('/api/staff/reports')).json();
    assert.ok(all.length >= 5); assert.equal(all[0].reporter, 'An');
    const id = all.find((r: any) => r.title === 'Nút không bấm được').id;
    assert.equal((await t.post(`/api/staff/reports/${id}`, { status: 'bat-ky', note: 'x' })).status, 400);
    assert.equal((await t.post(`/api/staff/reports/${id}`, { status: 'fixed', note: 'Cảm ơn bạn, đã vá.' })).status, 200);
    const mine = (await (await login('a')).get('/api/reports')).json().find((r: any) => r.id === id);
    assert.equal(mine.status, 'fixed'); assert.equal(mine.note, 'Cảm ơn bạn, đã vá.');
    assert.equal((await t.post('/api/staff/reports/khong-co', { status: 'fixed' })).status, 404);
    assert.equal((await (await login('a')).post(`/api/staff/reports/${id}`, { status: 'new' })).status, 403);
  });
});

describe('hồ sơ, huy hiệu, chuỗi ngày', () => {
  it('streaks(): chuỗi hiện tại tính cả khi hôm nay chưa học; chuỗi dài nhất; đứt quãng', () => {
    const d = new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-08', '2026-12-09']);
    assert.deepEqual(streaks(d, '2026-12-09'), { current: 2, longest: 3 });
    assert.deepEqual(streaks(d, '2026-12-10'), { current: 2, longest: 3 }, 'hôm nay chưa học vẫn giữ chuỗi của hôm qua');
    assert.deepEqual(streaks(d, '2026-12-12'), { current: 0, longest: 3 }, 'đứt chuỗi');
    assert.deepEqual(streaks(new Set(), '2026-12-09'), { current: 0, longest: 0 });
  });
  it('hồ sơ có thống kê, 84 ngày hoạt động, huy hiệu đúng điều kiện', async () => {
    const c = await login('a');
    const p = (await c.get('/api/profile')).json();
    assert.equal(p.activity.length, 84); assert.ok(p.activity.at(-1).n >= 1, 'hôm nay có hoạt động');
    assert.ok(p.streak.current >= 1);
    const earned = (id: string) => p.badges.find((b: any) => b.id === id).earned;
    assert.equal(earned('first'), true); assert.equal(earned('clean'), true);
    assert.equal(earned('grit'), false); assert.equal(earned('notes'), false); assert.equal(earned('chapter'), false);
    await c.post('/api/labs/fx-a/notes', { text: 'thử một\nthử hai\nthử ba' });
    assert.equal((await c.get('/api/profile')).json().badges.find((b: any) => b.id === 'notes').earned, true);
  });
  it('huy hiệu Kiên trì: giải sau ≥5 lần sai', async () => {
    const c = await login('b');
    for (let i = 0; i < 5; i++) await c.post('/api/labs/fx-b/submit', { flag: 'sai' + i });
    await c.post('/api/labs/fx-b/submit', { flag: flag('fx-b', 'u_b') });
    assert.equal((await c.get('/api/profile')).json().badges.find((b: any) => b.id === 'grit').earned, true);
  });
});

describe('chứng chỉ', () => {
  it('chưa giải hết chương thì 404; giải hết thì có chứng chỉ và mã xác thực công khai', async () => {
    const c = await login('a');
    assert.equal((await c.get('/api/certificates/1')).status, 404, 'còn fx-b chưa giải');
    await c.post('/api/labs/fx-b/submit', { flag: flag('fx-b', 'u_a') });
    const cert = (await c.get('/api/certificates/1')).json();
    assert.equal(cert.name, 'An'); assert.equal(cert.chapter, 1); assert.deepEqual(cert.labs, ['Bài A', 'Bài B']);
    assert.deepEqual((await c.get('/api/profile')).json().certificates.map((x: any) => x.chapter), [1]);
    const anon = new Client(base);   // người ngoài, không đăng nhập
    const v = (await anon.get(`/api/verify/${cert.token}`)).json();
    assert.deepEqual({ valid: v.valid, name: v.name, chapter: v.chapter }, { valid: true, name: 'An', chapter: 1 });
    assert.equal((await c.get('/api/certificates/1')).json().token, cert.token, 'mã ổn định, không đổi giữa các lần');
  });
  it('mã bị sửa hoặc giả thì không hợp lệ', async () => {
    const cert = (await (await login('a')).get('/api/certificates/1')).json();
    const anon = new Client(base);
    const [body, sig] = cert.token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), u: 'u_b' })).toString('base64url');
    for (const t of [`${forged}.${sig}`, `${body}.${'0'.repeat(24)}`, 'rac', `${body}.`])
      assert.equal((await anon.get(`/api/verify/${t}`)).json().valid, false);
  });
});
