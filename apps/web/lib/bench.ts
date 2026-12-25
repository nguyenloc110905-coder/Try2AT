// Small bench tools: hashing, compression, JWT signing and token randomness (Dice).

const bytes = (s: string) => new TextEncoder().encode(s);
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const toB64Url = (b: Uint8Array) =>
  toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function hash(alg: 'SHA-1' | 'SHA-256' | 'SHA-512', text: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest(alg, bytes(text))));
}

async function pipe(data: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const body = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function gzipToBase64(text: string): Promise<string> {
  return toB64(await pipe(bytes(text), new CompressionStream('gzip')));
}

export async function gunzipFromBase64(value: string): Promise<string> {
  const data = Uint8Array.from(atob(value.trim()), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await pipe(data, new DecompressionStream('gzip')));
}

export const escapeUnicode = (text: string) =>
  Array.from(
    { length: text.length },
    (_, i) => '\\u' + text.charCodeAt(i).toString(16).padStart(4, '0'),
  ).join('');

export const unescapeUnicode = (text: string) =>
  text.replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/** Build a token from header and payload JSON. With alg "none" the signature is left empty. */
export async function signJwt(
  header: string,
  payload: string,
  key: string | CryptoKey,
  keyIsBase64 = false,
): Promise<string> {
  const h = JSON.parse(header) as { alg?: string };
  const body = `${toB64Url(bytes(JSON.stringify(h)))}.${toB64Url(
    bytes(JSON.stringify(JSON.parse(payload))),
  )}`;
  const alg = String(h.alg ?? '');
  if (alg.toLowerCase() === 'none') return body + '.';
  if (alg === 'RS256') {
    if (typeof key === 'string') throw new Error('Make an RSA key first.');
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, bytes(body));
    return `${body}.${toB64Url(new Uint8Array(sig))}`;
  }
  const sha = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' }[alg];
  if (!sha) throw new Error('Signing supports HS256, HS384, HS512, RS256 and none.');
  if (typeof key !== 'string' || !key) throw new Error('Enter the secret to sign with.');
  const imported = await crypto.subtle.importKey(
    'raw',
    // A base64 secret lets the learner sign with bytes that cannot be typed, such as a lone NUL.
    keyIsBase64 ? Uint8Array.from(atob(key), (c) => c.charCodeAt(0)) : bytes(key),
    { name: 'HMAC', hash: sha },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', imported, bytes(body));
  return `${body}.${toB64Url(new Uint8Array(mac))}`;
}

/** Which of these words signed the token? null when none did. */
export async function crackJwt(token: string, words: string[]): Promise<string | null> {
  const [head, body, signature] = token.trim().split('.');
  if (!head || !body || !signature) throw new Error('That is not a signed token.');
  const json = atob(head.replace(/-/g, '+').replace(/_/g, '/'));
  const header = JSON.parse(json) as { alg?: string };
  const payload = new TextDecoder().decode(
    Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
  );
  for (const word of words) {
    if (!word) continue;
    // Compare the signature over the original bytes, not over re-serialised JSON.
    const sha = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' }[String(header.alg)];
    if (!sha || !payload) throw new Error('Only HMAC tokens can be tried against a word list.');
    const key = await crypto.subtle.importKey(
      'raw',
      bytes(word),
      { name: 'HMAC', hash: sha },
      false,
      ['sign'],
    );
    const mac = await crypto.subtle.sign('HMAC', key, bytes(`${head}.${body}`));
    if (toB64Url(new Uint8Array(mac)) === signature) return word;
  }
  return null;
}

export interface DiceReport {
  samples: number;
  unique: number;
  shortest: number;
  longest: number;
  /** Characters identical at the start of every sample. */
  sharedPrefix: string;
  /** Average bits of surprise per character position, over the positions every sample has. */
  bitsPerChar: number;
  /** Positions whose character never changes. */
  frozen: number;
  /** Set when the samples are numbers that move by small steps. */
  steps: string | null;
  verdict: 'duplicates' | 'predictable' | 'weak' | 'no-pattern-found' | 'too-few';
}

export function rollDice(tokens: string[]): DiceReport {
  const list = tokens.map((t) => t.trim()).filter(Boolean);
  const lengths = list.map((t) => t.length);
  const shortest = list.length ? Math.min(...lengths) : 0;
  const unique = new Set(list).size;
  let prefix = 0;
  while (prefix < shortest && list.every((t) => t[prefix] === list[0][prefix])) prefix++;
  let total = 0;
  let frozen = 0;
  for (let i = 0; i < shortest; i++) {
    const counts = new Map<string, number>();
    for (const t of list) counts.set(t[i], (counts.get(t[i]) ?? 0) + 1);
    if (counts.size === 1) frozen++;
    for (const n of counts.values()) total -= (n / list.length) * Math.log2(n / list.length);
  }
  const bitsPerChar = shortest ? total / shortest : 0;
  let steps: string | null = null;
  if (list.length > 2 && list.every((t) => /^\d{1,15}$/.test(t))) {
    const gaps = list.slice(1).map((t, i) => Number(t) - Number(list[i]));
    const max = Math.max(...gaps.map(Math.abs));
    if (max <= 10_000) steps = `${Math.min(...gaps)} to ${Math.max(...gaps)}`;
  }
  // With n samples one position can show at most log2(n) bits, so judge against that ceiling.
  const ceiling = Math.min(4, Math.log2(Math.max(2, list.length)));
  const verdict =
    list.length < 8
      ? 'too-few'
      : unique < list.length
        ? 'duplicates'
        : steps
          ? 'predictable'
          : bitsPerChar < ceiling * 0.6
            ? 'weak'
            : 'no-pattern-found';
  return {
    samples: list.length,
    unique,
    shortest,
    longest: list.length ? Math.max(...lengths) : 0,
    sharedPrefix: list.length > 1 ? (list[0]?.slice(0, prefix) ?? '') : '',
    bitsPerChar: Math.round(bitsPerChar * 100) / 100,
    frozen,
    steps,
    verdict,
  };
}

/** A throwaway RSA pair for forging tokens: the private key stays in this tab. */
export async function newRsaKey(): Promise<{ privateKey: CryptoKey; jwk: object; pem: string }> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    false,
    ['sign', 'verify'],
  );
  const { kty, n, e } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const spki = toB64(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey)));
  const pem = `-----BEGIN PUBLIC KEY-----\n${spki.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----\n`;
  return { privateKey: pair.privateKey, jwk: { kty, n, e }, pem };
}

