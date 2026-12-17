/**
 * Pure client-side encoding, decoding, JWT inspection, and HTTP response diff utilities
 * for the Try2AT Split-Screen Lab Workspace (Burp-Lite Decoder & Repeater Diff).
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const cleaned = b64.replace(/\s+/g, '');
  if (cleaned.length === 0) return new Uint8Array(0);
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 === 1) {
    throw new Error('Invalid Base64 input.');
  }
  const padded =
    cleaned.length % 4 === 0 ? cleaned : cleaned + '='.repeat(4 - (cleaned.length % 4));
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('Invalid Base64 input.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeBase64(input: string): string {
  return bytesToBase64(textEncoder.encode(input));
}

export function decodeBase64(input: string): string {
  return textDecoder.decode(base64ToBytes(input));
}

export function encodeBase64Url(input: string): string {
  return encodeBase64(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Url(input: string): string {
  const cleaned = input.replace(/\s+/g, '');
  if (cleaned.length === 0) return '';
  if (!/^[A-Za-z0-9\-_]*={0,2}$/.test(cleaned) || cleaned.length % 4 === 1) {
    throw new Error('Invalid Base64URL input.');
  }
  const std = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  const padded = std.length % 4 === 0 ? std : std + '='.repeat(4 - (std.length % 4));
  return textDecoder.decode(base64ToBytes(padded));
}

export function encodeUrl(input: string): string {
  return encodeURIComponent(input);
}

export function decodeUrl(input: string): string {
  try {
    return decodeURIComponent(input);
  } catch {
    throw new Error('Invalid percent-encoded URL input.');
  }
}

export function encodeHex(input: string): string {
  const bytes = textEncoder.encode(input);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function decodeHex(input: string): string {
  const cleaned = input.replace(/\s+/g, '');
  if (cleaned.length === 0) return '';
  if (cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(cleaned)) {
    throw new Error('Invalid hexadecimal input (must contain an even number of hex digits).');
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = Number.parseInt(cleaned.slice(i, i + 2), 16);
  }
  return textDecoder.decode(bytes);
}

export function encodeHtmlEntities(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return full;
    }
    const lower = entity.toLowerCase();
    return Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, lower)
      ? NAMED_HTML_ENTITIES[lower]
      : full;
  });
}

export interface JwtInspection {
  valid: boolean;
  error?: string;
  alg: string | null;
  typ: string | null;
  header: Record<string, unknown> | null;
  payload: Record<string, unknown> | null;
  signature: string;
  isAlgNone: boolean;
  isExpired: boolean;
  isNotYetValid: boolean;
  exp: number | null;
  iat: number | null;
  nbf: number | null;
  expIso: string | null;
  iatIso: string | null;
  nbfIso: string | null;
  expiresInSeconds: number | null;
  warnings: string[];
}

function asNumericClaim(obj: Record<string, unknown>, key: string): number | null {
  const v = obj[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function toIsoSeconds(sec: number | null): string | null {
  if (sec === null) return null;
  const d = new Date(sec * 1000);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function inspectJwt(rawToken: string, nowMs = Date.now()): JwtInspection {
  const emptyFail = (error: string): JwtInspection => ({
    valid: false,
    error,
    alg: null,
    typ: null,
    header: null,
    payload: null,
    signature: '',
    isAlgNone: false,
    isExpired: false,
    isNotYetValid: false,
    exp: null,
    iat: null,
    nbf: null,
    expIso: null,
    iatIso: null,
    nbfIso: null,
    expiresInSeconds: null,
    warnings: [],
  });

  const trimmed = rawToken
    .trim()
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!trimmed) {
    return emptyFail('Paste a JWT token (header.payload.signature) to inspect.');
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1]) {
    return emptyFail('Malformed JWT: expected 3 dot-separated Base64URL segments.');
  }

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    const parsedHeader = JSON.parse(decodeBase64Url(parts[0])) as unknown;
    if (!parsedHeader || typeof parsedHeader !== 'object' || Array.isArray(parsedHeader)) {
      return emptyFail('Malformed JWT header: decoded JSON is not an object.');
    }
    header = parsedHeader as Record<string, unknown>;
  } catch {
    return emptyFail('Malformed JWT header: failed to decode Base64URL JSON.');
  }

  try {
    const parsedPayload = JSON.parse(decodeBase64Url(parts[1])) as unknown;
    if (!parsedPayload || typeof parsedPayload !== 'object' || Array.isArray(parsedPayload)) {
      return emptyFail('Malformed JWT payload: decoded JSON is not an object.');
    }
    payload = parsedPayload as Record<string, unknown>;
  } catch {
    return emptyFail('Malformed JWT payload: failed to decode Base64URL JSON.');
  }

  const signature = parts[2] ?? '';
  const alg = typeof header.alg === 'string' ? header.alg : null;
  const typ = typeof header.typ === 'string' ? header.typ : null;
  const isAlgNone = alg !== null && alg.toLowerCase() === 'none';

  const exp = asNumericClaim(payload, 'exp');
  const iat = asNumericClaim(payload, 'iat');
  const nbf = asNumericClaim(payload, 'nbf');
  const nowSec = Math.floor(nowMs / 1000);
  const isExpired = exp !== null && exp <= nowSec;
  const isNotYetValid = nbf !== null && nbf > nowSec;
  const expiresInSeconds = exp !== null ? exp - nowSec : null;

  const warnings: string[] = [];
  if (isAlgNone) {
    warnings.push('Algorithm is "none" — unsigned token vulnerable to signature bypass.');
  } else if (!alg) {
    warnings.push('Missing "alg" header parameter.');
  }
  if (!isAlgNone && signature.length === 0) {
    warnings.push('Signature segment is empty.');
  }
  if (isExpired) {
    warnings.push(`Token expired ${Math.abs(expiresInSeconds ?? 0)}s ago.`);
  }
  if (isNotYetValid) {
    warnings.push('Token is not yet valid ("nbf" claim is in the future).');
  }
  if (exp === null) {
    warnings.push('Token has no "exp" expiration claim.');
  }
  if (typeof header.kid === 'string') {
    warnings.push('Header contains "kid" — inspect for key-ID injection or path traversal.');
  }
  if ('jku' in header || 'jwk' in header || 'x5u' in header) {
    warnings.push('Header contains embedded/remote key parameter (jku/jwk/x5u).');
  }

  return {
    valid: true,
    alg,
    typ,
    header,
    payload,
    signature,
    isAlgNone,
    isExpired,
    isNotYetValid,
    exp,
    iat,
    nbf,
    expIso: toIsoSeconds(exp),
    iatIso: toIsoSeconds(iat),
    nbfIso: toIsoSeconds(nbf),
    expiresInSeconds,
    warnings,
  };
}

export type DiffLineKind = 'same' | 'added' | 'removed';

export interface DiffLine {
  type: DiffLineKind;
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface LineDiffResult {
  lines: DiffLine[];
  sameCount: number;
  addedCount: number;
  removedCount: number;
}

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

/**
 * Computes a clean unified line-by-line diff (`same | added | removed`)
 * using LCS for standard HTTP responses (with a safe linear fallback for very large files).
 */
