import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { firebaseUidsFromIdentityKeys, firebaseVerifier } from './identity.ts';

it('extracts distinct Firebase IDs only from recognized stored provider keys', () => {
  assert.deepEqual(
    firebaseUidsFromIdentityKeys([
      'google.com_firebase_uid',
      'github.com_firebase_uid',
      'password_second',
      'unknown_someone',
      'google.com_',
      'google:legacy',
    ]),
    ['firebase_uid', 'second'],
  );
});

// Chạy với Auth emulator (npm run test:firestore). Kiểm verifier thật, không phải bản giả.
const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const base = `http://${host}/identitytoolkit.googleapis.com/v1`;
const post = async (path: string, body: unknown) =>
  (
    await fetch(`${base}/${path}?key=fake`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  ).json() as Promise<any>;
const social = (providerId: string, sub: string) =>
  post('accounts:signInWithIdp', {
    requestUri: 'http://localhost',
    returnIdToken: true,
    returnSecureToken: true,
    postBody: `providerId=${providerId}&id_token=${encodeURIComponent(JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true }))}`,
  });

describe('firebaseVerifier (Auth emulator)', { skip: !host }, async () => {
  const v = await firebaseVerifier();
  it('nhận token Google', async () => {
    const r = await social('google.com', 'gsub1');
    const id = await v.verify(r.idToken);
    assert.equal(id?.provider, 'google.com');
    assert.ok(id?.key.startsWith('google.com_'));
  });
  it('nhận token Facebook', async () => {
    const r = await social('facebook.com', 'fsub1');
    assert.equal((await v.verify(r.idToken))?.provider, 'facebook.com');
  });
  it('cùng một tài khoản cho cùng key; tài khoản khác thì key khác', async () => {
    const a1 = await v.verify((await social('google.com', 'same')).idToken);
    const a2 = await v.verify((await social('google.com', 'same')).idToken);
    const b = await v.verify((await social('google.com', 'other')).idToken);
    assert.equal(a1?.key, a2?.key);
    assert.notEqual(a1?.key, b?.key);
  });
  it('nhận email-mật khẩu, từ chối token ẩn danh và rác', async () => {
    const anon = await post('accounts:signUp', { returnSecureToken: true });
    assert.equal(await v.verify(anon.idToken), null);
    const pw = await post('accounts:signUp', {
      email: 'p@example.com',
      password: 'secret123',
      returnSecureToken: true,
    });
    assert.equal((await v.verify(pw.idToken))?.provider, 'password');
    assert.equal(await v.verify('khong.phai.token'), null);
  });
});
