import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActivityEventSchema,
  ProgressSchema,
  SubmissionSchema,
  UserSchema,
  parseDoc,
  parseDocList,
  serializeDoc,
} from './store-codec.ts';

test('DAT-014: parseDoc và serializeDoc hoạt động đúng với document hợp lệ', () => {
  const user = parseDoc(
    UserSchema,
    { id: 'u1', name: 'Tugle', role: 'student', createdAt: 100 },
    'users/u1',
  );
  assert.deepEqual(user, { id: 'u1', name: 'Tugle', role: 'student', createdAt: 100 });

  const serialized = serializeDoc(UserSchema, {
    id: 'u1',
    name: 'Tugle',
    role: 'student',
    createdAt: undefined,
  });
  assert.equal('createdAt' in serialized, false);
});

test('DAT-014: document sai hình dạng bị bắt, ghi log và không ném lỗi làm sập trang', () => {
  const logs: unknown[][] = [];
  const origErr = console.error;
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  try {
    const badUser = parseDoc(UserSchema, { id: '', name: 123, role: 'admin' }, 'users/bad');
    assert.equal(badUser, null);

    const badProgress = parseDoc(ProgressSchema, { firstOpenAt: 'invalid' }, 'progress/bad');
    assert.equal(badProgress, null);

    const mixedSubs = parseDocList(
      SubmissionSchema,
      [
        { uid: 'u1', labId: 'ch01', value: 'FLAG{1}', correct: true, ts: 1 },
        { uid: 'u2', labId: 'ch01', value: 999, correct: 'yes', ts: 'bad' },
      ],
      'submissions',
    );
    assert.equal(mixedSubs.length, 1);
    const [firstSub] = mixedSubs;
    assert.ok(firstSub);
    assert.equal(firstSub.uid, 'u1');

    const badEvent = parseDoc(
      ActivityEventSchema,
      { uid: 'u1', type: 'unknown', ts: 1 },
      'events/bad',
    );
    assert.equal(badEvent, null);

    assert.equal(logs.length, 4);
    const [firstLog] = logs;
    assert.ok(firstLog);
    assert.match(String(firstLog[0]), /document sai hình dạng/);
  } finally {
    console.error = origErr;
  }
});
