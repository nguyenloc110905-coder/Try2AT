import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeLineDiff,
  decodeBase64,
  decodeBase64Url,
  decodeHex,
  decodeHtmlEntities,
  decodeUrl,
  encodeBase64,
  encodeBase64Url,
  encodeHex,
  encodeHtmlEntities,
  encodeUrl,
  inspectJwt,
} from './decoder.ts';

function makeJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  sig = 'fake_signature_segment',
): string {
  return `${encodeBase64Url(JSON.stringify(header))}.${encodeBase64Url(JSON.stringify(payload))}.${sig}`;
}

describe('Workspace Client Decoder, JWT Inspector & Response Diff', () => {
  it('round-trips Base64 and Base64URL including UTF-8 characters', () => {
    const samples = [
      'admin:super-secret',
      '{"role":"admin","user":"alice"}',
      'Xin chào Try2AT 🔒',
      '',
    ];
    for (const s of samples) {
      assert.equal(decodeBase64(encodeBase64(s)), s);
      const b64u = encodeBase64Url(s);
      assert.ok(!b64u.includes('+') && !b64u.includes('/') && !b64u.includes('='));
      assert.equal(decodeBase64Url(b64u), s);
    }
    assert.throws(() => decodeBase64('%%%not-base64%%%'));
    assert.throws(() => decodeBase64Url('a'));
  });

  it('round-trips URL, Hex, and HTML entity encodings', () => {
    const urlSample = '/api/search?q=1 UNION SELECT 1,2-- &a=b+c';
    assert.equal(decodeUrl(encodeUrl(urlSample)), urlSample);
    assert.throws(() => decodeUrl('%E0%A4%A'));

    const hexSample = 'Try2AT-Hex-✓';
    const hex = encodeHex(hexSample);
    assert.ok(/^[0-9a-f]+$/.test(hex));
    assert.equal(decodeHex(hex), hexSample);
    assert.throws(() => decodeHex('abc')); // odd length
    assert.throws(() => decodeHex('zzzz')); // non-hex

    const htmlSample = `<script>alert("xss" & '1')</script>`;
    const escaped = encodeHtmlEntities(htmlSample);
    assert.equal(escaped, '&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;1&#39;)&lt;/script&gt;');
    assert.equal(decodeHtmlEntities(escaped), htmlSample);
    assert.equal(decodeHtmlEntities('&#x41;&#66;&apos;'), "AB'");
  });

  it('inspects valid, expired, alg=none, Bearer-prefixed, and malformed JWTs', () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);

    // Valid active HS256 JWT
    const validJwt = makeJwt(
      { alg: 'HS256', typ: 'JWT' },
      { sub: 'alice', role: 'buyer', iat: nowSec - 60, exp: nowSec + 3600 },
    );
    const validRes = inspectJwt(`Bearer ${validJwt}`, nowMs);
    assert.equal(validRes.valid, true);
    assert.equal(validRes.alg, 'HS256');
    assert.equal(validRes.isAlgNone, false);
    assert.equal(validRes.isExpired, false);
    assert.equal(validRes.payload?.sub, 'alice');
    assert.equal(validRes.expiresInSeconds, 3600);
    assert.equal(validRes.warnings.length, 0);

    // Expired JWT
    const expiredJwt = makeJwt({ alg: 'HS256', typ: 'JWT' }, { sub: 'alice', exp: nowSec - 120 });
    const expiredRes = inspectJwt(expiredJwt, nowMs);
    assert.equal(expiredRes.valid, true);
    assert.equal(expiredRes.isExpired, true);
    assert.ok(expiredRes.warnings.some((w) => w.toLowerCase().includes('expired')));

    // alg: none JWT
    const noneJwt = makeJwt({ alg: 'none', typ: 'JWT' }, { sub: 'admin', exp: nowSec + 600 }, '');
    const noneRes = inspectJwt(noneJwt, nowMs);
    assert.equal(noneRes.valid, true);
    assert.equal(noneRes.isAlgNone, true);
    assert.ok(noneRes.warnings.some((w) => w.toLowerCase().includes('"none"')));

    // Malformed JWTs
    assert.equal(inspectJwt('not.a.valid.jwt.token', nowMs).valid, false);
    assert.equal(inspectJwt('onlyonepart', nowMs).valid, false);
    assert.equal(inspectJwt('!!!.@@@.###', nowMs).valid, false);
  });

  it('computes accurate line-by-line diffs for HTTP response comparisons', () => {
    const same = computeLineDiff('a\nb\nc', 'a\nb\nc');
    assert.equal(same.sameCount, 3);
    assert.equal(same.addedCount, 0);
    assert.equal(same.removedCount, 0);

    const prev = '{\n  "user": "alice",\n  "role": "buyer"\n}';
    const next = '{\n  "user": "alice",\n  "role": "admin",\n  "status": "elevated"\n}';
    const diff = computeLineDiff(prev, next);
    assert.equal(diff.removedCount, 1);
    assert.equal(diff.addedCount, 2);
    assert.ok(diff.lines.some((l) => l.type === 'removed' && l.text.includes('"buyer"')));
    assert.ok(diff.lines.some((l) => l.type === 'added' && l.text.includes('"admin"')));
    assert.ok(diff.lines.some((l) => l.type === 'added' && l.text.includes('"elevated"')));

    const emptyDiff = computeLineDiff('', 'line1');
    assert.equal(emptyDiff.addedCount, 1);
    assert.equal(emptyDiff.removedCount, 0);
  });
});
