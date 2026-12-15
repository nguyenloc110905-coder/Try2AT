import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

// DAT-016 · Test rules trên emulator. Chạy bằng: npm run test:rules
// Hiện KHÔNG có collection nào mở cho client; mọi truy cập đều phải bị từ chối.
const COLLECTIONS = ['users', 'labs', 'progress', 'submissions', 'hint_notes', 'invites'];

let env: RulesTestEnvironment;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-try2at-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  // Dữ liệu seed bằng quyền Admin (bỏ qua rules) để chứng minh client vẫn không đọc được.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const c of COLLECTIONS) await setDoc(doc(db, c, 'seed'), { uid: 'alice', v: 1 });
  });
});
after(async () => { await env?.cleanup(); });

const actors = {
  'khách chưa đăng nhập': () => env.unauthenticatedContext(),
  'người học (alice)': () => env.authenticatedContext('alice', { role: 'student' }),
  'người học khác (bob)': () => env.authenticatedContext('bob', { role: 'student' }),
  'giảng viên (claim instructor)': () => env.authenticatedContext('teacher', { role: 'instructor' }),
} as const;

for (const [who, ctx] of Object.entries(actors)) {
  describe(`rules: ${who}`, () => {
    for (const c of COLLECTIONS) {
      it(`${c}: không đọc, không liệt kê, không ghi, không xoá`, async () => {
        const db = ctx().firestore();
        await assertFails(getDoc(doc(db, c, 'seed')));
        await assertFails(getDocs(collection(db, c)));
        await assertFails(setDoc(doc(db, c, 'x'), { uid: 'alice' }));
        await assertFails(setDoc(doc(db, c, 'seed'), { v: 2 }));
        await assertFails(deleteDoc(doc(db, c, 'seed')));
      });
    }

    it('collection chưa khai báo cũng bị từ chối', async () => {
      const db = ctx().firestore();
      await assertFails(getDoc(doc(db, 'khong_ton_tai', 'a')));
      await assertFails(setDoc(doc(db, 'khong_ton_tai', 'a'), { v: 1 }));
    });
  });
}

describe('rules: các ca trong TASKS P0-06', () => {
  it('client ghi progress của mình, của người khác, ghi labs, ghi role: đều bị từ chối', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(alice, 'progress', 'alice_ch01'), { status: 'solved' }));
    await assertFails(setDoc(doc(alice, 'progress', 'bob_ch01'), { status: 'solved' }));
    await assertFails(setDoc(doc(alice, 'labs', 'ch01'), { published: true }));
    await assertFails(setDoc(doc(alice, 'users', 'alice'), { role: 'instructor' }));
  });

  it('client đọc progress và submissions của người khác: bị từ chối', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(alice, 'progress', 'bob_ch01')));
    await assertFails(getDoc(doc(alice, 'submissions', 'seed')));
  });
});

it('meta: có đủ 6 collection theo DAT-001', () => {
  assert.equal(COLLECTIONS.length, 6);
});
