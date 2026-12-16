import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RULES_VERSION,
  consentStorageKey,
  hasAcceptedRules,
  recordRulesAcceptance,
  type SimpleStorage,
} from './lib/rules-consent';

function createMemoryStorage(): SimpleStorage {
  const map = new Map<string, string>();
  return {
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
  };
}

test('hasAcceptedRules: chưa đồng ý thì trả về false', () => {
  const storage = createMemoryStorage();
  assert.equal(hasAcceptedRules('u1', null, storage), false);
  assert.equal(hasAcceptedRules(undefined, null, storage), false);
});

test('recordRulesAcceptance: chỉ mở khóa cho đúng userId và phiên bản hiện hành', () => {
  const storage = createMemoryStorage();
  const ts = recordRulesAcceptance('u1', storage, RULES_VERSION, new Date('2026-12-16T08:00:00Z'));
  assert.equal(ts, '2026-12-16T08:00:00.000Z');
  assert.equal(storage.getItem(consentStorageKey('u1')), ts);

  assert.equal(hasAcceptedRules('u1', null, storage), true);
  assert.equal(hasAcceptedRules('u2', null, storage), false);
  assert.equal(hasAcceptedRules('u1', null, storage, '2027-01-01'), false);
});

test('hasAcceptedRules: chấp nhận dấu vết đã đồng ý từ máy chủ', () => {
  const storage = createMemoryStorage();
  assert.equal(hasAcceptedRules('u1', '2026-12-16T09:00:00Z', storage), true);
});
