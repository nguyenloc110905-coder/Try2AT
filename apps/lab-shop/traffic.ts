import type express from 'express';
import { STATUS_CODES } from 'node:http';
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
}

export interface TrafficAugmentedReq extends express.Request {
  _rawTrafficBody?: string;
  _rawTrafficBodyTruncated?: boolean;
}

const IGNORED_EXACT_PATHS = new Set([
  '/api/status',
  '/api/traffic',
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

export function shouldIgnoreTrafficPath(rawPath: string): boolean {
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
  return out;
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

interface TenantTrafficBucket {
  nextId: number;
  entries: CapturedTrafficEntry[];
}

export class TrafficStore {
  private buckets = new Map<string, TenantTrafficBucket>();

  constructor(private readonly maxEntries = MAX_TRAFFIC_ENTRIES) {}

  private ensureBucket(tenantId: string): TenantTrafficBucket {
    const valid = assertValidTenantId(tenantId);
    let bucket = this.buckets.get(valid);
    if (!bucket) {
      bucket = { nextId: 0, entries: [] };
      this.buckets.set(valid, bucket);
    }
    return bucket;
  }

  record(
    tenantId: string,
    input: Omit<CapturedTrafficEntry, 'id' | 'rawRequest' | 'rawResponse'>,
  ): CapturedTrafficEntry {
    const bucket = this.ensureBucket(tenantId);
    const id = ++bucket.nextId;
    const rawRequest = formatRawRequestMessage(
      input.method,
      input.path,
      input.httpVersion,
      input.requestHeaders,
      input.requestBody,
    );
    const rawResponse = formatRawResponseMessage(
      input.httpVersion,
      input.status,
      input.statusText,
      input.responseHeaders,
      input.responseBody,
    );
    const entry: CapturedTrafficEntry = {
      ...input,
      id,
      rawRequest,
      rawResponse,
    };
    bucket.entries.push(entry);
    if (bucket.entries.length > this.maxEntries) {
      bucket.entries.splice(0, bucket.entries.length - this.maxEntries);
    }
    return entry;
  }

  list(tenantId: string, afterId = 0): TrafficListResult {
    const valid = assertValidTenantId(tenantId);
    const bucket = this.buckets.get(valid);
    if (!bucket) {
      return { entries: [], latestId: 0 };
    }
    // If client holds a stale higher ID (e.g., lab server restarted), return current buffer.
    const effectiveAfter =
      Number.isFinite(afterId) && afterId > 0 && afterId <= bucket.nextId ? afterId : 0;
    const entries =
      effectiveAfter > 0
        ? bucket.entries.filter((e) => e.id > effectiveAfter)
        : [...bucket.entries];
    return { entries, latestId: bucket.nextId };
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
}): express.RequestHandler {
  return (req, res, next) => {
    const relUrl = req.url || req.path || '/';
    if (shouldIgnoreTrafficPath(relUrl)) {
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

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: any, encodingOrCb?: any, cb?: any) => {
      appendChunk(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : undefined);
      return origWrite(chunk, encodingOrCb, cb);
    }) as typeof res.write;

    res.end = ((chunk?: any, encodingOrCb?: any, cb?: any) => {
      if (chunk !== undefined && typeof chunk !== 'function') {
        appendChunk(chunk, typeof encodingOrCb === 'string' ? encodingOrCb : undefined);
      }
      return origEnd(chunk, encodingOrCb, cb);
    }) as typeof res.end;

    res.once('finish', () => {
      const tenantId = opts.resolveTenantId(req);
      if (!tenantId || !isValidTenantId(tenantId)) return;

      const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
      const { body: requestBody, truncated: requestTruncated } = reconstructRequestBody(
        req as TrafficAugmentedReq,
      );
      const responseHeaders = normalizeHeadersRecord(res.getHeaders() as Record<string, any>);
      const contentType = responseHeaders['content-type'] ?? '';
      const status = res.statusCode;
      const statusText = res.statusMessage || STATUS_CODES[status] || '';

      const responseBody = isBinaryContentType(contentType)
        ? `[binary content: ${contentType}, ${totalResponseBytes} bytes]`
        : Buffer.concat(chunks).toString('utf8');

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