export function computeLineDiff(prevText: string, nextText: string): LineDiffResult {
  const a = splitLines(prevText);
  const b = splitLines(nextText);

  // Guard against quadratic DP explosion on huge payloads (> 1200 lines each)
  if (a.length * b.length > 600_000) {
    const lines: DiffLine[] = [];
    let i = 0;
    let j = 0;
    let sameCount = 0;
    let addedCount = 0;
    let removedCount = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        lines.push({ type: 'same', text: a[i], oldLine: i + 1, newLine: j + 1 });
        sameCount += 1;
        i += 1;
        j += 1;
      } else {
        if (i < a.length) {
          lines.push({ type: 'removed', text: a[i], oldLine: i + 1, newLine: null });
          removedCount += 1;
          i += 1;
        }
        if (j < b.length) {
          lines.push({ type: 'added', text: b[j], oldLine: null, newLine: j + 1 });
          addedCount += 1;
          j += 1;
        }
      }
    }
    return { lines, sameCount, addedCount, removedCount };
  }

  const m = a.length;
  const n = b.length;
  const dp: Int32Array[] = Array.from({ length: m + 1 }, () => new Int32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let sameCount = 0;
  let addedCount = 0;
  let removedCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i], oldLine: i + 1, newLine: j + 1 });
      sameCount += 1;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: a[i], oldLine: i + 1, newLine: null });
      removedCount += 1;
      i += 1;
    } else {
      lines.push({ type: 'added', text: b[j], oldLine: null, newLine: j + 1 });
      addedCount += 1;
      j += 1;
    }
  }

  while (i < m) {
    lines.push({ type: 'removed', text: a[i], oldLine: i + 1, newLine: null });
    removedCount += 1;
    i += 1;
  }
  while (j < n) {
    lines.push({ type: 'added', text: b[j], oldLine: null, newLine: j + 1 });
    addedCount += 1;
    j += 1;
  }

  return { lines, sameCount, addedCount, removedCount };
}

export type RawHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

const VALID_RAW_HTTP_METHODS = new Set<RawHttpMethod>([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);

const CANONICAL_HTTP_HEADERS: Record<string, string> = {
  accept: 'Accept',
  'accept-encoding': 'Accept-Encoding',
  'accept-language': 'Accept-Language',
  authorization: 'Authorization',
  'cache-control': 'Cache-Control',
  connection: 'Connection',
  'content-length': 'Content-Length',
  'content-security-policy': 'Content-Security-Policy',
  'content-type': 'Content-Type',
  cookie: 'Cookie',
  date: 'Date',
  etag: 'ETag',
  host: 'Host',
  location: 'Location',
  origin: 'Origin',
  referer: 'Referer',
  'set-cookie': 'Set-Cookie',
  'user-agent': 'User-Agent',
  'x-csrf-token': 'X-CSRF-Token',
  'x-forwarded-for': 'X-Forwarded-For',
  'x-forwarded-host': 'X-Forwarded-Host',
  'x-forwarded-proto': 'X-Forwarded-Proto',
  'x-requested-with': 'X-Requested-With',
};

function formatHttpHeaderName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (CANONICAL_HTTP_HEADERS[lower]) return CANONICAL_HTTP_HEADERS[lower];
  return trimmed;
}

