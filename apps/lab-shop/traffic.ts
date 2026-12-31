import type express from 'express';
import { STATUS_CODES } from 'node:http';
import { randomUUID } from 'node:crypto';
import { assertValidTenantId, isValidTenantId } from './tenant.ts';

export const MAX_TRAFFIC_ENTRIES = 120;
export const MAX_TRAFFIC_BODY_BYTES = 32 * 1024;

export type TrafficSource = 'target' | 'repeater';

export interface CapturedTrafficEntry {
  id: number;
  ts: number;
  method: string;
  path: string;
  httpVersion: string;
  source: TrafficSource;
  requestHeaders: Record<string, string>;
  requestBody: string;
  requestTruncated: boolean;
  status: number;
  statusText: string;
  responseHeaders: Record<string, string>;
  responseBody: string;
  responseLength: number;
  responseTruncated: boolean;
  contentType: string;
  durationMs: number;
  rawRequest: string;
  rawResponse: string;
}

export interface TrafficListResult {
  entries: CapturedTrafficEntry[];
  latestId: number;
  runId: string;
}

export interface TrafficAugmentedReq extends express.Request {
  _rawTrafficBody?: string;
  _rawTrafficBodyTruncated?: boolean;
}

const IGNORED_EXACT_PATHS = new Set([
  '/api/status',
  '/api/traffic',
  '/api/traffic/stream',
  '/api/traffic/clear',
  '/healthz',
  '/favicon.ico',
  '/theme.css',
  '/enter',
]);

const STRIPPED_INTERNAL_REQ_HEADERS = new Set([
  'x-internal-key',
  'x-internal-service',
  'x-lab-auth',
  'x-tenant-id',
  'x-try2at-source',
]);

/**
 * P0-2: Identify platform session / host-bound cookies that must NEVER leak into lab traffic
 * logs, raw HTTP captures, or Repeater proxy jars.
 */
export function isSensitivePlatformCookieName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!lower) return false;
  return (
    lower === 'psess' ||
    lower === '__secure-psess' ||
    lower.startsWith('__host-') ||
    lower.startsWith('__secure-psess')
  );
}

/** Strip sensitive platform cookies (`psess`, `__Host-*`, `__Secure-psess`) from a `Cookie` header value. */
export function redactCookieHeaderValue(rawCookieHeader: string): string {
  if (!rawCookieHeader) return '';
  const kept: string[] = [];
  for (const part of rawCookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    const name = eqIdx >= 0 ? trimmed.slice(0, eqIdx).trim() : trimmed;
    if (isSensitivePlatformCookieName(name)) continue;
    kept.push(trimmed);
  }
  return kept.join('; ');
}

/** Strip sensitive platform cookies (`psess`, `__Host-*`, `__Secure-psess`) from a `Set-Cookie` header value. */
export function redactSetCookieValue(rawSetCookie: string): string | null {
  const trimmed = rawSetCookie.trim();
  if (!trimmed) return null;
  const firstSegment = trimmed.split(';')[0] ?? '';
  const eqIdx = firstSegment.indexOf('=');
  const name = eqIdx >= 0 ? firstSegment.slice(0, eqIdx).trim() : firstSegment.trim();
  if (isSensitivePlatformCookieName(name)) return null;
  return trimmed;
}

/** Sanitize an HTTP header map, removing internal headers (optional) and stripping sensitive platform cookies. */
export function sanitizeTrafficHeaders(
  headers: Record<string, string>,
  opts?: { stripInternal?: boolean },
): Record<string, string> {
  const stripInternal = Boolean(opts?.stripInternal);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    const lower = k.toLowerCase();
    if (stripInternal && STRIPPED_INTERNAL_REQ_HEADERS.has(lower)) continue;
    if (lower === 'cookie') {
      const cleaned = redactCookieHeaderValue(v);
      if (cleaned) out[k] = cleaned;
      continue;
    }
    if (lower === 'set-cookie') {
      const keptLines = v
        .split('\n')
        .map((line) => redactSetCookieValue(line))
        .filter((line): line is string => line !== null);
      if (keptLines.length > 0) {
        out[k] = keptLines.join('\n');
      }
      continue;
    }
    out[k] = v;
  }
  return out;
}

