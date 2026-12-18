import {
  formatRawHttpRequest,
  formatRawHttpResponse,
  parseRawHttpRequest,
} from '../../lib/decoder';
import type { LabProxyMethod, LabTrafficEntry } from '../../lib/types';

export type LeftTab = 'history' | 'repeater' | 'decoder' | 'brief';
export type LayoutMode = 'split' | 'bottom' | 'tools' | 'app';
export type MobilePane = 'target' | 'tools' | 'brief';
export type RepeaterEditorMode = 'raw' | 'form';
export type RequestSubTab = 'headers' | 'body';
export type ResponseViewMode = 'raw' | 'pretty' | 'headers' | 'html' | 'diff';
export type InspectorLayout = 'split' | 'request' | 'response';
export type InspectorReqTab = 'raw' | 'headers';
export type InspectorResTab = 'raw' | 'pretty' | 'headers';
export type HistorySourceFilter = 'all' | 'target' | 'repeater';
export type CompanionTarget = 'app' | 'mail' | 'sandbox' | 'webhooks';
export type TrafficStreamMode = 'sse' | 'polling' | 'paused';

export interface HeaderRow {
  id: string;
  key: string;
  value: string;
}

export interface HistoryEntry {
  key: string;
  seq: number;
  ts: number;
  source: 'target' | 'repeater';
  method: LabProxyMethod;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody: string;
  rawRequest: string;
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  truncated: boolean;
  contentType: string;
  responseHeaders: Record<string, string>;
  responseBody: string;
  rawResponse: string;
}

export interface FlagBannerState {
  kind: 'ok' | 'err';
  text: string;
  linkHref?: string;
  linkLabel?: string;
  external?: boolean;
}

export interface RangeSweepResult {
  payload: string;
  status: number;
  statusText: string;
  length: number;
  durationMs: number;
  detectedFlag: string | null;
  entry: HistoryEntry;
}

export const MAX_RANGE_REQUESTS = 20;
export const RANGE_PACING_MS = 100;

export const HTTP_METHODS: readonly LabProxyMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

export const HEADER_PRESETS: ReadonlyArray<{ label: string; key: string; value: string }> = [
  { label: '+ Origin', key: 'Origin', value: 'https://attacker.example' },
  { label: '+ Authorization', key: 'Authorization', value: 'Bearer <token>' },
  { label: '+ X-Forwarded-For', key: 'X-Forwarded-For', value: '127.0.0.1' },
  { label: '+ Content-Type: JSON', key: 'Content-Type', value: 'application/json' },
  {
    label: '+ Content-Type: Form',
    key: 'Content-Type',
    value: 'application/x-www-form-urlencoded',
  },
];

export const COMPANION_TARGETS: ReadonlyArray<{
  key: CompanionTarget;
  label: string;
  title: string;
  relPath: string;
}> = [
  { key: 'app', label: 'Target', title: 'Target App', relPath: '/' },
  { key: 'mail', label: 'Mail', title: 'Email Client', relPath: '/mail' },
  { key: 'sandbox', label: 'Sandbox', title: 'Response Sandbox', relPath: '/sandbox' },
  { key: 'webhooks', label: 'Webhooks', title: 'Webhook Inspector', relPath: '/webhooks' },
];

export const QUICK_REPEATER_PATHS = ['/', '/api/products', '/account', '/orders', '/api/status'];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function normalizeMethod(raw: string): LabProxyMethod {
  const upper = raw.toUpperCase() as LabProxyMethod;
  return HTTP_METHODS.includes(upper) ? upper : 'GET';
}

