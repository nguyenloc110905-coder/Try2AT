import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyProgress } from './hints.ts';
import { MemoryStore, firestoreStore, type PortalStore } from './store.ts';

// Cùng một bộ kiểm cho mọi bản cài PortalStore. Firestore chỉ chạy khi có emulator.
const impls: [string, () => Promise<PortalStore>][] = [['memory', async () => new MemoryStore()]];
if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIRESTORE_LIVE === '1') impls.push(['firestore', firestoreStore]);

for (const [name, make] of impls) {
  describe(`PortalStore: ${name}`, async () => {
    const s = await make();
    const run = `r${Date.now()}`;  // tách dữ liệu giữa các lần chạy trên emulator
    const u = (x: string) => `${run}_${x}`;

    it('user: ghi rồi đọc, không có thì null', async () => {
      assert.equal(await s.getUser(u('nobody')), null);
      await s.putUser({ id: u('a'), name: 'An', role: 'student' });
      const got = (await s.getUser(u('a')))!;
      assert.equal(got.id, u('a')); assert.equal(got.name, 'An'); assert.equal(got.role, 'student'); assert.ok(got.createdAt! > 0, 'có createdAt');
      assert.ok((await s.listUsers()).some((x) => x.id === u('a')));
    });

    it('progress: mặc định rỗng, field undefined không làm hỏng ghi', async () => {
      assert.deepEqual(await s.getProgress(u('a'), 'lab'), emptyProgress());
      await s.putProgress(u('a'), 'lab', { ...emptyProgress(), firstOpenAt: 5, solvedAt: undefined, wrongSubmits: 2 });
      const p = await s.getProgress(u('a'), 'lab');
      assert.equal(p.wrongSubmits, 2); assert.equal(p.firstOpenAt, 5); assert.equal(p.solvedAt, undefined);
    });

    it('ghi chú: giữ nội dung', async () => {
      await s.addNote(u('a'), 'lab', 'một\nhai\nba');
      assert.deepEqual(await s.listNotes(u('a'), 'lab'), ['một\nhai\nba']);
      assert.deepEqual(await s.listNotes(u('khac'), 'lab'), []);
    });

    it('hàng chờ: mới nhất lên đầu', async () => {
      const t = Date.now();
      await s.addReview({ uid: u('a'), labId: 'lab', value: 'v1', ownerUid: u('b'), ts: t });
      await s.addReview({ uid: u('a'), labId: 'lab', value: 'v2', ownerUid: u('b'), ts: t + 1 });
      const rows = (await s.listReviews()).filter((r) => r.uid === u('a'));
      assert.deepEqual(rows.map((r) => r.value), ['v2', 'v1']);
    });

    it('user: createdAt giữ nguyên, lastLoginAt cập nhật', async () => {
      await s.putUser({ id: u('lg'), name: 'L', role: 'student', createdAt: 1000 });
      await s.putUser({ id: u('lg'), name: 'L', role: 'student', lastLoginAt: 5000 });
      const x = (await s.getUser(u('lg')))!;
      assert.equal(x.createdAt, 1000); assert.equal(x.lastLoginAt, 5000);
    });

    it('log nộp flag: lọc theo người / bài, mới nhất trước', async () => {
      const t = Date.now();
      await s.addSubmission({ uid: u('s1'), labId: u('labA'), value: 'v1', correct: false, ts: t });
      await s.addSubmission({ uid: u('s1'), labId: u('labB'), value: 'v2', correct: true, ts: t + 1 });
      await s.addSubmission({ uid: u('s2'), labId: u('labA'), value: 'v3', correct: false, ts: t + 2 });
      assert.deepEqual((await s.listSubmissions({ uid: u('s1') })).map((x) => x.value), ['v2', 'v1']);
      assert.deepEqual((await s.listSubmissions({ labId: u('labA') })).map((x) => x.value), ['v3', 'v1']);
      assert.deepEqual((await s.listSubmissions({ uid: u('s1'), labId: u('labA') })).map((x) => x.value), ['v1']);
    });

    it('nhật ký hoạt động: mới nhất trước, giới hạn số lượng', async () => {
      const t = Date.now() + 10_000;
      await s.addEvent({ uid: u('e'), type: 'login', provider: 'code', ts: t });
      await s.addEvent({ uid: u('e'), type: 'launch', labId: 'x', ts: t + 1 });
      const ev = (await s.listEvents(2));
      assert.equal(ev.length, 2); assert.equal(ev[0].type, 'launch');
    });

    it('lời mời: tạo, trùng băm thì false, thu hồi/khôi phục, liệt kê', async () => {
      const rec = { hash: u('h1'), userId: u('uu'), name: 'N', role: 'student' as const, createdBy: 'staff', createdAt: Date.now(), revoked: false };
      assert.equal(await s.createInvite(rec), true);
      assert.equal(await s.createInvite({ ...rec, name: 'khac' }), false);
      assert.equal((await s.getInvite(u('h1')))!.name, 'N');
      await s.setInviteRevoked(u('h1'), true);
      assert.equal((await s.getInvite(u('h1')))!.revoked, true);
      await s.setInviteRevoked(u('h1'), false);
      assert.equal((await s.getInvite(u('h1')))!.revoked, false);
      assert.ok((await s.listInvites()).some((x) => x.hash === u('h1')));
      assert.equal(await s.getInvite(u('khong-co')), null);
    });

    it('tạo lời mời song song cùng băm: chỉ một thành công', async () => {
      const rs = await Promise.all(Array.from({ length: 8 }, () => s.createInvite({ hash: u('race'), userId: 'x', name: 'x', role: 'student', createdBy: 'x', createdAt: 1, revoked: false })));
      assert.equal(rs.filter(Boolean).length, 1);
    });

    it('khoá tài khoản; liệt kê toàn bộ tiến độ có uid và labId', async () => {
      await s.putUser({ id: u('dis'), name: 'D', role: 'student' });
      await s.setUserDisabled(u('dis'), true);
      assert.equal((await s.getUser(u('dis')))!.disabled, true);
      await s.setUserDisabled(u('dis'), false);
      assert.equal((await s.getUser(u('dis')))!.disabled, false);
      await s.putProgress(u('dis'), 'ch01-x', { ...emptyProgress(), wrongSubmits: 3 });
      const row = (await s.listAllProgress()).find((r) => r.uid === u('dis') && r.labId === 'ch01-x');
      assert.equal(row?.progress.wrongSubmits, 3);
    });

    it('phản hồi độ khó: ghi đè theo (người, bài), liệt kê', async () => {
      await s.putFeedback({ uid: u('f1'), labId: 'lab', difficulty: 3, ts: 1 });
      await s.putFeedback({ uid: u('f1'), labId: 'lab', difficulty: 5, comment: 'khó', ts: 2 });
      const f = (await s.getFeedback(u('f1'), 'lab'))!;
      assert.equal(f.difficulty, 5); assert.equal(f.comment, 'khó');
      assert.equal(await s.getFeedback(u('f1'), 'lab-khac'), null);
      assert.equal((await s.listFeedback()).filter((x) => x.uid === u('f1')).length, 1);
    });

    it('thông báo: thêm, mới nhất trước, xoá', async () => {
      const t = Date.now() + 50_000;
      const a = await s.addAnnouncement({ title: u('A1'), body: 'b', createdBy: 'x', createdAt: t });
      const b = await s.addAnnouncement({ title: u('A2'), body: 'b', createdBy: 'x', createdAt: t + 1 });
      const mine = (await s.listAnnouncements(50)).filter((x) => x.title.startsWith(run));
      assert.deepEqual(mine.map((x) => x.title), [u('A2'), u('A1')]);
      await s.deleteAnnouncement(a); await s.deleteAnnouncement(b);
      assert.equal((await s.listAnnouncements(50)).filter((x) => x.title.startsWith(run)).length, 0);
    });

    it('báo lỗi: tạo, lọc theo người, cập nhật trạng thái, id lạ thì false', async () => {
      const t = Date.now();
      const id = await s.addReport({ uid: u('rp'), title: 'T', body: 'B', status: 'new', createdAt: t, updatedAt: t });
      await s.addReport({ uid: u('rp2'), title: 'T2', body: 'B', status: 'new', createdAt: t + 1, updatedAt: t + 1 });
      assert.deepEqual((await s.listReports({ uid: u('rp') })).map((r) => r.title), ['T']);
      assert.equal(await s.updateReport(id, { status: 'fixed', note: 'ok' }), true);
      const r = (await s.listReports({ uid: u('rp') }))[0];
      assert.equal(r.status, 'fixed'); assert.equal(r.note, 'ok'); assert.ok(r.updatedAt >= t);
      assert.equal(await s.updateReport(u('khong-co'), { status: 'fixed' }), false);
    });

    it('sự kiện theo người: chỉ của người đó, mới nhất trước', async () => {
      const t = Date.now() + 90_000;
      await s.addEvent({ uid: u('ev'), type: 'login', ts: t }); await s.addEvent({ uid: u('ev'), type: 'launch', labId: 'x', ts: t + 1 }); await s.addEvent({ uid: u('ev2'), type: 'login', ts: t + 2 });
      assert.deepEqual((await s.listEventsByUid(u('ev'))).map((e) => e.type), ['launch', 'login']);
    });

    it('ping không ném lỗi', async () => { await s.ping(); });

    it('danh tính: gắn rồi đọc lại; chưa gắn thì null', async () => {
      assert.equal(await s.getIdentity(u('g_none')), null);
      await s.linkIdentity(u('g_1'), 'user1');
      assert.equal(await s.getIdentity(u('g_1')), 'user1');
    });

    it('mã mời: một mã một danh tính, 10 danh tính tranh nhau song song chỉ một thắng', async () => {
      const code = u('code');
      const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => s.claimInvite(code, `id${i}`)));
      assert.equal(rs.filter(Boolean).length, 1);
      const winner = rs.findIndex(Boolean);
      assert.equal(await s.claimInvite(code, `id${winner}`), true, 'người thắng dùng lại vẫn được');
    });

    it('rateHit: nguyên tử, 25 lần song song với hạn mức 10 đúng 10 lần qua', async () => {
      const rs = await Promise.all(Array.from({ length: 25 }, () => s.rateHit(u('k'), 10, 60_000)));
      assert.equal(rs.filter(Boolean).length, 10);
    });

    it('rateHit: khoá riêng không ảnh hưởng nhau, hết cửa sổ thì reset', async () => {
      assert.equal(await s.rateHit(u('k2'), 1, 2000), true);
      assert.equal(await s.rateHit(u('k2'), 1, 2000), false);
      assert.equal(await s.rateHit(u('k3'), 1, 2000), true);
      await new Promise((r) => setTimeout(r, 2100));
      assert.equal(await s.rateHit(u('k2'), 1, 2000), true);
    });
  });
}
