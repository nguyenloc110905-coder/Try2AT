import assert from 'node:assert/strict';
import test from 'node:test';
import { makeLabSpec, makeProgress, makeUser, seedFixtureStore } from './test-fixtures.ts';

test('QAT-003: tạo user, lab, progress giả bằng một dòng', async () => {
  const u = makeUser({ role: 'staff' });
  assert.equal(u.role, 'staff');
  assert.ok(u.id.startsWith('u_test_'));

  const lab = makeLabSpec({ chapter: 2 });
  assert.equal(lab.chapter, 2);

  const p = makeProgress({ wrongSubmits: 3 });
  assert.equal(p.wrongSubmits, 3);

  const seeded = await seedFixtureStore({
    labId: 'ch01-orders-idor',
    progress: { activeMinutes: 15 },
  });
  const savedUser = await seeded.store.getUser(seeded.user.id);
  const savedProgress = await seeded.store.getProgress(seeded.user.id, 'ch01-orders-idor');
  assert.equal(savedUser?.id, seeded.user.id);
  assert.equal(savedProgress.activeMinutes, 15);
});