export function trafficToHistoryEntry(e: LabTrafficEntry): HistoryEntry {
  const method = normalizeMethod(e.method);
  return {
    key: `srv-${e.id}`,
    seq: e.id,
    ts: e.ts,
    source: e.source === 'repeater' ? 'repeater' : 'target',
    method,
    path: e.path,
    requestHeaders: e.requestHeaders ?? {},
    requestBody: e.requestBody ?? '',
    rawRequest:
      e.rawRequest ||
      formatRawHttpRequest(method, e.path, e.requestHeaders ?? {}, e.requestBody ?? ''),
    status: e.status,
    statusText: e.statusText ?? '',
    durationMs: e.durationMs,
    sizeBytes: e.responseLength,
    truncated: Boolean(e.responseTruncated),
    contentType: e.contentType ?? '',
    responseHeaders: e.responseHeaders ?? {},
    responseBody: e.responseBody ?? '',
    rawResponse:
      e.rawResponse ||
      formatRawHttpResponse(
        e.status,
        e.statusText ?? '',
        e.responseHeaders ?? {},
        e.responseBody ?? '',
      ),
  };
}

export function formatPrettyBody(body: string, contentType: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  if (
    contentType.toLowerCase().includes('json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[')
  ) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return body;
    }
  }
  return body;
}

export function normalizeLoopbackForIframe(rawUrl: string): string {
  if (typeof window === 'undefined') return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const parentHost = window.location.hostname;
    if (parentHost === 'localhost' && parsed.hostname === '127.0.0.1') {
      parsed.hostname = 'localhost';
      return parsed.toString();
    }
    if (parentHost === '127.0.0.1' && parsed.hostname === 'localhost') {
      parsed.hostname = '127.0.0.1';
      return parsed.toString();
    }
  } catch {
    return rawUrl;
  }
  return rawUrl;
}