/** Defense-in-depth sanitizer for raw HTTP request/response message strings. */
export function sanitizeRawHttpMessage(raw: string): string {
  if (!raw) return raw;
  const sep = raw.includes('\r\n\r\n') ? '\r\n\r\n' : raw.includes('\n\n') ? '\n\n' : null;
  const lineBreak = raw.includes('\r\n') ? '\r\n' : '\n';
  const splitIdx = sep ? raw.indexOf(sep) : -1;
  const head = splitIdx >= 0 ? raw.slice(0, splitIdx) : raw;
  const body = splitIdx >= 0 ? raw.slice(splitIdx + sep!.length) : null;

  const lines = head.split(/\r?\n/);
  const sanitizedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (i === 0) {
      sanitizedLines.push(line);
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) {
      sanitizedLines.push(line);
      continue;
    }
    const name = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    const lower = name.toLowerCase();
    if (lower === 'cookie') {
      const cleaned = redactCookieHeaderValue(val);
      if (cleaned) sanitizedLines.push(`${name}: ${cleaned}`);
      continue;
    }
    if (lower === 'set-cookie') {
      const cleaned = redactSetCookieValue(val);
      if (cleaned) sanitizedLines.push(`${name}: ${cleaned}`);
      continue;
    }
    sanitizedLines.push(line);
  }
  const cleanHead = sanitizedLines.join(lineBreak);
  return body !== null ? `${cleanHead}${sep}${body}` : cleanHead;
}

export function shouldIgnoreTrafficPath(rawPath: string): boolean {
  // Polling the Echo listener is not traffic against the lab.
  if (/\/__(echo|trace|gate)(\?|$)/.test(rawPath)) return true;
  const qIdx = rawPath.indexOf('?');
  const pathname = (qIdx >= 0 ? rawPath.slice(0, qIdx) : rawPath) || '/';
  if (IGNORED_EXACT_PATHS.has(pathname)) return true;
  if (pathname.startsWith('/api/traffic/')) return true;
  if (pathname === '/api/internal' || pathname.startsWith('/api/internal/')) return true;
  return false;
}

const CANONICAL_HEADER_NAMES: Record<string, string> = {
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
  'permissions-policy': 'Permissions-Policy',
  pragma: 'Pragma',
  referer: 'Referer',
  'referrer-policy': 'Referrer-Policy',
  server: 'Server',
  'set-cookie': 'Set-Cookie',
  'user-agent': 'User-Agent',
  vary: 'Vary',
  'x-content-type-options': 'X-Content-Type-Options',
  'x-csrf-token': 'X-CSRF-Token',
  'x-forwarded-for': 'X-Forwarded-For',
  'x-forwarded-host': 'X-Forwarded-Host',
  'x-forwarded-proto': 'X-Forwarded-Proto',
  'x-frame-options': 'X-Frame-Options',
  'x-requested-with': 'X-Requested-With',
};

export function formatHeaderName(name: string): string {
  const lower = name.toLowerCase();
  if (CANONICAL_HEADER_NAMES[lower]) return CANONICAL_HEADER_NAMES[lower];
  return lower
    .split('-')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join('-');
}

export function normalizeHeadersRecord(
  raw: Record<string, string | string[] | number | undefined>,
  stripInternal = false,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    const lower = k.toLowerCase();
    if (stripInternal && STRIPPED_INTERNAL_REQ_HEADERS.has(lower)) continue;
    if (Array.isArray(v)) {
      out[lower] = lower === 'set-cookie' ? v.join('\n') : v.join(', ');
    } else {
      out[lower] = String(v);
    }
  }
  return sanitizeTrafficHeaders(out, { stripInternal });
}