export interface ParsedRawHttpRequest {
  method: RawHttpMethod;
  path: string;
  httpVersion: string;
  headers: Record<string, string>;
  body: string;
  error?: string;
}

/**
 * Formats a Burp-style raw HTTP/1.1 request message (`METHOD /path HTTP/1.1\r\nHeader: val\r\n\r\nbody`).
 */
export function formatRawHttpRequest(
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body = '',
): string {
  const cleanMethod = (method || 'GET').trim().toUpperCase();
  const cleanPath = (path || '/').trim() || '/';
  const lines = [`${cleanMethod} ${cleanPath} HTTP/1.1`];
  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = formatHttpHeaderName(rawKey);
    if (!key) continue;
    lines.push(`${key}: ${rawVal}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n${body ?? ''}`;
}

/**
 * Parses a Burp-style raw HTTP/1.1 request text into structured method, path, headers, and body.
 * Accepts both CRLF (`\r\n`) and LF (`\n`) line endings so editing inside browser textareas works seamlessly.
 */
export function parseRawHttpRequest(raw: string): ParsedRawHttpRequest {
  const normalized = (raw ?? '').replace(/\r\n/g, '\n');
  const trimmedStart = normalized.replace(/^\n+/, '');
  if (!trimmedStart.trim()) {
    return {
      method: 'GET',
      path: '/',
      httpVersion: 'HTTP/1.1',
      headers: {},
      body: '',
      error: 'Raw HTTP request is empty. Start with e.g. "GET / HTTP/1.1".',
    };
  }

  const sepIdx = trimmedStart.indexOf('\n\n');
  const headPart = sepIdx >= 0 ? trimmedStart.slice(0, sepIdx) : trimmedStart;
  const body = sepIdx >= 0 ? trimmedStart.slice(sepIdx + 2) : '';
  const lines = headPart.split('\n');
  const reqLine = (lines[0] ?? '').trim();

  const match = /^([A-Za-z]+)\s+(\S+)(?:\s+(HTTP\/\d(?:\.\d)?))?$/i.exec(reqLine);
  if (!match) {
    return {
      method: 'GET',
      path: '/',
      httpVersion: 'HTTP/1.1',
      headers: {},
      body,
      error: 'Invalid request line. Expected "METHOD /path HTTP/1.1".',
    };
  }

  const method = match[1].toUpperCase() as RawHttpMethod;
  const path = match[2];
  const httpVersion = (match[3] ?? 'HTTP/1.1').toUpperCase();

  if (!VALID_RAW_HTTP_METHODS.has(method)) {
    return {
      method: 'GET',
      path,
      httpVersion,
      headers: {},
      body,
      error: `Unsupported HTTP method "${match[1]}".`,
    };
  }

  if (!path.startsWith('/')) {
    return {
      method,
      path,
      httpVersion,
      headers: {},
      body,
      error: 'Request path must be a relative path starting with "/".',
    };
  }

  const headers: Record<string, string> = {};
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) {
      return {
        method,
        path,
        httpVersion,
        headers,
        body,
        error: `Malformed header on line ${i + 1}: "${line.slice(0, 60)}". Expected "Name: Value".`,
      };
    }
    const key = line.slice(0, colon).trim();
    const val = line.slice(colon + 1).trim();
    if (!/^[A-Za-z0-9-]+$/.test(key)) {
      return {
        method,
        path,
        httpVersion,
        headers,
        body,
        error: `Invalid header name "${key}" on line ${i + 1}.`,
      };
    }
    headers[key] = val;
  }

  return { method, path, httpVersion, headers, body };
}

/**
 * Formats a Burp-style raw HTTP/1.1 response message (`HTTP/1.1 200 OK\r\nHeader: val\r\n\r\nbody`).
 */
export function formatRawHttpResponse(
  status: number,
  statusText: string,
  headers: Record<string, string> = {},
  body = '',
): string {
  const statusLine = statusText ? `HTTP/1.1 ${status} ${statusText}` : `HTTP/1.1 ${status}`;
  const lines = [statusLine];
  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = formatHttpHeaderName(rawKey);
    if (!key) continue;
    if (rawKey.toLowerCase() === 'set-cookie' && rawVal.includes('\n')) {
      for (const sc of rawVal.split('\n')) {
        if (sc.trim()) lines.push(`${key}: ${sc}`);
      }
    } else {
      lines.push(`${key}: ${rawVal}`);
    }
  }
  return `${lines.join('\r\n')}\r\n\r\n${body ?? ''}`;
}

/** Extracts the first verification token matching `FLAG{...}` from an HTTP response for 1-click submit. */
export function detectFlagInText(text: string): string | null {
  if (!text) return null;
  const match = /\bFLAG\{[A-Za-z0-9_-]{8,128}\}/.exec(text);
  return match ? match[0] : null;
}