export function extractLabBaseFromLaunchUrl(launchUrl: string): string | null {
  try {
    const parsed = new URL(launchUrl);
    const cleanPath = parsed.pathname.replace(/\/enter\/?$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

/**
 * Strictly sanitize a user-entered Target App address bar path to a safe relative path starting with "/".
 * Rejects absolute schemes (`http:`, `https:`, `javascript:`, `data:`), protocol-relative (`//`),
 * control characters, backslashes, and pathname directory traversal (`..`).
 */
export function sanitizeTargetNavigationPath(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return '/';
  if (/[\r\n\0\\]/.test(trimmed)) return null;
  if (/^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/.test(trimmed)) return null;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (normalized.startsWith('//')) return null;
  if (/^\/[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(normalized)) return null;
  const hashIdx = normalized.indexOf('#');
  const withoutHash = hashIdx >= 0 ? normalized.slice(0, hashIdx) : normalized;
  const qIdx = withoutHash.indexOf('?');
  const pathnamePart = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  if (/\s/.test(pathnamePart)) return null;
  let decodedPath = pathnamePart;
  try {
    decodedPath = decodeURIComponent(pathnamePart);
  } catch {
    // keep raw pathnamePart if malformed percent-encoding
  }
  if (
    pathnamePart.split('/').some((seg) => seg === '..') ||
    decodedPath.split('/').some((seg) => seg === '..') ||
    decodedPath.includes('\\')
  ) {
    return null;
  }
  return normalized;
}

export function deduplicateCookieList(
  cookies: ReadonlyArray<{ name: string; value: string }>,
): Array<{ name: string; value: string }> {
  const map = new Map<string, string>();
  for (const c of cookies) {
    const name = c.name.trim();
    const val = c.value.trim();
    if (!name || !val || val === '[REDACTED]') continue;
    map.set(name, val);
  }
  return [...map.entries()].map(([name, value]) => ({ name, value }));
}

export function cookieListToRecord(
  cookies: ReadonlyArray<{ name: string; value: string }>,
): Record<string, string> {
  const record: Record<string, string> = {};
  for (const c of deduplicateCookieList(cookies)) {
    record[c.name] = c.value;
  }
  return record;
}

const SKIP_PREVIEW_URL_RE = /^(?:https?:|data:|mailto:|javascript:|tel:|blob:|#|\/\/)/i;

function resolvePreviewUrl(rawUrl: string, normalizedBase: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || SKIP_PREVIEW_URL_RE.test(trimmed)) return null;
  try {
    const decoded = trimmed.replace(/&amp;/gi, '&');
    return new URL(decoded, normalizedBase).toString();
  } catch {
    return null;
  }
}

function escapeAttrValue(value: string, quote: '"' | "'"): string {
  const escapedAmp = value.replace(/&/g, '&amp;');
  return quote === '"' ? escapedAmp.replace(/"/g, '&quot;') : escapedAmp.replace(/'/g, '&#39;');
}

/**
 * Strip any `<base>` tags and rewrite relative HTML (`href`, `src`, `action`) and CSS `url(...)`
 * references against `labBaseUrl` using the standard URL resolver so sandboxed `srcDoc` previews
 * load lab stylesheets/assets without violating `base-uri 'self'` CSP headers.
 */
export function rewritePreviewHtmlUrls(html: string, labBaseUrl: string): string {
  const withoutBase = html.replace(/<base\b[^>]*>/gi, '');
  let normalizedBase: string;
  try {
    const parsed = new URL(labBaseUrl);
    if (!parsed.pathname.endsWith('/')) {
      parsed.pathname = `${parsed.pathname}/`;
    }
    normalizedBase = parsed.toString();
  } catch {
    return withoutBase;
  }

  const withRewrittenAttrs = withoutBase.replace(
    /(^|[\s<])(href|src|action)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
    (
      match,
      prefix: string,
      attr: string,
      eq: string,
      dq: string | undefined,
      sq: string | undefined,
      uq: string | undefined,
    ) => {
      const rawVal = dq ?? sq ?? uq ?? '';
      const resolved = resolvePreviewUrl(rawVal, normalizedBase);
      if (!resolved) return match;
      if (dq !== undefined) {
        return `${prefix}${attr}${eq}"${escapeAttrValue(resolved, '"')}"`;
      }
      if (sq !== undefined) {
        return `${prefix}${attr}${eq}'${escapeAttrValue(resolved, "'")}'`;
      }
      return `${prefix}${attr}${eq}"${escapeAttrValue(resolved, '"')}"`;
    },
  );

  return withRewrittenAttrs.replace(
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']+))\s*\)/gi,
    (match, dq: string | undefined, sq: string | undefined, uq: string | undefined) => {
      const rawVal = dq ?? sq ?? uq ?? '';
      const resolved = resolvePreviewUrl(rawVal, normalizedBase);
      if (!resolved) return match;
      if (dq !== undefined) return `url("${resolved.replace(/"/g, '\\"')}")`;
      if (sq !== undefined) return `url('${resolved.replace(/'/g, "\\'")}')`;
      return `url(${resolved})`;
    },
  );
}

export function buildSandboxedHtmlPreview(html: string, launchUrl: string | null): string {
  const base = launchUrl ? extractLabBaseFromLaunchUrl(launchUrl) : null;
  const rewrittenHtml = base
    ? rewritePreviewHtmlUrls(html, base)
    : html.replace(/<base\b[^>]*>/gi, '');
  const styleTag =
    '<style>.academy-bar, .academy-drawer, .academy-backdrop, .drawer-backdrop, .solved-banner:not(.show) { display: none !important; } html, body { margin: 0 !important; padding: 0 0 40px 0 !important; height: auto !important; overflow-y: auto !important; }</style>';
  if (/<head(\s[^>]*)?>/i.test(rewrittenHtml)) {
    return rewrittenHtml.replace(/<head(\s[^>]*)?>/i, (m) => `${m}${styleTag}`);
  }
  return `${styleTag}${rewrittenHtml}`;
}

export function rowsToHeaderMap(rows: HeaderRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of rows) {
    const k = row.key.trim();
    if (k && /^[A-Za-z0-9-]+$/.test(k)) {
      out[k] = row.value;
    }
  }
  return out;
}

export function headerMapToRows(map: Record<string, string>): HeaderRow[] {
  const entries = Object.entries(map);
  if (entries.length === 0) {
    return [{ id: 'hdr-0', key: 'Accept', value: 'application/json, text/html' }];
  }
  return entries.map(([key, value], idx) => ({ id: `hdr-${idx}-${key}`, key, value }));
}

export type TargetTrafficCookieEntry = Pick<
  HistoryEntry,
  'source' | 'requestHeaders' | 'responseHeaders'
> & {
  seq?: number;
  id?: number;
  ts?: number;
};

export function parseCookieHeader(rawCookieHeader: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!rawCookieHeader) return cookies;
  for (const part of rawCookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!name || val === '[REDACTED]') continue;
    cookies[name] = val;
  }
  return cookies;
}

export function formatCookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .filter(([k, v]) => k.trim().length > 0 && v.length > 0 && v !== '[REDACTED]')
    .map(([k, v]) => `${k.trim()}=${v}`)
    .join('; ');
}

export function extractCookieHeaderFromMap(headers: Record<string, string>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'cookie' && v.trim()) {
      parts.push(v.trim());
    }
  }
  return parts.join('; ');
}

