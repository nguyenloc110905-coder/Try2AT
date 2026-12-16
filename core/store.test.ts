import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyProgress } from './hints.ts';
import { MemoryStore, firestoreStore, type PortalStore } from './store.ts';

// Cùng một bộ kiểm cho mọi bản cài PortalStore. Firestore chỉ chạy khi có emulator.
const impls: [string, () => Promise<PortalStore>][] = [['memory', async () => new MemoryStore()]];
if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIRESTORE_LIVE === '1')
  impls.push(['firestore', firestoreStore]);

for (const [name, make] of impls) {
  describe(`PortalStore: ${name}`, async () => {
    const s = await make();
    const run = `r${Date.now()}`; // tách dữ liệu giữa các lần chạy trên emulator
    const u = (x: string) => `${run}_${x}`;

    it('user: ghi rồi đọc, không có thì null', async () => {
      assert.equal(await s.getUser(u('nobody')), null);
      await s.putUser({ id: u('a'), name: 'An', role: 'student' });
      const got = (await s.getUser(u('a')))!;
      assert.equal(got.id, u('a'));
      assert.equal(got.name, 'An');
      assert.equal(got.role, 'student');
      assert.ok(got.createdAt! > 0, 'có createdAt');
      assert.ok((await s.listUsers()).some((x) => x.id === u('a')));
    });

    it('progress: mặc định rỗng, field undefined không làm hỏng ghi', async () => {
      assert.deepEqual(await s.getProgress(u('a'), 'lab'), emptyProgress());
      await s.putProgress(u('a'), 'lab', {
        ...emptyProgress(),
        firstOpenAt: 5,
        solvedAt: undefined,
        wrongSubmits: 2,
      });
      const p = await s.getProgress(u('a'), 'lab');
      assert.equal(p.wrongSubmits, 2);
      assert.equal(p.firstOpenAt, 5);
      assert.equal(p.solvedAt, undefined);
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
      assert.deepEqual(
        rows.map((r) => r.value),
        ['v2', 'v1'],
      );
    });

    it('user: createdAt giữ nguyên, lastLoginAt cập nhật', async () => {
      await s.putUser({ id: u('lg'), name: 'L', role: 'student', createdAt: 1000 });
      await s.putUser({ id: u('lg'), name: 'L', role: 'student', lastLoginAt: 5000 });
      const x = (await s.getUser(u('lg')))!;
      assert.equal(x.createdAt, 1000);
      assert.equal(x.lastLoginAt, 5000);
    });

    it('log nộp flag: lọc theo người / bài, mới nhất trước', async () => {
      const t = Date.now();
      await s.addSubmission({ uid: u('s1'), labId: u('labA'), value: 'v1', correct: false, ts: t });
      await s.addSubmission({
        uid: u('s1'),
        labId: u('labB'),
        value: 'v2',
        correct: true,
        ts: t + 1,
      });
      await s.addSubmission({
        uid: u('s2'),
        labId: u('labA'),
        value: 'v3',
        correct: false,
        ts: t + 2,
      });
      assert.deepEqual(
        (await s.listSubmissions({ uid: u('s1') })).map((x) => x.value),
        ['v2', 'v1'],
      );
      assert.deepEqual(
        (await s.listSubmissions({ labId: u('labA') })).map((x) => x.value),
        ['v3', 'v1'],
      );
      assert.deepEqual(
        (await s.listSubmissions({ uid: u('s1'), labId: u('labA') })).map((x) => x.value),
        ['v1'],
      );
    });

    it('nhật ký hoạt động: mới nhất trước, giới hạn số lượng', async () => {
      const t = Date.now() + 10_000;
      await s.addEvent({ uid: u('e'), type: 'login', provider: 'code', ts: t });
      await s.addEvent({ uid: u('e'), type: 'launch', labId: 'x', ts: t + 1 });
      const ev = await s.listEvents(2);
      assert.equal(ev.length, 2);
      const [firstEvent] = ev;
      assert.ok(firstEvent);
      assert.equal(firstEvent.type, 'launch');
    });

    it('danh tính: gắn rồi đọc lại; chưa gắn thì null', async () => {
      assert.equal(await s.getIdentity(u('g_none')), null);
      await s.linkIdentity(u('g_1'), 'user1');
      assert.equal(await s.getIdentity(u('g_1')), 'user1');
    });

    it('mã mời: một mã một danh tính, 10 danh tính tranh nhau song song chỉ một thắng', async () => {
      const code = u('code');
      const rs = await Promise.all(
        Array.from({ length: 10 }, (_, i) => s.claimInvite(code, `id${i}`)),
      );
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
