import assert from 'node:assert/strict';
import test from 'node:test';
import { MemoryStore } from '../core/store.ts';
import { setUserRole } from './role.ts';

test('AUT-031: setUserRole đặt và gỡ vai trò staff cho tài khoản, báo lỗi nếu uid không tồn tại', async () => {
  const store = new MemoryStore();
  await store.putUser({ id: 'u1', name: 'An', role: 'student' });

  const promoted = await setUserRole(store, 'u1', 'staff');
  assert.equal(promoted.role, 'staff');
  assert.equal((await store.getUser('u1'))?.role, 'staff');

  const demoted = await setUserRole(store, 'u1', 'student');
  assert.equal(demoted.role, 'student');
  assert.equal((await store.getUser('u1'))?.role, 'student');

  await assert.rejects(() => setUserRole(store, 'missing', 'staff'), /Không tìm thấy tài khoản/);
});