export function upsertCookieInHeaderMap(
  headers: Record<string, string>,
  cookieHeaderValue: string,
): Record<string, string> {
  const next: Record<string, string> = {};
  let replaced = false;
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'cookie') {
      if (!replaced && cookieHeaderValue) {
        next.Cookie = cookieHeaderValue;
        replaced = true;
      }
    } else {
      next[k] = v;
    }
  }
  if (!replaced && cookieHeaderValue) {
    next.Cookie = cookieHeaderValue;
  }
  return next;
}

/**
 * Walk `source === 'target'` entries in chronological order (oldest -> newest), merging both
 * `Cookie` request headers and non-expired `Set-Cookie` response headers (`Max-Age=0` or epoch
 * `Expires` deletes a cookie; otherwise latest value wins).
 */
export function extractLatestTargetCookies(
  history: ReadonlyArray<TargetTrafficCookieEntry>,
): Record<string, string> {
  const targetEntries = history
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => entry.source === 'target')
    .sort((a, b) => {
      const seqA = a.entry.seq ?? a.entry.id ?? a.idx;
      const seqB = b.entry.seq ?? b.entry.id ?? b.idx;
      if (seqA !== seqB) return seqA - seqB;
      const tsA = a.entry.ts ?? 0;
      const tsB = b.entry.ts ?? 0;
      if (tsA !== tsB) return tsA - tsB;
      return a.idx - b.idx;
    });

  const cookies: Record<string, string> = {};
  for (const { entry } of targetEntries) {
    // 1) Merge Cookie request header
    for (const [k, v] of Object.entries(entry.requestHeaders ?? {})) {
      if (k.toLowerCase() !== 'cookie' || !v) continue;
      for (const [cName, cVal] of Object.entries(parseCookieHeader(v))) {
        cookies[cName] = cVal;
      }
    }
    // 2) Merge Set-Cookie response headers (latest value wins; Max-Age<=0 or empty deletes)
    for (const [k, v] of Object.entries(entry.responseHeaders ?? {})) {
      if (k.toLowerCase() !== 'set-cookie' || !v) continue;
      for (const line of v.split(/\r?\n/)) {
        const parts = line
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length === 0) continue;
        const pair = parts[0]!;
        const eqIdx = pair.indexOf('=');
        if (eqIdx <= 0) continue;
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (!name) continue;
        const expired = parts.slice(1).some((attr) => {
          const low = attr.toLowerCase();
          if (low.startsWith('max-age=')) {
            const n = Number(low.slice('max-age='.length));
            return Number.isFinite(n) && n <= 0;
          }
          if (low.startsWith('expires=')) {
            const expMs = Date.parse(attr.slice('expires='.length).trim());
            return Number.isFinite(expMs) && expMs <= Date.UTC(1970, 0, 2);
          }
          return false;
        });
        if (expired || val === '') {
          delete cookies[name];
        } else if (val !== '[REDACTED]') {
          cookies[name] = val;
        }
      }
    }
  }
  return cookies;
}

export function extractCookieNamesFromHeader(rawCookieHeader: string): string[] {
  if (!rawCookieHeader) return [];
  const names: string[] = [];
  for (const part of rawCookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    const name = (eqIdx >= 0 ? trimmed.slice(0, eqIdx) : trimmed).trim();
    if (name) names.push(name);
  }
  return names;
}

