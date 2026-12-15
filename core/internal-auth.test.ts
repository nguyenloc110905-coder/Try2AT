import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labSecret } from './crypto.ts';
import { authorizeInternal, labInternalKey, orchestratorInternalKey } from './internal-auth.ts';

const MASTER = 'm'.repeat(40);
const keyOf = (labId: string) => labInternalKey(labSecret(MASTER, labId));

test('khoá lab đúng, đúng labId: được gọi EP-24 và EP-25', () => {
  for (const scope of ['activity', 'steps']) {
    const r = authorizeInternal({ master: MASTER, scope, key: keyOf('ch01-a'), labId: 'ch01-a' });
    assert.deepEqual(r, { ok: true, caller: 'lab' });
  }
});

test('khoá của lab A gọi EP-24 với labId của lab B: bị từ chối', () => {
  const r = authorizeInternal({ master: MASTER, scope: 'activity', key: keyOf('ch01-a'), labId: 'ch01-b' });
  assert.deepEqual(r, { ok: false, code: 'INTERNAL_AUTH_FAILED' });
});

test('không có khoá hoặc sai khoá: INTERNAL_AUTH_FAILED', () => {
  for (const key of [undefined, '', 'sai-khoa']) {
    const r = authorizeInternal({ master: MASTER, scope: 'steps', key, labId: 'ch01-a' });
    assert.deepEqual(r, { ok: false, code: 'INTERNAL_AUTH_FAILED' });
  }
});

test('lab gọi endpoint ngoài ba endpoint nội bộ: bị từ chối', () => {
  for (const scope of ['submit', 'admin/users', 'labs', '']) {
    const r = authorizeInternal({ master: MASTER, scope, key: keyOf('ch01-a'), labId: 'ch01-a' });
    assert.deepEqual(r, { ok: false, code: 'FORBIDDEN' });
  }
});

test('khoá lab không gọi được EP-26, khoá orchestrator không gọi được EP-24/25', () => {
  assert.equal(authorizeInternal({ master: MASTER, scope: 'instance-state', key: keyOf('ch01-a'), labId: 'ch01-a' }).ok, false);
  const orch = orchestratorInternalKey(MASTER);
  assert.equal(authorizeInternal({ master: MASTER, scope: 'instance-state', key: orch }).ok, true);
  for (const scope of ['activity', 'steps']) {
    assert.equal(authorizeInternal({ master: MASTER, scope, key: orch, labId: 'ch01-a' }).ok, false);
  }
});

test('khoá nội bộ khác labSecret và khác giữa các lab', () => {
  assert.notEqual(keyOf('ch01-a'), labSecret(MASTER, 'ch01-a'));
  assert.notEqual(keyOf('ch01-a'), keyOf('ch01-b'));
});