export function formatRawRequestMessage(
  method: string,
  path: string,
  httpVersion: string,
  headers: Record<string, string>,
  body: string,
): string {
  const lines = [`${method.toUpperCase()} ${path || '/'} ${httpVersion || 'HTTP/1.1'}`];
  for (const [k, v] of Object.entries(headers)) {
    if (!k) continue;
    lines.push(`${formatHeaderName(k)}: ${v}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n${body}`;
}

export function formatRawResponseMessage(
  httpVersion: string,
  status: number,
  statusText: string,
  headers: Record<string, string>,
  body: string,
): string {
  const reason = statusText || STATUS_CODES[status] || '';
  const statusLine = reason
    ? `${httpVersion || 'HTTP/1.1'} ${status} ${reason}`
    : `${httpVersion || 'HTTP/1.1'} ${status}`;
  const lines = [statusLine];
  for (const [k, v] of Object.entries(headers)) {
    if (!k) continue;
    const headerName = formatHeaderName(k);
    if (k.toLowerCase() === 'set-cookie' && v.includes('\n')) {
      for (const cookieLine of v.split('\n')) {
        if (cookieLine.trim()) lines.push(`${headerName}: ${cookieLine}`);
      }
    } else {
      lines.push(`${headerName}: ${v}`);
    }
  }
  return `${lines.join('\r\n')}\r\n\r\n${body}`;
}

export function captureRawBodyVerify(
  req: express.Request,
  _res: express.Response,
  buf: Buffer,
): void {
  if (!buf || buf.length === 0) return;
  const truncated = buf.length > MAX_TRAFFIC_BODY_BYTES;
  const slice = truncated ? buf.subarray(0, MAX_TRAFFIC_BODY_BYTES) : buf;
  (req as TrafficAugmentedReq)._rawTrafficBody = slice.toString('utf8');
  (req as TrafficAugmentedReq)._rawTrafficBodyTruncated = truncated;
}

function reconstructRequestBody(req: TrafficAugmentedReq): {
  body: string;
  truncated: boolean;
} {
  if (typeof req._rawTrafficBody === 'string') {
    return {
      body: req._rawTrafficBody,
      truncated: Boolean(req._rawTrafficBodyTruncated),
    };
  }
  const parsed = req.body;
  if (parsed === undefined || parsed === null) {
    return { body: '', truncated: false };
  }
  let raw = '';
  if (typeof parsed === 'string') {
    raw = parsed;
  } else if (Buffer.isBuffer(parsed)) {
    raw = parsed.toString('utf8');
  } else if (typeof parsed === 'object') {
    const ct = String(req.headers['content-type'] ?? '').toLowerCase();
    if (ct.includes('application/x-www-form-urlencoded') && !Array.isArray(parsed)) {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (v !== undefined) params.append(k, String(v));
      }
      raw = params.toString();
    } else if (Array.isArray(parsed) || Object.keys(parsed as Record<string, unknown>).length > 0) {
      try {
        raw = JSON.stringify(parsed);
      } catch {
        raw = '';
      }
    }
  }
  if (!raw) return { body: '', truncated: false };
  const buf = Buffer.from(raw, 'utf8');
  if (buf.length > MAX_TRAFFIC_BODY_BYTES) {
    return {
      body: buf.subarray(0, MAX_TRAFFIC_BODY_BYTES).toString('utf8'),
      truncated: true,
    };
  }
  return { body: raw, truncated: false };
}

function isBinaryContentType(contentType: string): boolean {
  const lower = contentType.toLowerCase();
  if (!lower) return false;
  if (lower.includes('svg')) return false;
  return (
    lower.startsWith('image/') ||
    lower.startsWith('audio/') ||
    lower.startsWith('video/') ||
    lower.startsWith('font/') ||
    lower.startsWith('application/octet-stream') ||
    lower.startsWith('application/pdf')
  );
}

export type TrafficListener = (entry: CapturedTrafficEntry) => void;

const globalTrafficSubscribers = new Map<string, Set<TrafficListener>>();

/** Build a canonical per-(labId, tenantId) pub/sub key for SSE traffic streaming. */
export function trafficTenantKey(labId: string, tenantId: string): string {
  return `${labId}:${assertValidTenantId(tenantId)}`;
}

/**
 * Subscribe to real-time captured HTTP traffic for a specific `(labId, tenantId)` key.
 * Returns an idempotent unsubscribe callback that cleans up empty subscriber sets.
 */
export function subscribeTraffic(tenantKey: string, listener: TrafficListener): () => void {
  let set = globalTrafficSubscribers.get(tenantKey);
  if (!set) {
    set = new Set<TrafficListener>();
    globalTrafficSubscribers.set(tenantKey, set);
  }
  set.add(listener);
  return () => {
    const current = globalTrafficSubscribers.get(tenantKey);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      globalTrafficSubscribers.delete(tenantKey);
    }
  };
}

function sanitizeCapturedEntry(entry: CapturedTrafficEntry): CapturedTrafficEntry {
  return {
    ...entry,
    requestHeaders: sanitizeTrafficHeaders(entry.requestHeaders, { stripInternal: true }),
    responseHeaders: sanitizeTrafficHeaders(entry.responseHeaders),
    rawRequest: sanitizeRawHttpMessage(entry.rawRequest),
    rawResponse: sanitizeRawHttpMessage(entry.rawResponse),
  };
}