/**
 * Extract non-expired cookie names from a raw `Set-Cookie` header string
 * (multiple `Set-Cookie` lines may be joined by `\n`).
 */
export function extractCookieNamesFromSetCookieHeader(rawSetCookie: string): string[] {
  if (!rawSetCookie) return [];
  const names: string[] = [];
  for (const line of rawSetCookie.split(/\r?\n/)) {
    const parts = line
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) continue;
    const pair = parts[0]!;
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    const expired = parts.slice(1).some((attr) => {
      const low = attr.toLowerCase();
      if (low.startsWith('max-age=')) {
        const n = Number(low.slice('max-age='.length));
        return Number.isFinite(n) && n <= 0;
      }
      return false;
    });
    if (name && !expired && val !== '') {
      names.push(name);
    }
  }
  return names;
}

/**
 * Compute accurate active cookie list by merging:
 * 1) The server-side Repeater cookie jar (`activeCookies`)
 * 2) Any `Cookie:` header currently present in the active Repeater request (Raw or Form mode)
 * 3) Live cookies observed across captured `target` traffic entries via `extractLatestTargetCookies`
 *    so the badge shows live session cookies immediately before the first Repeater send.
 */
export function getEffectiveCookieNames(opts: {
  activeCookies: Array<{ name: string; value: string }>;
  repeaterMode: RepeaterEditorMode;
  rawRequestText: string;
  headerRows: HeaderRow[];
  history?: HistoryEntry[];
}): string[] {
  const names = new Set<string>();
  for (const c of opts.activeCookies) {
    if (c.name.trim()) names.add(c.name.trim());
  }

  let cookieHeaderValue = '';
  if (opts.repeaterMode === 'raw') {
    const parsed = parseRawHttpRequest(opts.rawRequestText);
    if (!parsed.error) {
      for (const [k, v] of Object.entries(parsed.headers)) {
        if (k.toLowerCase() === 'cookie' && v) {
          cookieHeaderValue = cookieHeaderValue ? `${cookieHeaderValue}; ${v}` : v;
        }
      }
    } else {
      const m = /^cookie\s*:\s*(.+)$/im.exec(opts.rawRequestText);
      if (m?.[1]) cookieHeaderValue = m[1].trim();
    }
  } else {
    for (const row of opts.headerRows) {
      if (row.key.trim().toLowerCase() === 'cookie' && row.value.trim()) {
        cookieHeaderValue = cookieHeaderValue
          ? `${cookieHeaderValue}; ${row.value.trim()}`
          : row.value.trim();
      }
    }
  }

  for (const name of extractCookieNamesFromHeader(cookieHeaderValue)) {
    names.add(name);
  }

  if (opts.history && opts.history.length > 0) {
    for (const name of Object.keys(extractLatestTargetCookies(opts.history))) {
      names.add(name);
    }
  }

  return [...names];
}

export interface ParsedRangePlaceholder {
  token: string;
  start: number;
  end: number;
  values: string[];
  error?: string;
}

/**
 * Parse an educational Intruder-Lite numeric range marker `§start-end§` inside a request template.
 * Strictly caps sweeps at MAX_RANGE_REQUESTS (20) to keep lab testing fast and safe.
 */
export function parseRangePlaceholder(template: string): ParsedRangePlaceholder | null {
  const match = /§(\d{1,6})-(\d{1,6})§/.exec(template);
  if (!match) return null;
  const start = Number.parseInt(match[1], 10);
  const end = Number.parseInt(match[2], 10);
  const step = start <= end ? 1 : -1;
  const count = Math.abs(end - start) + 1;
  if (count > MAX_RANGE_REQUESTS) {
    return {
      token: match[0],
      start,
      end,
      values: [],
      error: `Range ${match[0]} has ${count} requests, exceeding the educational limit of ${MAX_RANGE_REQUESTS}. Narrow the range (e.g. §${start}-${start + MAX_RANGE_REQUESTS - 1}§).`,
    };
  }
  const values: string[] = [];
  for (let i = 0; i < count; i++) {
    values.push(String(start + i * step));
  }
  return { token: match[0], start, end, values };
}