const attr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function splitRaw(raw: string) {
  const text = raw.replace(/\r\n/g, '\n');
  const gap = text.indexOf('\n\n');
  const [start, ...headers] = (gap < 0 ? text : text.slice(0, gap)).split('\n');
  const [method = 'GET', path = '/'] = start.trim().split(/\s+/);
  const type =
    headers
      .find((h) => /^content-type:/i.test(h))
      ?.split(':')[1]
      .trim() ?? '';
  return {
    method: method.toUpperCase(),
    path,
    headers,
    type,
    body: gap < 0 ? '' : text.slice(gap + 2),
  };
}

/** A page that makes the visitor's browser send this request (for a lure page inside a lab). */
export function csrfPoc(raw: string, labBase: string): string {
  const r = splitRaw(raw);
  const url = new URL(labBase.replace(/\/$/, '') + r.path);
  const post = r.method !== 'GET';
  const plain = r.type.startsWith('text/plain');
  if (post && r.type && !plain && !r.type.startsWith('application/x-www-form-urlencoded'))
    throw new Error(
      'A plain form can only send urlencoded or text/plain bodies. Use fetch in a script.',
    );
  let fields: [string, string][] = [...new URLSearchParams(post ? r.body.trim() : url.search)];
  if (plain) {
    const at = r.body.indexOf('=');
    fields = [at < 0 ? [r.body.trim(), ''] : [r.body.slice(0, at), r.body.slice(at + 1).trim()]];
  }
  const action = post ? url.href : url.origin + url.pathname;
  return [
    '<!doctype html>',
    `<form method="${post ? 'POST' : 'GET'}" action="${attr(action)}"${plain ? ' enctype="text/plain"' : ''}>`,
    ...fields.map(([k, v]) => `  <input type="hidden" name="${attr(k)}" value="${attr(v)}">`),
    '</form>',
    '<script>document.forms[0].submit()</script>',
  ].join('\n');
}

/** GET with a query becomes a form POST and the other way round. */
export function flipMethod(raw: string): string {
  const r = splitRaw(raw);
  const other = r.headers.filter((h) => !/^(content-type|content-length):/i.test(h));
  const [path, query = ''] = r.path.split(/\?(.*)/s);
  if (r.method === 'GET') {
    const head = [
      `POST ${path} HTTP/1.1`,
      ...other,
      'Content-Type: application/x-www-form-urlencoded',
    ];
    return `${head.join('\n')}\n\n${query}`;
  }
  const form = !r.type || r.type.startsWith('application/x-www-form-urlencoded');
  const all = [query, form ? r.body.trim() : ''].filter(Boolean).join('&');
  return [`GET ${path}${all ? '?' + all : ''} HTTP/1.1`, ...other].join('\n') + '\n\n';
}
