import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, where } from 'firebase/firestore';

// DAT-016 · Test rules trên emulator. Chạy bằng: npm run test:rules
// Chỉ hint_notes mở đọc cho chủ sở hữu (DAT-024); mọi collection khác đóng hoàn toàn.
const COLLECTIONS = ['users', 'labs', 'progress', 'submissions', 'hint_notes', 'invites'];
const CLOSED = COLLECTIONS.filter((c) => c !== 'hint_notes');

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
  'quản trị viên (claim admin)': () => env.authenticatedContext('teacher', { role: 'admin' }),
} as const;

for (const [who, ctx] of Object.entries(actors)) {
  describe(`rules: ${who}`, () => {
    for (const c of CLOSED) {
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
    await assertFails(setDoc(doc(alice, 'users', 'alice'), { role: 'admin' }));
  });

  it('client đọc progress và submissions của người khác: bị từ chối', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(alice, 'progress', 'bob_ch01')));
    await assertFails(getDoc(doc(alice, 'submissions', 'seed')));
  });
});

describe('rules: hint_notes (DAT-024)', () => {
  it('người học đọc được ghi chú của mình, không đọc được của người khác', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    const bob = env.authenticatedContext('bob').firestore();
    await assertSucceeds(getDoc(doc(alice, 'hint_notes', 'seed')));
    await assertFails(getDoc(doc(bob, 'hint_notes', 'seed')));
  });

  it('khách chưa đăng nhập và quản trị viên qua client đều không đọc được', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'hint_notes', 'seed')));
    await assertFails(getDoc(doc(env.authenticatedContext('teacher', { role: 'admin' }).firestore(), 'hint_notes', 'seed')));
  });

  it('liệt kê: chỉ khi lọc đúng theo uid của mình', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertSucceeds(getDocs(query(collection(alice, 'hint_notes'), where('uid', '==', 'alice'))));
    await assertFails(getDocs(collection(alice, 'hint_notes')));
    await assertFails(getDocs(query(collection(alice, 'hint_notes'), where('uid', '==', 'bob'))));
  });

  it('client ghi, sửa, xoá ghi chú: luôn bị từ chối, kể cả của chính mình', async () => {
    const alice = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(alice, 'hint_notes', 'alice_ch01'), { uid: 'alice', text: 'x' }));
    await assertFails(setDoc(doc(alice, 'hint_notes', 'seed'), { uid: 'alice', text: 'sửa' }));
    await assertFails(deleteDoc(doc(alice, 'hint_notes', 'seed')));
  });
});

it('meta: có đủ 6 collection theo DAT-001', () => {
  assert.equal(COLLECTIONS.length, 6);
});