/** Notify all active subscribers for a specific `(labId, tenantId)` key with a sanitized entry. */
export function emitTraffic(tenantKey: string, entry: CapturedTrafficEntry): void {
  const set = globalTrafficSubscribers.get(tenantKey);
  if (!set || set.size === 0) return;
  const safe = sanitizeCapturedEntry(entry);
  for (const listener of [...set]) {
    try {
      listener(safe);
    } catch {
      // Isolate broken stream listeners so other subscribers stay unaffected
    }
  }
}

interface TenantTrafficBucket {
  nextId: number;
  entries: CapturedTrafficEntry[];
}

export class TrafficStore {
  readonly runId = randomUUID();
  private buckets = new Map<string, TenantTrafficBucket>();
  private listeners = new Map<string, Set<TrafficListener>>();

  constructor(
    private readonly maxEntries = MAX_TRAFFIC_ENTRIES,
    private readonly labId?: string,
  ) {}

  private ensureBucket(tenantId: string): TenantTrafficBucket {
    const valid = assertValidTenantId(tenantId);
    let bucket = this.buckets.get(valid);
    if (!bucket) {
      bucket = { nextId: 0, entries: [] };
      this.buckets.set(valid, bucket);
    }
    return bucket;
  }

  subscribe(tenantId: string, listener: TrafficListener): () => void {
    const valid = assertValidTenantId(tenantId);
    let set = this.listeners.get(valid);
    if (!set) {
      set = new Set<TrafficListener>();
      this.listeners.set(valid, set);
    }
    set.add(listener);
    return () => {
      const current = this.listeners.get(valid);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(valid);
      }
    };
  }

  record(
    tenantId: string,
    input: Omit<CapturedTrafficEntry, 'id' | 'rawRequest' | 'rawResponse'>,
  ): CapturedTrafficEntry {
    const valid = assertValidTenantId(tenantId);
    const bucket = this.ensureBucket(valid);
    const id = ++bucket.nextId;
    const safeRequestHeaders = sanitizeTrafficHeaders(input.requestHeaders, {
      stripInternal: true,
    });
    const safeResponseHeaders = sanitizeTrafficHeaders(input.responseHeaders);
    const rawRequest = sanitizeRawHttpMessage(
      formatRawRequestMessage(
        input.method,
        input.path,
        input.httpVersion,
        safeRequestHeaders,
        input.requestBody,
      ),
    );
    const rawResponse = sanitizeRawHttpMessage(
      formatRawResponseMessage(
        input.httpVersion,
        input.status,
        input.statusText,
        safeResponseHeaders,
        input.responseBody,
      ),
    );
    const entry: CapturedTrafficEntry = {
      ...input,
      requestHeaders: safeRequestHeaders,
      responseHeaders: safeResponseHeaders,
      id,
      rawRequest,
      rawResponse,
    };
    bucket.entries.push(entry);
    if (bucket.entries.length > this.maxEntries) {
      bucket.entries.splice(0, bucket.entries.length - this.maxEntries);
    }

    const safeEntry = sanitizeCapturedEntry(entry);
    const tenantListeners = this.listeners.get(valid);
    if (tenantListeners && tenantListeners.size > 0) {
      for (const listener of [...tenantListeners]) {
        try {
          listener(safeEntry);
        } catch {
          // Isolate subscriber errors
        }
      }
    }
    if (this.labId) {
      emitTraffic(trafficTenantKey(this.labId, valid), safeEntry);
    }

    return entry;
  }

  list(tenantId: string, afterId = 0, clientRunId?: string): TrafficListResult {
    const valid = assertValidTenantId(tenantId);
    const bucket = this.buckets.get(valid);
    if (!bucket) {
      return { entries: [], latestId: 0, runId: this.runId };
    }
    // If client holds a stale higher ID (e.g., lab server restarted), return current buffer.
    const effectiveAfter =
      (!clientRunId || clientRunId === this.runId) &&
      Number.isFinite(afterId) &&
      afterId > 0 &&
      afterId <= bucket.nextId
        ? afterId
        : 0;
    const rawEntries =
      effectiveAfter > 0
        ? bucket.entries.filter((e) => e.id > effectiveAfter)
        : [...bucket.entries];
    const entries = rawEntries.map((e) => sanitizeCapturedEntry(e));
    return { entries, latestId: bucket.nextId, runId: this.runId };
  }

  clear(tenantId: string): number {
    const valid = assertValidTenantId(tenantId);
    const bucket = this.buckets.get(valid);
    if (!bucket) return 0;
    bucket.entries = [];
    return bucket.nextId;
  }
}

