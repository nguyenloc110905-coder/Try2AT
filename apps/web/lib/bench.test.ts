import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  crackJwt,
  escapeUnicode,
  gunzipFromBase64,
  gzipToBase64,
  rollDice,
  csrfPoc,
  flipMethod,
  newRsaKey,
  signJwt,
  unescapeUnicode,
} from './bench.ts';

describe('bench tools', () => {
  it('round-trips compression and unicode escapes', async () => {
    assert.equal(await gunzipFromBase64(await gzipToBase64('hello hello')), 'hello hello');
    assert.equal(unescapeUnicode(escapeUnicode('a<é')), 'a<é');
  });

  it('signs tokens and finds a weak secret', async () => {
    const token = await signJwt('{"alg":"HS256"}', '{"role":"user"}', 'letmein');
    assert.equal(await crackJwt(token, ['nope', 'letmein']), 'letmein');
    assert.equal(await crackJwt(token, ['nope']), null);
    assert.ok((await signJwt('{"alg":"none"}', '{"a":1}', '')).endsWith('.'));
    await assert.rejects(signJwt('{"alg":"RS256"}', '{}', 'k'));
  });

  it('spots predictable tokens', () => {
    const seq = Array.from({ length: 20 }, (_, i) => String(5000 + i));
    assert.equal(rollDice(seq).verdict, 'predictable');
    assert.equal(rollDice([...seq, '5000']).verdict, 'duplicates');
    assert.equal(rollDice(['a', 'b']).verdict, 'too-few');
    const fixed = Array.from(
      { length: 20 },
      (_, i) => 'sess-user-0000-' + String.fromCharCode(65 + i),
    );
    assert.equal(rollDice(fixed).verdict, 'weak');
    assert.equal(rollDice(fixed).sharedPrefix, 'sess-user-0000-');
    const random = Array.from({ length: 40 }, () =>
      crypto.randomUUID().replace(/-/g, '').slice(-12),
    );
    assert.equal(rollDice(random).verdict, 'no-pattern-found');
  });
});

it('flipMethod moves the query into a form body and back', () => {
  const post = flipMethod('GET /a?x=1&y=2 HTTP/1.1\nAccept: */*\n\n');
  assert.match(
    post,
    /^POST \/a HTTP\/1\.1\nAccept: \*\/\*\nContent-Type: application\/x-www-form-urlencoded\n\nx=1&y=2$/,
  );
  assert.equal(flipMethod(post), 'GET /a?x=1&y=2 HTTP/1.1\nAccept: */*\n\n');
});

it('csrfPoc builds an auto-submitting form and escapes values', () => {
  const page = csrfPoc(
    'POST /email HTTP/1.1\nContent-Type: application/x-www-form-urlencoded\n\nemail=%22%3Ex',
    'http://lab.test/lab/x/',
  );
  assert.match(page, /action="http:\/\/lab\.test\/lab\/x\/email"/);
  assert.match(page, /value="&quot;>x"/);
  assert.throws(() =>
    csrfPoc('POST /a HTTP/1.1\nContent-Type: application/json\n\n{}', 'http://l.test'),
  );
});

it('RS256 tokens verify shape and carry a public key', async () => {
  const key = await newRsaKey();
  const token = await signJwt('{"alg":"RS256"}', '{"sub":"a"}', key.privateKey);
  assert.equal(token.split('.')[2].length, 342);
  assert.match(key.pem, /BEGIN PUBLIC KEY/);
});