export function createTrafficCaptureMiddleware(opts: {
  store: TrafficStore;
  resolveTenantId: (req: express.Request) => string | null;
  /** Sees every text answer that left for a tenant's browser. */
  onAnswer?: (tenantId: string, body: string) => void;
}): express.RequestHandler {
  return (req, res, next) => {
    const relUrl = req.url || req.path || '/';
    const ignored = shouldIgnoreTrafficPath(relUrl);
    // Blind labs show their loot in the Echo listener, so its answers still count.
    if (ignored && !/^\/__echo(\?|$)/.test(relUrl)) {
      return next();
    }

    const startedAt = performance.now();
    const source: TrafficSource =
      String(req.headers['x-try2at-source'] ?? '').toLowerCase() === 'repeater'
        ? 'repeater'
        : 'target';
    const requestHeaders = normalizeHeadersRecord(req.headers, true);
    const httpVersion = req.httpVersion ? `HTTP/${req.httpVersion}` : 'HTTP/1.1';
    const method = (req.method || 'GET').toUpperCase();

    const chunks: Buffer[] = [];
    let capturedBytes = 0;
    let totalResponseBytes = 0;
    let responseTruncated = false;

    const appendChunk = (chunk: unknown, encoding?: unknown) => {
      if (chunk === undefined || chunk === null) return;
      let buf: Buffer;
      if (Buffer.isBuffer(chunk)) {
        buf = chunk;
      } else if (chunk instanceof Uint8Array) {
        buf = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      } else if (typeof chunk === 'string') {
        const enc = typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8';
        buf = Buffer.from(chunk, enc);
      } else {
        return;
      }
      totalResponseBytes += buf.length;
      if (capturedBytes < MAX_TRAFFIC_BODY_BYTES) {
        const remaining = MAX_TRAFFIC_BODY_BYTES - capturedBytes;
        if (buf.length <= remaining) {
          chunks.push(buf);
          capturedBytes += buf.length;
        } else {
          chunks.push(buf.subarray(0, remaining));
          capturedBytes += remaining;
          responseTruncated = true;
        }
      } else {
        responseTruncated = true;
      }
    };

    const origWrite = res.write.bind(res) as unknown as (
      chunk: unknown,
      encodingOrCb?: unknown,
      cb?: unknown,
    ) => boolean;
    const origEnd = res.end.bind(res) as unknown as (
      chunk?: unknown,
      encodingOrCb?: unknown,
      cb?: unknown,
    ) => typeof res;

    res.write = ((chunk: unknown, encodingOrCb?: unknown, cb?: unknown) => {
      appendChunk(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : undefined);
      return origWrite(chunk, encodingOrCb, cb);
    }) as unknown as typeof res.write;

    res.end = ((chunk?: unknown, encodingOrCb?: unknown, cb?: unknown) => {
      if (chunk !== undefined && typeof chunk !== 'function') {
        appendChunk(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : undefined);
      }
      return origEnd(chunk, encodingOrCb, cb);
    }) as unknown as typeof res.end;

    res.once('finish', () => {
      const tenantId = opts.resolveTenantId(req);
      if (!tenantId || !isValidTenantId(tenantId)) return;

      const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
      const { body: requestBody, truncated: requestTruncated } = reconstructRequestBody(
        req as TrafficAugmentedReq,
      );
      const responseHeaders = normalizeHeadersRecord(
        res.getHeaders() as Record<string, string | string[] | number | undefined>,
      );
      const contentType = responseHeaders['content-type'] ?? '';
      const status = res.statusCode;
      const statusText = res.statusMessage || STATUS_CODES[status] || '';

      const responseBody = isBinaryContentType(contentType)
        ? `[binary content: ${contentType}, ${totalResponseBytes} bytes]`
        : Buffer.concat(chunks).toString('utf8');
      opts.onAnswer?.(tenantId, responseBody);
      if (ignored) return;

      opts.store.record(tenantId, {
        ts: Date.now(),
        method,
        path: relUrl.startsWith('/') ? relUrl : `/${relUrl}`,
        httpVersion,
        source,
        requestHeaders,
        requestBody,
        requestTruncated,
        status,
        statusText,
        responseHeaders,
        responseBody,
        responseLength: totalResponseBytes,
        responseTruncated,
        contentType,
        durationMs,
      });
    });

    next();
  };
}
