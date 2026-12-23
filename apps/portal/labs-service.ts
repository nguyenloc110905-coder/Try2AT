import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Response } from 'express';
import {
  detectCrossLabFlag,
  detectCrossUserFlag,
  examStageAlias,
  flagFor,
  flagIndexHash,
  isValidFlagFormat,
  labSecret,
  normalizeFlag,
  redactSecrets,
  sign,
  verifyFlag,
} from '../../core/crypto.ts';
import {
  createDistributedCache,
  repeaterCookieJarKey,
  withDistributedLock,
  type DistributedCache,
} from '../../core/distributed-cache.ts';
import {
  DEFAULT_HINT_THRESHOLDS,
  type HintThresholds,
  type Progress,
  conditions,
  emptyProgress,
  noteIsValid,
  parseHints,
  touch,
  unlockReason,
  unlockedLevel,
  validateNote,
} from '../../core/hints.ts';
import {
  detectIdenticalWrongSequence,
  evaluateSolveVelocity,
  evaluateSubmissionBurst,
  recordReviewSignal,
} from './anti-cheat.ts';
import {
  INTERNAL_HTTP_POLICY,
  type ActivityPingResponse,
  type CapstoneStepResponse,
  type InstanceLifecycleState,
  type InstanceStateRequest,
  type InstanceStateResponse,
} from '../../core/internal-contract.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { fillLabHost } from '../../core/lab-host.ts';
import type { LabSpec } from '@try2at/lab-contract';
import type { PortalStore, ProgressEntry, User } from '../../core/store.ts';
import { buildOutboundTraceHeaders, startSpan } from '../../core/telemetry.ts';
import {
  isSensitivePlatformCookieName,
  redactSetCookieValue,
  sanitizeRawHttpMessage,
  sanitizeTrafficHeaders,
} from '../lab-shop/traffic.ts';
import type { Config } from './config.ts';
import { assertPlan, requirePlan } from './entitlements.ts';
import { HttpError, checkRateLimit } from './http.ts';
import { difficultyForLab } from './ranking.ts';
import { scrubFlagTokens } from './routes/community.ts';

const LEVEL_TITLES = [
  'Background theory',
  'Area to inspect',
  'Guiding question',
  'Technique & reference',
  'Solution',
];

/**
 * Determine whether a lab requires a Pro (or higher) subscription plan.
 * Every lab is free: Pro only sells extra tooling (Intruder-Lite, certificates, ...).
 */
export function labRequiresPro(
  _l: Pick<LabSpec, 'id' | 'mode' | 'tags' | 'class'> & { difficulty?: LabSpec['difficulty'] },
): boolean {
  return false;
}

/** Sắp xếp lab theo chương tăng dần, guided trước capstone, rồi theo order và id. */
export function sortLabs<T extends Pick<LabSpec, 'id' | 'chapter' | 'mode'> & { order?: number }>(
  labs: ReadonlyArray<T>,
): T[] {
  return [...labs].sort(
    (a, b) =>
      a.chapter - b.chapter ||
      (a.mode === b.mode ? 0 : a.mode === 'guided' ? -1 : 1) ||
      (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * Tính trạng thái khoá cho từng lab:
 * - Lab ở chương sau bị khoá tới khi qua hết các capstone của chương trước.
 * - Lab có khai báo `prerequisites` bị khoá tới khi qua hết các bài tiên quyết đang hiển thị.
 */
export function computeLabLocks(
  labs: ReadonlyArray<Pick<LabSpec, 'id' | 'chapter' | 'mode'> & { prerequisites?: string[] }>,
  solvedIds: ReadonlySet<string>,
): Map<string, boolean> {
  const chapters = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
  const visibleIds = new Set(labs.map((l) => l.id));
  const locks = new Map<string, boolean>();
  let chapterUnlocked = true;
  for (const ch of chapters) {
    const inChapter = labs.filter((l) => l.chapter === ch);
    for (const l of inChapter) {
      const prereqs = (l.prerequisites ?? []).filter((pid) => visibleIds.has(pid));
      const prereqsMet = prereqs.every((pid) => solvedIds.has(pid));
      locks.set(l.id, !chapterUnlocked || !prereqsMet);
    }
    const capstones = inChapter.filter((l) => l.mode === 'capstone');
    if (capstones.length > 0) {
      chapterUnlocked = chapterUnlocked && capstones.every((l) => solvedIds.has(l.id));
    }
  }
  return locks;
}

/**
 * Compute an accurate human-readable lock explanation for a gated lab or capstone:
 * - Earlier chapter capstone gate -> "Complete Chapter 1 Capstone to unlock Chapter N labs"
 * - Capstone with guided prerequisites -> "Complete all Chapter N guided labs to unlock this Capstone assessment"
 */
export function computeLabLockReason(
  target: Pick<LabSpec, 'id' | 'chapter' | 'mode'> & { prerequisites?: string[] },
  labs: ReadonlyArray<Pick<LabSpec, 'id' | 'chapter' | 'mode'> & { prerequisites?: string[] }>,
  solvedIds: ReadonlySet<string>,
): string | null {
  const visibleIds = new Set(labs.map((l) => l.id));
  const missingCapstones = labs.filter(
    (l) => l.mode === 'capstone' && l.chapter < target.chapter && !solvedIds.has(l.id),
  );
  if (missingCapstones.length > 0) {
    const chapters = [...new Set(missingCapstones.map((c) => c.chapter))].sort((a, b) => a - b);
    if (chapters.length === 1) {
      return `Complete Chapter ${chapters[0]} Capstone to unlock Chapter ${target.chapter} labs`;
    }
    return `Complete Chapters ${chapters.join(', ')} Capstones to unlock Chapter ${target.chapter} labs`;
  }

  const missingPrereqs = (target.prerequisites ?? []).filter(
    (pid) => visibleIds.has(pid) && !solvedIds.has(pid),
  );
  if (missingPrereqs.length > 0) {
    if (target.mode === 'capstone') {
      return `Complete all Chapter ${target.chapter} guided labs to unlock this Capstone assessment`;
    }
    return `Complete prerequisite labs to unlock this lab (${missingPrereqs.length} remaining)`;
  }

  return null;
}

export interface StoredInstanceState {
  instanceId: string;
  uid: string;
  labId: string;
  state: InstanceLifecycleState;
  url?: string;
  expiresAt?: number;
  errorMessage?: string;
  updatedAt: number;
}

export interface MaintenanceState {
  enabled: boolean;
  message: string;
  eta: string | null;
  updatedAt: number | null;
  updatedBy: string | null;
}

export interface LabFeedbackItem {
  id: string;
  uid: string;
  labId: string;
  category: 'clarity' | 'bug' | 'difficulty' | 'other';
  rating?: number;
  message: string;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: number;
  resolutionNote?: string;
  createdAt: number;
}

export interface VerifierCheckRecord {
  ok: boolean;
  at: string;
  err?: string | null;
  failedStep?: string | null;
  durationMs: number;
  steps?: { intended: 'pass' | 'fail' | 'unknown'; negative: 'pass' | 'fail' | 'unknown' };
}

export type ProxyHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface LabProxyRequestInput {
  method?: ProxyHttpMethod;
  path?: string;
  headers?: Record<string, string>;
  body?: string;
  rawRequest?: string;
  callerCookies?: Record<string, string>;
  resetCookies?: boolean;
  intruderLite?: boolean;
  batch?: boolean;
}

export interface LabTrafficEntry {
  id: number;
  ts: number;
  method: string;
  path: string;
  httpVersion: string;
  source: 'target' | 'repeater';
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

export interface LabTrafficResponse {
  ok: true;
  labId: string;
  entries: LabTrafficEntry[];
  latestId: number;
}

export interface LabProxyResponseResult {
  ok: true;
  request: {
    method: ProxyHttpMethod;
    path: string;
    headers: Record<string, string>;
    body: string;
    rawRequest: string;
  };
  response: {
    status: number;
    statusText: string;
    durationMs: number;
    headers: Record<string, string>;
    setCookies: string[];
    body: string;
    sizeBytes: number;
    responseLength: number;
    truncated: boolean;
    contentType: string;
    rawResponse: string;
  };
  rawRequest: string;
  rawResponse: string;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  status: number;
  statusText: string;
  body: string;
  durationMs: number;
  responseLength: number;
  cookies: Array<{ name: string; value: string }>;
}

const MAX_PROXY_BYTES = 64 * 1024;
const PROXY_TIMEOUT_MS = 8_000;
const TRAFFIC_TIMEOUT_MS = 4_000;
const ALLOWED_PROXY_METHODS = new Set<ProxyHttpMethod>([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);
const BLOCKED_PROXY_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-length',
  'te',
  'trailer',
  'upgrade',
  'proxy-authorization',
  'proxy-connection',
  'x-internal-key',
  'x-internal-service',
  'x-lab-auth',
  'x-tenant-id',
  'x-try2at-source',
]);

function parseRawHttpRequestForProxy(raw: string): {
  method: ProxyHttpMethod;
  path: string;
  headers: Record<string, string>;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, '\n');
  const trimmedStart = normalized.replace(/^\n+/, '');
  if (!trimmedStart.trim()) {
    throw new HttpError(400, 'Raw HTTP request cannot be empty.', 'invalid_raw_http');
  }

  const splitIdx = trimmedStart.indexOf('\n\n');
  const headSection = splitIdx >= 0 ? trimmedStart.slice(0, splitIdx) : trimmedStart;
  const body = splitIdx >= 0 ? trimmedStart.slice(splitIdx + 2) : '';

  const lines = headSection.split('\n');
  const requestLine = (lines[0] ?? '').trim();
  const match = /^([A-Za-z]+)\s+(\S+)(?:\s+HTTP\/\d(?:\.\d)?)?$/i.exec(requestLine);
  if (!match) {
    throw new HttpError(
      400,
      'Invalid HTTP request line. Expected format: "GET /path HTTP/1.1".',
      'invalid_raw_http',
    );
  }

  const method = match[1].toUpperCase() as ProxyHttpMethod;
  if (!ALLOWED_PROXY_METHODS.has(method)) {
    throw new HttpError(
      400,
      `HTTP method "${match[1]}" is not supported by the Repeater proxy.`,
      'invalid_raw_http',
    );
  }
  const path = match[2];

  const headers: Record<string, string> = {};
  let headerCount = 0;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) {
      throw new HttpError(
        400,
        `Malformed HTTP header line: "${line.slice(0, 80)}". Expected "Name: Value".`,
        'invalid_raw_http',
      );
    }
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    if (!/^[A-Za-z0-9-]+$/.test(key) || key.length > 64) {
      throw new HttpError(400, `Invalid HTTP header name "${key}".`, 'invalid_proxy_header');
    }
    if (val.length > 4096) {
      throw new HttpError(
        400,
        `HTTP header "${key}" exceeds 4096 characters.`,
        'invalid_proxy_header',
      );
    }
    headerCount += 1;
    if (headerCount > 40) {
      throw new HttpError(400, 'Maximum 40 request headers allowed.', 'invalid_proxy_header');
    }
    if (key.toLowerCase() === 'cookie') {
      const existingKey = Object.keys(headers).find((k) => k.toLowerCase() === 'cookie');
      if (existingKey) {
        headers[existingKey] = `${headers[existingKey]}; ${val}`;
      } else {
        headers[key] = val;
      }
    } else {
      headers[key] = val;
    }
  }

  return { method, path, headers, body };
}

function formatProxyRawRequest(
  method: string,
  path: string,
  headers: Record<string, string>,
  body: string,
): string {
  const lines = [`${method.toUpperCase()} ${path} HTTP/1.1`];
  for (const [k, v] of Object.entries(headers)) {
    lines.push(`${k}: ${v}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n${body}`;
}

function formatProxyRawResponse(
  status: number,
  statusText: string,
  headers: Record<string, string>,
  setCookies: string[],
  body: string,
): string {
  const statusLine = statusText ? `HTTP/1.1 ${status} ${statusText}` : `HTTP/1.1 ${status}`;
  const lines = [statusLine];
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'set-cookie') continue;
    lines.push(`${k}: ${v}`);
  }
  for (const sc of setCookies) {
    lines.push(`set-cookie: ${sc}`);
  }
  return `${lines.join('\r\n')}\r\n\r\n${body}`;
}

function extractSetCookies(headers: Headers): string[] {
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

function applySetCookiesToJar(jar: Map<string, string>, setCookies: string[]): void {
  for (const raw of setCookies) {
    const parts = raw.split(';').map((p) => p.trim());
    const pair = parts[0] ?? '';
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name || isSensitivePlatformCookieName(name)) continue;
    const attrs = parts.slice(1).map((a) => a.toLowerCase());
    const expired = attrs.some((a) => {
      if (a.startsWith('max-age=')) {
        const n = Number(a.slice('max-age='.length));
        return Number.isFinite(n) && n <= 0;
      }
      return false;
    });
    if (expired || value === '') {
      jar.delete(name);
    } else {
      jar.set(name, value);
    }
  }
}

function hasControlOrBackslash(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

export function validateAndBuildLabTargetUrl(
  labBaseUrl: string,
  rawPath: string,
): { targetUrl: URL; normalizedPath: string } {
  if (typeof rawPath !== 'string' || rawPath.length === 0 || rawPath.length > 2048) {
    throw new HttpError(400, 'Invalid proxy path length.', 'invalid_proxy_path');
  }
  if (hasControlOrBackslash(rawPath)) {
    throw new HttpError(
      400,
      'Proxy path contains forbidden control characters or backslashes.',
      'invalid_proxy_path',
    );
  }
  if (!rawPath.startsWith('/')) {
    throw new HttpError(
      400,
      'Proxy path must be a relative path starting with "/" (absolute URLs are not allowed).',
      'invalid_proxy_path',
    );
  }
  if (rawPath.startsWith('//')) {
    throw new HttpError(
      400,
      'Protocol-relative paths ("//") are not allowed in lab proxy requests.',
      'invalid_proxy_path',
    );
  }

  const hashIdx = rawPath.indexOf('#');
  const withoutHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath;
  const qIdx = withoutHash.indexOf('?');
  const rawPathname = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const rawQuery = qIdx >= 0 ? withoutHash.slice(qIdx) : '';

  if (/\s/.test(rawPathname)) {
    throw new HttpError(400, 'Proxy pathname must not contain whitespace.', 'invalid_proxy_path');
  }

  // Detect raw or percent-encoded path traversal ("..", "%2e%2e", "%5c")
  let decodedCheck = rawPathname;
  for (let round = 0; round < 2; round++) {
    if (decodedCheck.includes('\\') || decodedCheck.startsWith('//')) {
      throw new HttpError(
        400,
        'Proxy path traversal or scheme-relative path rejected.',
        'invalid_proxy_path',
      );
    }
    const segs = decodedCheck.split('/');
    if (segs.some((s) => s === '..')) {
      throw new HttpError(
        400,
        'Directory traversal ("..") is not allowed in proxy paths.',
        'invalid_proxy_path',
      );
    }
    try {
      const next = decodeURIComponent(decodedCheck);
      if (next === decodedCheck) break;
      decodedCheck = next;
    } catch {
      // If malformed percent-encoding, explicitly reject encoded dots/backslashes
      if (/%2e/i.test(decodedCheck) || /%5c/i.test(decodedCheck)) {
        throw new HttpError(
          400,
          'Malformed encoded traversal sequence in proxy path.',
          'invalid_proxy_path',
        );
      }
      break;
    }
  }
  if (
    decodedCheck.includes('\\') ||
    decodedCheck.startsWith('//') ||
    decodedCheck.split('/').some((s) => s === '..')
  ) {
    throw new HttpError(
      400,
      'Directory traversal ("..") is not allowed in proxy paths.',
      'invalid_proxy_path',
    );
  }

  let base: URL;
  try {
    base = new URL(`${labBaseUrl.replace(/\/+$/, '')}/`);
  } catch {
    throw new HttpError(
      503,
      'Lab runtime base URL is not validly configured.',
      'runtime_unavailable',
    );
  }

  const basePathPrefix = base.pathname.replace(/\/+$/, '');
  let targetUrl: URL;
  try {
    targetUrl = new URL(`${basePathPrefix}${rawPathname}${rawQuery}`, base.origin);
  } catch {
    throw new HttpError(400, 'Invalid proxy request path.', 'invalid_proxy_path');
  }

  if (targetUrl.origin !== base.origin || targetUrl.username || targetUrl.password) {
    throw new HttpError(
      400,
      'Proxy requests must remain strictly on the lab origin.',
      'invalid_proxy_path',
    );
  }
  if (
    basePathPrefix &&
    targetUrl.pathname !== basePathPrefix &&
    !targetUrl.pathname.startsWith(`${basePathPrefix}/`)
  ) {
    throw new HttpError(
      400,
      'Proxy path escaped the assigned lab base path.',
      'invalid_proxy_path',
    );
  }

  const relativePathname = basePathPrefix
    ? targetUrl.pathname.slice(basePathPrefix.length) || '/'
    : targetUrl.pathname;
  if (relativePathname === '/api/internal' || relativePathname.startsWith('/api/internal/')) {
    throw new HttpError(
      403,
      'Internal lab endpoints cannot be accessed via the Repeater proxy.',
      'proxy_forbidden_path',
    );
  }

  return {
    targetUrl,
    normalizedPath: `${relativePathname}${targetUrl.search}`,
  };
}

async function readResponseBodyCapped(
  upstream: globalThis.Response,
  maxBytes: number,
): Promise<{ body: string; sizeBytes: number; truncated: boolean }> {
  if (!upstream.body) {
    return { body: '', sizeBytes: 0, truncated: false };
  }
  const reader = upstream.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (total + value.byteLength > maxBytes) {
        const remaining = maxBytes - total;
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          total += remaining;
        }
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const body = new TextDecoder('utf-8', { fatal: false }).decode(merged);
  return { body, sizeBytes: total, truncated };
}

export class LabsService {
  private hintHistory: { uid: string; labId: string; level: number; reason: string; ts: number }[] =
    [];
  /** Track highest recorded hint level per (uid, labId) to avoid inflating history on page reloads. */
  private recordedHintLevels = new Map<string, Set<number>>();
  private fastSolves: {
    uid: string;
    labId: string;
    elapsedMs: number;
    signalType?: string;
    ts: number;
  }[] = [];
  /** CHT-016: Empirical solve durations (ms) per lab for median-relative velocity analysis. */
  private labSolveDurations = new Map<string, number[]>();
  /** Soft velocity/burst telemetry signals for staff review dashboard. */
  private antiCheatSignals: {
    uid: string;
    labId: string;
    type: string;
    summary: string;
    ts: number;
    metadata?: Record<string, unknown>;
  }[] = [];
  /**
   * FLG-017 / FLG-027: Track ONLY participant user IDs per lab (NEVER flag values) so peer-flag
   * detection checks active participants in O(active) with zero extra DB queries before falling back.
   */
  private activeLabUids = new Map<string, Set<string>>();
  /** INT-010: Throttle state per (uid, labId) enforcing at most one accepted activity ping per 30s. */
  private activityPingLastAt = new Map<string, number>();
  /** API-054 / API-055 / INT-011 / INT-014: Server-side capstone step completions (isolated from progress). */
  private capstoneSteps = new Map<string, { steps: Set<number>; totalSteps: number }>();
  /** API-030 / API-032 / INT-019: Latest orchestrator/sandbox instance lifecycle updates per (uid, labId). */
  private instanceStates = new Map<string, StoredInstanceState>();
  /** ADM-030: Manual instructor publish/unpublish overrides per labId. */
  private publishOverrides = new Map<string, boolean>();
  /** Staff-controlled per-(uid, labId) prerequisite/capstone unlock overrides. */
  private capstoneUnlockOverrides = new Map<string, boolean>();
  /** ADM-033: On-demand refreshed verifier results per labId (merges over health.json). */
  private liveHealthChecks = new Map<string, VerifierCheckRecord>();
  /** Platform maintenance banner & mode toggle managed by staff. */
  private maintenanceState: MaintenanceState = {
    enabled: false,
    message: '',
    eta: null,
    updatedAt: null,
    updatedBy: null,
  };
  /** ADM-045 / ADM-046: Learner feedback submitted from lab pages. */
  private feedbackItems: LabFeedbackItem[] = [];
  /** Concurrency guard serializing parallel flag submissions per (uid, labId) to guarantee idempotent single solve event. */
  private submitLocks = new Map<string, Promise<unknown>>();
  /** Distributed cache & lock adapter (Upstash/Redis REST or in-process TTL fallback) for locks & Repeater cookie jars. */
  private readonly cache: DistributedCache;
  /** Short-lived in-memory cache of parsed LabSpec manifests to avoid blocking disk/YAML I/O per HTTP request. */
  private catalogCache: { specs: LabSpec[]; expiresAt: number } | null = null;
  /** Cached parsed health.json keyed by file mtime so edits on disk reflect immediately without repeated disk reads. */
  private healthFileCache: {
    mtimeMs: number | null;
    data: Record<
      string,
      {
        ok?: boolean;
        at?: string;
        err?: string | null;
        failedStep?: string | null;
        durationMs?: number;
        steps?: { intended?: string; negative?: string };
      }
    >;
  } | null = null;
  /** Zero-Hint Exam Guard callback injected by Portal app wiring. */
  private activeExamLabsResolver?: (uid: string) => Promise<ReadonlySet<string>>;
  /** Opaque Exam Stage Token (`stg_<16-hex>`) resolver injected by Portal app wiring. */
  private examStageTokenResolver?: (
    uid: string,
    token: string,
  ) =>
    | { attemptId: string; stageIndex: number; labId: string }
    | null
    | Promise<{ attemptId: string; stageIndex: number; labId: string } | null>;
  /** Memoized one-time async hydration promise for Schema v5 `platform_state`. */
  private platformStateLoaded: Promise<void> | null = null;

  constructor(
    private store: PortalStore,
    private cfg: Config,
    private catalogOverride?: () => LabSpec[],
    cache?: DistributedCache,
  ) {
    this.cache = cache ?? createDistributedCache();
    this.hydratePlatformStateSync();
  }

  private static readonly STATE_KEYS = {
    maintenance: 'maintenance_state',
    publishOverrides: 'publish_overrides',
    capstoneUnlockOverrides: 'capstone_unlock_overrides',
    capstoneSteps: 'capstone_steps',
    feedbackItems: 'feedback_items',
  } as const;

  private hydratePlatformStateSync(): void {
    const readSync = this.store.getPlatformStateSync?.bind(this.store);
    if (!readSync) return;
    const maint = readSync<MaintenanceState>(LabsService.STATE_KEYS.maintenance);
    if (maint && typeof maint.enabled === 'boolean') {
      this.maintenanceState = { ...maint };
    }
    const pub = readSync<Record<string, boolean>>(LabsService.STATE_KEYS.publishOverrides);
    if (pub && typeof pub === 'object') {
      this.publishOverrides = new Map(Object.entries(pub).map(([k, v]) => [k, Boolean(v)]));
    }
    const unlocks = readSync<Record<string, boolean>>(
      LabsService.STATE_KEYS.capstoneUnlockOverrides,
    );
    if (unlocks && typeof unlocks === 'object') {
      this.capstoneUnlockOverrides = new Map(
        Object.entries(unlocks)
          .filter(([, v]) => Boolean(v))
          .map(([k]) => [k, true]),
      );
    }
    const steps = readSync<Record<string, { steps: number[]; totalSteps: number }>>(
      LabsService.STATE_KEYS.capstoneSteps,
    );
    if (steps && typeof steps === 'object') {
      this.capstoneSteps = new Map(
        Object.entries(steps).map(([k, v]) => [
          k,
          { steps: new Set<number>(v.steps ?? []), totalSteps: v.totalSteps ?? 0 },
        ]),
      );
    }
    const fb = readSync<LabFeedbackItem[]>(LabsService.STATE_KEYS.feedbackItems);
    if (Array.isArray(fb)) {
      this.feedbackItems = fb.map((item) => ({ ...item }));
    }
  }

  private async ensurePlatformStateLoaded(): Promise<void> {
    if (this.platformStateLoaded) return this.platformStateLoaded;
    this.platformStateLoaded = (async () => {
      const [maint, pub, unlocks, steps, fb] = await Promise.all([
        this.store.getPlatformState<MaintenanceState>(LabsService.STATE_KEYS.maintenance),
        this.store.getPlatformState<Record<string, boolean>>(
          LabsService.STATE_KEYS.publishOverrides,
        ),
        this.store.getPlatformState<Record<string, boolean>>(
          LabsService.STATE_KEYS.capstoneUnlockOverrides,
        ),
        this.store.getPlatformState<Record<string, { steps: number[]; totalSteps: number }>>(
          LabsService.STATE_KEYS.capstoneSteps,
        ),
        this.store.getPlatformState<LabFeedbackItem[]>(LabsService.STATE_KEYS.feedbackItems),
      ]);
      if (maint && typeof maint.enabled === 'boolean') {
        this.maintenanceState = { ...maint };
      }
      if (pub && typeof pub === 'object') {
        this.publishOverrides = new Map(Object.entries(pub).map(([k, v]) => [k, Boolean(v)]));
      }
      if (unlocks && typeof unlocks === 'object') {
        this.capstoneUnlockOverrides = new Map(
          Object.entries(unlocks)
            .filter(([, v]) => Boolean(v))
            .map(([k]) => [k, true]),
        );
      }
      if (steps && typeof steps === 'object') {
        this.capstoneSteps = new Map(
          Object.entries(steps).map(([k, v]) => [
            k,
            { steps: new Set<number>(v.steps ?? []), totalSteps: v.totalSteps ?? 0 },
          ]),
        );
      }
      if (Array.isArray(fb)) {
        this.feedbackItems = fb.map((item) => ({ ...item }));
      }
    })().catch((err) => {
      this.platformStateLoaded = null;
      throw err;
    });
    return this.platformStateLoaded;
  }

  private serializeCapstoneSteps(): Record<string, { steps: number[]; totalSteps: number }> {
    const out: Record<string, { steps: number[]; totalSteps: number }> = {};
    for (const [k, v] of this.capstoneSteps.entries()) {
      out[k] = { steps: [...v.steps], totalSteps: v.totalSteps };
    }
    return out;
  }

  setActiveExamLabsResolver(fn: (uid: string) => Promise<ReadonlySet<string>>): void {
    this.activeExamLabsResolver = fn;
  }

  setExamStageTokenResolver(
    fn: (
      uid: string,
      token: string,
    ) =>
      | { attemptId: string; stageIndex: number; labId: string }
      | null
      | Promise<{ attemptId: string; stageIndex: number; labId: string } | null>,
  ): void {
    this.examStageTokenResolver = fn;
  }

  private async resolveLabIdForUser(
    uid: string,
    idOrToken: string,
  ): Promise<{ labId: string; opaqueToken: string | null }> {
    if (idOrToken.startsWith('stg_')) {
      const resolved = this.examStageTokenResolver
        ? await this.examStageTokenResolver(uid, idOrToken)
        : null;
      if (!resolved) {
        throw new HttpError(404, 'Active exam stage not found or expired.', 'not_found');
      }
      return { labId: resolved.labId, opaqueToken: idOrToken };
    }
    return { labId: idOrToken, opaqueToken: null };
  }

  async isLabInActiveExam(uid: string, labId: string): Promise<boolean> {
    return (await this.activeExamLabIds(uid)).has(labId);
  }

  private async activeExamLabIds(uid: string): Promise<ReadonlySet<string>> {
    return this.activeExamLabsResolver ? this.activeExamLabsResolver(uid) : new Set();
  }

  /** Chapter and prerequisite locks, or an all-open map when progression gating is off. */
  private progressionLocks(
    labs: ReadonlyArray<LabSpec>,
    solvedIds: ReadonlySet<string>,
  ): Map<string, boolean> {
    return this.cfg.labProgression
      ? computeLabLocks(labs, solvedIds)
      : new Map(labs.map((l) => [l.id, false]));
  }

  private async assertNotInActiveExam(uid: string, labId: string, resource: string): Promise<void> {
    if (await this.isLabInActiveExam(uid, labId)) {
      throw new HttpError(
        403,
        `${resource} are strictly disabled while this target is active in a timed practical certification exam.`,
        'exam_mode_no_hints',
      );
    }
  }

  /** Read health.json once per mtime change rather than re-reading disk on every lab check. */
  private readHealthFileMap(): Record<
    string,
    {
      ok?: boolean;
      at?: string;
      err?: string | null;
      failedStep?: string | null;
      durationMs?: number;
      steps?: { intended?: string; negative?: string };
    }
  > {
    if (!existsSync(this.cfg.healthFile)) {
      this.healthFileCache = { mtimeMs: null, data: {} };
      return this.healthFileCache.data;
    }
    try {
      const mtimeMs = statSync(this.cfg.healthFile).mtimeMs;
      if (this.healthFileCache && this.healthFileCache.mtimeMs === mtimeMs) {
        return this.healthFileCache.data;
      }
      const data = JSON.parse(readFileSync(this.cfg.healthFile, 'utf8')) as Record<
        string,
        {
          ok?: boolean;
          at?: string;
          err?: string | null;
          failedStep?: string | null;
          durationMs?: number;
          steps?: { intended?: string; negative?: string };
        }
      >;
      this.healthFileCache = { mtimeMs, data };
      return data;
    } catch {
      return {};
    }
  }

  /** Lab fail trong CI (hoặc chưa verify) thì ẩn; tôn trọng override của giảng viên (ADM-030). */
  private healthy(
    id: string,
    healthMap?: Record<
      string,
      {
        ok?: boolean;
        at?: string;
        err?: string | null;
        failedStep?: string | null;
        durationMs?: number;
        steps?: { intended?: string; negative?: string };
      }
    >,
  ) {
    if (this.publishOverrides.has(id)) {
      return Boolean(this.publishOverrides.get(id));
    }
    const live = this.liveHealthChecks.get(id);
    if (live) return live.ok;
    const h = (healthMap ?? this.readHealthFileMap())[id];
    return h ? !!h.ok : this.cfg.allowUnverified;
  }

  /** Raw health map combining persisted health.json with any on-demand live checks. */
  private readRawHealth(): Record<
    string,
    {
      ok?: boolean;
      at?: string;
      err?: string | null;
      failedStep?: string | null;
      durationMs?: number;
      steps?: { intended?: string; negative?: string };
    }
  > {
    const fileMap = this.readHealthFileMap();
    const merged: Record<
      string,
      {
        ok?: boolean;
        at?: string;
        err?: string | null;
        failedStep?: string | null;
        durationMs?: number;
        steps?: { intended?: string; negative?: string };
      }
    > = { ...fileMap };
    for (const [id, rec] of this.liveHealthChecks.entries()) {
      merged[id] = rec;
    }
    return merged;
  }

  /** Snapshot of verification health for admin dashboard & lab-checks UI. */
  healthSnapshot() {
    const raw = this.readRawHealth();
    const ids = this.catalogOverride ? this.catalogOverride().map((l) => l.id) : listLabIds();
    const catalogById = new Map(this.allCatalogSpecs().map((l) => [l.id, l]));
    const labs = ids.map((id) => {
      const rec = raw[id];
      let title = id;
      let chapter = 0;
      try {
        const spec = catalogById.get(id) ?? loadLab(id);
        title = spec.title;
        chapter = spec.chapter;
      } catch {
        // ignore invalid spec here; status will show unverified/fail
      }
      return {
        id,
        title,
        chapter,
        status: rec ? (rec.ok ? 'pass' : 'fail') : 'unverified',
        ok: rec ? !!rec.ok : false,
        checkedAt: rec?.at ?? null,
        error: rec?.err ?? null,
        failedStep: rec?.failedStep ?? null,
        steps: rec?.steps ?? {
          intended: rec ? (rec.ok ? 'pass' : 'fail') : 'unknown',
          negative: rec ? (rec.ok ? 'pass' : 'unknown') : 'unknown',
        },
        durationMs: rec?.durationMs ?? null,
      };
    });
    return {
      total: labs.length,
      passing: labs.filter((l) => l.status === 'pass').length,
      failing: labs.filter((l) => l.status === 'fail').length,
      unverified: labs.filter((l) => l.status === 'unverified').length,
      labs,
    };
  }

  /** Load all catalog lab specs regardless of publish/health status (for admin console). */
  allCatalogSpecs(): LabSpec[] {
    if (this.catalogOverride) return [...this.catalogOverride()];
    const now = Date.now();
    if (this.catalogCache && this.catalogCache.expiresAt > now) {
      return [...this.catalogCache.specs];
    }
    const out: LabSpec[] = [];
    for (const id of listLabIds()) {
      try {
        out.push(loadLab(id));
      } catch (e) {
        console.error(`bỏ qua lab ${id}:`, (e as Error).message);
      }
    }
    const sorted = sortLabs(out);
    // Deployed manifests never change while the process runs; re-parsing them blocks every request.
    const ttlMs = process.env.NODE_ENV === 'production' ? Number.POSITIVE_INFINITY : 2_000;
    this.catalogCache = { specs: sorted, expiresAt: now + ttlMs };
    return [...sorted];
  }

  /** All healthy/published lab specs including dedicated `examOnly: true` assessment targets. */
  allHealthy(): LabSpec[] {
    if (this.catalogOverride) {
      return this.catalogOverride().filter((l) =>
        this.publishOverrides.has(l.id) ? Boolean(this.publishOverrides.get(l.id)) : true,
      );
    }
    const healthMap = this.readHealthFileMap();
    return this.allCatalogSpecs().filter((spec) => this.healthy(spec.id, healthMap));
  }

  /** Public practice catalog specs — strictly filters out `examOnly: true` certification targets. */
  visible(): LabSpec[] {
    return this.allHealthy().filter((spec) => !spec.examOnly);
  }

  /** Alias for visible() used by catalog services (excludes exam-only targets). */
  listVisible(): LabSpec[] {
    return this.visible();
  }

  /** Dedicated healthy `examOnly: true` assessment targets reserved for timed exams. */
  listExamOnly(): LabSpec[] {
    return this.allHealthy().filter((spec) => Boolean(spec.examOnly));
  }

  /** Full healthy pool available to the certification exam engine (exam-only + practice targets). */
  listExamPool(): LabSpec[] {
    return this.allHealthy();
  }

  /** API-025: Returns 404 identically for nonexistent or unpublished/unhealthy labs. */
  get(id: string): LabSpec {
    const l = this.allHealthy().find((x) => x.id === id);
    if (!l) throw new HttpError(404, 'Lab not found.', 'not_found');
    return l;
  }

  /** Staff override to manually unlock or re-lock a gated lab/capstone for a specific learner. */
  async setCapstoneUnlockOverride(uid: string, labId: string, unlocked: boolean) {
    await this.ensurePlatformStateLoaded();
    const key = `${uid}_${labId}`;
    if (unlocked) {
      this.capstoneUnlockOverrides.set(key, true);
    } else {
      this.capstoneUnlockOverrides.delete(key);
    }
    await this.store.setPlatformState(
      LabsService.STATE_KEYS.capstoneUnlockOverrides,
      Object.fromEntries(this.capstoneUnlockOverrides),
    );
    return { uid, labId, unlocked };
  }

  /**
   * Anti-enumeration check for `examOnly` targets: returns 404 (not 403) so non-staff
   * learners cannot enumerate `ch90-exam-*` slugs outside an active exam.
   */
  async assertExamOnlyVisible(uid: string, target: LabSpec): Promise<void> {
    if (!target.examOnly) return;
    if (await this.isLabInActiveExam(uid, target.id)) return;
    const caller = await this.store.getUser(uid);
    if (caller?.role === 'staff') return;
    throw new HttpError(404, 'Lab not found.', 'not_found');
  }

  /**
   * Unified centralized lab access gate enforced across EVERY `/api/labs/:id/*` route.
   * Enforces in exact order:
   *  1. Anti-enumeration for `examOnly` targets (`404 not_found` for non-staff outside active exam).
   *  2. Chapter / Capstone prerequisite lock (`403 lab_locked`).
   *  3. Pro Plan entitlement gate (`403 pro_required` with `upgradeUrl: '/billing'`) for Practitioner,
   *     Expert, and Class B labs (bypassed for staff, active exams, or already-solved reads when `allowSolvedRead`).
   */
  async assertLabAccess(
    uid: string,
    lab: LabSpec,
    opts?: { allowSolvedRead?: boolean },
  ): Promise<void> {
    await this.ensurePlatformStateLoaded();
    const [caller, inActiveExam] = await Promise.all([
      this.store.getUser(uid),
      this.isLabInActiveExam(uid, lab.id),
    ]);
    const isStaff = caller?.role === 'staff';

    // 1. Anti-enumeration for examOnly targets (404, never 403)
    if (lab.examOnly && !isStaff && !inActiveExam) {
      throw new HttpError(404, 'Lab not found.', 'not_found');
    }

    // 2. Chapter / Capstone prerequisite lock (403 lab_locked)
    await this.assertLabUnlocked(uid, lab);

    // 3. Pro Plan entitlement gate (403 pro_required)
    if (labRequiresPro(lab) && !isStaff && !inActiveExam) {
      let allowDueToSolved = false;
      if (opts?.allowSolvedRead) {
        const prog = await this.store.getProgress(uid, lab.id);
        allowDueToSolved = Boolean(prog.solvedAt);
      }
      if (!allowDueToSolved) {
        const entitlement = await this.store.getEntitlement(uid);
        assertPlan(entitlement, 'pro', {
          userRole: caller?.role,
          errorMessage: 'Pro plan required for Practitioner and Expert labs.',
        });
      }
    }
  }

  /** API-026 / CAP-045: Returns 404 for hidden examOnly targets or 403 `lab_locked` when gated (staff/override/active-exam bypasses). */
  async assertLabUnlocked(uid: string, target: LabSpec): Promise<void> {
    await this.ensurePlatformStateLoaded();
    if (target.examOnly) {
      if (await this.isLabInActiveExam(uid, target.id)) return;
      const caller = await this.store.getUser(uid);
      if (caller?.role === 'staff') return;
      throw new HttpError(404, 'Lab not found.', 'not_found');
    }
    if (!this.cfg.labProgression) return;
    if (this.capstoneUnlockOverrides.get(`${uid}_${target.id}`)) return;
    if (await this.isLabInActiveExam(uid, target.id)) return;
    const caller = await this.store.getUser(uid);
    if (caller?.role === 'staff') return;

    const all = sortLabs(this.visible());
    const visibleIds = new Set(all.map((l) => l.id));
    const hasEarlierCapstones = all.some(
      (l) => l.mode === 'capstone' && l.chapter < target.chapter,
    );
    const activePrereqs = (target.prerequisites ?? []).filter((pid) => visibleIds.has(pid));
    if (!hasEarlierCapstones && activePrereqs.length === 0) return;

    // Batch fetch ONCE via listUserProgress(uid) — eliminates N+1 per-lab getProgress() read storm.
    const progressEntries = await this.store.listUserProgress(uid);
    const solvedIds = new Set<string>();
    for (const entry of progressEntries) {
      if (entry.progress.solvedAt) solvedIds.add(entry.labId);
    }
    const locks = computeLabLocks(all, solvedIds);
    if (locks.get(target.id)) {
      const requiredCapstones = all
        .filter((l) => l.mode === 'capstone' && l.chapter < target.chapter && !solvedIds.has(l.id))
        .map((l) => ({ id: l.id, chapter: l.chapter, title: l.title }));
      const requiredPrerequisites = activePrereqs
        .filter((pid) => !solvedIds.has(pid))
        .map((pid) => {
          const dep = all.find((x) => x.id === pid);
          return { id: pid, chapter: dep?.chapter ?? target.chapter, title: dep?.title ?? pid };
        });
      if (requiredCapstones.length > 0) {
        const chapters = [...new Set(requiredCapstones.map((c) => c.chapter))].sort(
          (a, b) => a - b,
        );
        const message =
          chapters.length === 1
            ? `Complete Chapter ${chapters[0]} Capstone to unlock Chapter ${target.chapter} labs.`
            : `Complete Chapters ${chapters.join(', ')} Capstones to unlock Chapter ${target.chapter} labs.`;
        throw new HttpError(403, message, 'lab_locked', {
          requiredCapstones,
          ...(requiredPrerequisites.length ? { requiredPrerequisites } : {}),
        });
      }
      const prereqMessage =
        target.mode === 'capstone'
          ? `Complete all Chapter ${target.chapter} guided labs to unlock this Capstone assessment (${requiredPrerequisites.length} remaining).`
          : `Complete prerequisite labs to unlock this lab (${requiredPrerequisites.length} remaining).`;
      throw new HttpError(403, prereqMessage, 'lab_locked', { requiredPrerequisites });
    }
  }

  private hintThresholds(): HintThresholds {
    return {
      ...DEFAULT_HINT_THRESHOLDS,
      ...(this.cfg.writeupUnlockDays ? { l4WriteupDays: this.cfg.writeupUnlockDays } : {}),
    };
  }

  private recordHintUnlockOnce(
    uid: string,
    labId: string,
    level: number,
    reason: string,
    ts: number,
  ) {
    const key = `${uid}_${labId}`;
    let seen = this.recordedHintLevels.get(key);
    if (!seen) {
      seen = new Set<number>();
      this.recordedHintLevels.set(key, seen);
    }
    if (!seen.has(level)) {
      seen.add(level);
      this.hintHistory.push({ uid, labId, level, reason, ts });
    }
  }

  private summary(
    l: LabSpec,
    p: Progress,
    locked = false,
    lockReason: string | null = null,
    proMeta?: { requiresPro: boolean; proLocked: boolean },
  ) {
    const requiresPro = proMeta?.requiresPro ?? labRequiresPro(l);
    const proLocked = proMeta?.proLocked ?? false;
    return {
      id: l.id,
      chapter: l.chapter,
      title: l.title,
      mode: l.mode,
      difficulty: difficultyForLab(l),
      // HNT-023: Capstone never leaks class or vulnerability tags.
      ...(l.mode === 'capstone' ? {} : { class: l.class }),
      tags: l.mode === 'capstone' ? [] : l.tags,
      solved: !!p.solvedAt,
      started: !!p.firstOpenAt,
      locked,
      lockReason: locked ? lockReason : null,
      requiresPro,
      proLocked,
    };
  }

  async list(uid: string) {
    await this.ensurePlatformStateLoaded();
    const labs = sortLabs(this.visible());
    const [caller, progressEntries, entitlement] = await Promise.all([
      this.store.getUser(uid),
      this.store.listUserProgress(uid),
      this.store.getEntitlement(uid),
    ]);
    const progressByLab = new Map(progressEntries.map((e) => [e.labId, e.progress]));
    const pairs = labs.map((l) => ({ l, p: progressByLab.get(l.id) ?? emptyProgress() }));
    const isStaff = caller?.role === 'staff';
    const hasProAccess = requirePlan(entitlement, 'pro', { userRole: caller?.role }).ok;
    const solvedIds = new Set(pairs.filter((x) => x.p.solvedAt).map((x) => x.l.id));
    const locks = this.progressionLocks(labs, solvedIds);
    return pairs.map(({ l, p }) => {
      const locked =
        isStaff || this.capstoneUnlockOverrides.get(`${uid}_${l.id}`)
          ? false
          : (locks.get(l.id) ?? false);
      const lockReason = locked ? computeLabLockReason(l, labs, solvedIds) : null;
      const requiresPro = labRequiresPro(l);
      const proLocked = requiresPro && !hasProAccess;
      return this.summary(l, p, locked, lockReason, { requiresPro, proLocked });
    });
  }

  /** Tiến độ chi tiết của chính người gọi cho mọi lab hiển thị. */
  async myProgress(uid: string) {
    await this.ensurePlatformStateLoaded();
    const labs = this.visible().sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id));
    const [caller, progressEntries, entitlement] = await Promise.all([
      this.store.getUser(uid),
      this.store.listUserProgress(uid),
      this.store.getEntitlement(uid),
    ]);
    const progressByLab = new Map(progressEntries.map((e) => [e.labId, e.progress]));
    const pairs = labs.map((l) => ({ l, p: progressByLab.get(l.id) ?? emptyProgress() }));
    const isStaff = caller?.role === 'staff';
    const hasProAccess = requirePlan(entitlement, 'pro', { userRole: caller?.role }).ok;
    const solvedIds = new Set(pairs.filter((x) => x.p.solvedAt).map((x) => x.l.id));
    const locks = this.progressionLocks(labs, solvedIds);
    const items = pairs.map(({ l, p }) => {
      const locked =
        isStaff || this.capstoneUnlockOverrides.get(`${uid}_${l.id}`)
          ? false
          : (locks.get(l.id) ?? false);
      const lockReason = locked ? computeLabLockReason(l, labs, solvedIds) : null;
      const requiresPro = labRequiresPro(l);
      const proLocked = requiresPro && !hasProAccess;
      return {
        ...this.summary(l, p, locked, lockReason, { requiresPro, proLocked }),
        activeMinutes: p.activeMinutes,
        wrongSubmits: p.wrongSubmits,
        solvedAt: p.solvedAt ?? null,
      };
    });
    return { uid, labs: items };
  }

  /** API-053: Tổng hợp tiến độ theo chương (đã giải, đang làm, còn lại). */
  async mySummary(uid: string) {
    await this.ensurePlatformStateLoaded();
    const labs = sortLabs(this.visible());
    const progressEntries = await this.store.listUserProgress(uid);
    const progressByLab = new Map(progressEntries.map((e) => [e.labId, e.progress]));
    const pairs = labs.map((l) => ({ l, p: progressByLab.get(l.id) ?? emptyProgress() }));
    const chapterNumbers = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
    const chapters = chapterNumbers.map((chapter) => {
      const inChapter = pairs.filter((x) => x.l.chapter === chapter);
      const solved = inChapter.filter((x) => Boolean(x.p.solvedAt)).length;
      const inProgress = inChapter.filter((x) => !x.p.solvedAt && Boolean(x.p.firstOpenAt)).length;
      const total = inChapter.length;
      return {
        chapter,
        total,
        solved,
        inProgress,
        remaining: total - solved - inProgress,
      };
    });
    const total = pairs.length;
    const solved = pairs.filter((x) => Boolean(x.p.solvedAt)).length;
    const inProgress = pairs.filter((x) => !x.p.solvedAt && Boolean(x.p.firstOpenAt)).length;
    return {
      uid,
      totals: {
        total,
        solved,
        inProgress,
        remaining: total - solved - inProgress,
      },
      chapters,
    };
  }

  /** Compute per-lab lock map for a user (respecting staff role, overrides, and active exams). */
  async computeLocksForUser(
    uid: string,
    visibleLabs?: LabSpec[],
    solvedIds?: ReadonlySet<string>,
  ): Promise<Map<string, boolean>> {
    await this.ensurePlatformStateLoaded();
    const ordered = sortLabs(visibleLabs ?? this.visible());
    if (!this.cfg.labProgression) return new Map(ordered.map((l) => [l.id, false]));
    const [caller, examLabIds] = await Promise.all([
      this.store.getUser(uid),
      this.activeExamLabIds(uid),
    ]);
    if (caller?.role === 'staff') {
      return new Map(ordered.map((l) => [l.id, false]));
    }
    let solved = solvedIds;
    if (!solved) {
      // Single batch query via listUserProgress(uid) — zero N+1 per-lab getProgress() calls.
      const entries = await this.store.listUserProgress(uid);
      const set = new Set<string>();
      for (const entry of entries) {
        if (entry.progress.solvedAt) set.add(entry.labId);
      }
      solved = set;
    }
    const baseLocks = this.progressionLocks(ordered, solved);
    const locks = new Map<string, boolean>();
    for (const l of ordered) {
      const hasOverride = Boolean(this.capstoneUnlockOverrides.get(`${uid}_${l.id}`));
      const isLocked = hasOverride || examLabIds.has(l.id) ? false : (baseLocks.get(l.id) ?? false);
      locks.set(l.id, isLocked);
    }
    return locks;
  }

  /** Dữ liệu cho trang chủ sau đăng nhập: tiến độ tổng, tiến độ từng chương, bài nên làm tiếp. */
  async home(uid: string) {
    await this.ensurePlatformStateLoaded();
    const labs = sortLabs(this.visible());
    const [caller, progressEntries, entitlement] = await Promise.all([
      this.store.getUser(uid),
      this.store.listUserProgress(uid),
      this.store.getEntitlement(uid),
    ]);
    const progressByLab = new Map(progressEntries.map((e) => [e.labId, e.progress]));
    const rows = labs.map((l) => ({ l, p: progressByLab.get(l.id) ?? emptyProgress() }));
    const solvedIds = new Set(rows.filter((r) => r.p.solvedAt).map((r) => r.l.id));
    const solved = solvedIds.size;
    const locks = await this.computeLocksForUser(uid, labs, solvedIds);
    const hasProAccess = requirePlan(entitlement, 'pro', { userRole: caller?.role }).ok;
    const chapters = [...new Set(labs.map((l) => l.chapter))].map((c) => ({
      chapter: c,
      total: rows.filter((r) => r.l.chapter === c).length,
      solved: rows.filter((r) => r.l.chapter === c && r.p.solvedAt).length,
    }));
    // Prioritize most recently active accessible lab (not chapter-locked and not Pro-locked).
    const open = rows.filter(
      (r) => !r.p.solvedAt && !locks.get(r.l.id) && !(labRequiresPro(r.l) && !hasProAccess),
    );
    const proLockedRemaining = rows.filter(
      (r) => !r.p.solvedAt && labRequiresPro(r.l) && !hasProAccess,
    ).length;
    const started = open
      .filter((r) => r.p.firstOpenAt)
      .sort((a, b) => (b.p.lastActivityAt ?? 0) - (a.p.lastActivityAt ?? 0));
    const pick = started[0] ?? open[0];
    return {
      stats: {
        solved,
        total: labs.length,
        activeMinutes: Math.floor(rows.reduce((n, r) => n + r.p.activeMinutes, 0)),
        wrongSubmits: rows.reduce((n, r) => n + r.p.wrongSubmits, 0),
      },
      chapters,
      next: pick
        ? {
            id: pick.l.id,
            title: pick.l.title,
            chapter: pick.l.chapter,
            tags: pick.l.mode === 'capstone' ? [] : pick.l.tags,
            inProgress: !!pick.p.firstOpenAt,
          }
        : null,
      allSolved: labs.length > 0 && solved === labs.length,
      proLockedRemaining,
    };
  }

  private resolveLabTtlMinutes(
    user: { preferences?: { defaultLabTtlMinutes?: number } } | null | undefined,
  ): number {
    const raw = user?.preferences?.defaultLabTtlMinutes;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(15, Math.min(240, Math.round(raw)));
    }
    return 60;
  }

  private isLaunchable(l: LabSpec): boolean {
    if (l.class === 'B') return Boolean(this.cfg.orchestratorUrl || this.cfg.labUrlTemplate);
    return Boolean(this.cfg.labUrlTemplate);
  }

  private resolveLabBaseUrl(l: LabSpec): string {
    if (l.examOnly) {
      const secret = labSecret(this.cfg.master, l.id, this.cfg.labKeyVersions?.[l.id]);
      const alias = examStageAlias(secret, l.id);
      if (l.class === 'B' && this.cfg.orchestratorUrl) {
        const base = this.cfg.orchestratorUrl.replace(/\/+$/, '');
        return `${base}/stage/${encodeURIComponent(alias)}`;
      }
      const tpl = fillLabHost(this.cfg.labUrlTemplate, alias).replace(/\/+$/, '');
      if (tpl.includes('/lab/{lab}')) {
        return tpl.replace('/lab/{lab}', `/stage/${alias}`);
      }
      if (tpl.includes('{lab}')) {
        return tpl.replace('{lab}', `stage/${alias}`);
      }
      return tpl;
    }
    if (l.class === 'B' && this.cfg.orchestratorUrl) {
      const base = this.cfg.orchestratorUrl.replace(/\/+$/, '');
      return `${base}/lab/${encodeURIComponent(l.id)}`;
    }
    return fillLabHost(this.cfg.labUrlTemplate, l.id).replace('{lab}', l.id).replace(/\/+$/, '');
  }

  private buildLaunchUrl(
    uid: string,
    l: LabSpec,
    ttlMinutes = 60,
  ): {
    url: string;
    runtime: 'hub' | 'sandbox' | 'orchestrator';
    ttlMinutes: number;
  } {
    const safeTtlMinutes = Math.max(15, Math.min(240, Math.round(ttlMinutes)));
    const ttlSec = safeTtlMinutes * 60;
    const secret = labSecret(this.cfg.master, l.id, this.cfg.labKeyVersions?.[l.id]);
    const tokenLab = l.examOnly ? examStageAlias(secret, l.id) : l.id;
    const base = this.resolveLabBaseUrl(l);
    const jti = randomBytes(12).toString('hex');
    if (l.class === 'B' && this.cfg.orchestratorUrl) {
      const token = sign(
        secret,
        { uid, lab: tokenLab, jti, sandbox: true, ttlMinutes: safeTtlMinutes },
        ttlSec,
      );
      return {
        url: `${base}/enter?token=${token}`,
        runtime: 'orchestrator',
        ttlMinutes: safeTtlMinutes,
      };
    }
    if (l.class === 'B') {
      const token = sign(
        secret,
        { uid, lab: tokenLab, jti, sandbox: true, ttlMinutes: safeTtlMinutes },
        ttlSec,
      );
      return {
        url: `${base}/enter?token=${token}&sandbox=1`,
        runtime: 'sandbox',
        ttlMinutes: safeTtlMinutes,
      };
    }
    const token = sign(secret, { uid, lab: tokenLab, jti, ttlMinutes: safeTtlMinutes }, ttlSec);
    return {
      url: `${base}/enter?token=${token}`,
      runtime: 'hub',
      ttlMinutes: safeTtlMinutes,
    };
  }

  private buildLabRuntimeHeaders(
    uid: string,
    l: LabSpec,
    scope: 'traffic' | 'reset' = 'traffic',
    traceparent?: string,
  ): Record<string, string> {
    const secret = labSecret(this.cfg.master, l.id, this.cfg.labKeyVersions?.[l.id]);
    const token = sign(secret, { uid, lab: l.id, scope }, 60);
    const headers: Record<string, string> = {
      ...buildOutboundTraceHeaders({ traceparent }),
      'x-lab-auth': token,
      'x-tenant-id': uid,
    };
    if (this.cfg.internalApiKey) {
      headers['x-internal-key'] = this.cfg.internalApiKey;
    }
    return headers;
  }

  private buildLabTrafficHeaders(
    uid: string,
    l: LabSpec,
    traceparent?: string,
  ): Record<string, string> {
    return this.buildLabRuntimeHeaders(uid, l, 'traffic', traceparent);
  }

  /**
   * Resolve an authenticated SSE stream target URL and signed runtime headers for a learner's lab
   * (supports both normal labId and opaque exam stageToken, strictly derived from cfg.labUrlTemplate).
   */
  async resolveLabTrafficStreamTarget(
    uid: string,
    idOrToken: string,
    afterId = 0,
    opts?: { bypassUnlock?: boolean; displayLabId?: string; traceparent?: string },
  ): Promise<{
    targetUrl: string;
    headers: Record<string, string>;
    displayLabId: string;
  }> {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken && !opts?.bypassUnlock) {
      await this.assertLabAccess(uid, l);
    }
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    const safeAfter = Number.isFinite(afterId) && afterId > 0 ? Math.floor(afterId) : 0;
    const labBaseUrl = this.resolveLabBaseUrl(l);
    return {
      targetUrl: `${labBaseUrl}/api/traffic/stream?after=${safeAfter}`,
      headers: {
        ...this.buildLabTrafficHeaders(uid, l, opts?.traceparent),
        accept: 'text/event-stream',
      },
      displayLabId: opts?.displayLabId ?? opaqueToken ?? id,
    };
  }

  /**
   * Fetch live per-tenant captured HTTP traffic from the user's assigned lab instance.
   * Resolves target strictly from `cfg.labUrlTemplate` + validated `labId` (zero SSRF).
   */
  async getLabTraffic(
    uid: string,
    idOrToken: string,
    afterId = 0,
    opts?: { bypassUnlock?: boolean; displayLabId?: string; traceparent?: string },
  ): Promise<LabTrafficResponse> {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken && !opts?.bypassUnlock) {
      await this.assertLabAccess(uid, l);
    }
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }

    const safeAfter = Number.isFinite(afterId) && afterId > 0 ? Math.floor(afterId) : 0;
    const labBaseUrl = this.resolveLabBaseUrl(l);
    const targetUrl = `${labBaseUrl}/api/traffic?after=${safeAfter}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRAFFIC_TIMEOUT_MS);

    try {
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: this.buildLabTrafficHeaders(uid, l, opts?.traceparent),
        signal: controller.signal,
      });
      if (!upstream.ok) {
        throw new HttpError(
          upstream.status === 401 ? 401 : 502,
          'Unable to fetch live traffic from the lab runtime.',
          'traffic_upstream_error',
        );
      }
      const data = (await upstream.json()) as {
        entries?: LabTrafficEntry[];
        latestId?: number;
      };
      const sanitizedEntries = Array.isArray(data.entries)
        ? data.entries.map((entry) => ({
            ...entry,
            requestHeaders: sanitizeTrafficHeaders(entry.requestHeaders ?? {}, {
              stripInternal: true,
            }),
            responseHeaders: sanitizeTrafficHeaders(entry.responseHeaders ?? {}),
            rawRequest: sanitizeRawHttpMessage(entry.rawRequest ?? ''),
            rawResponse: sanitizeRawHttpMessage(entry.rawResponse ?? ''),
          }))
        : [];
      return {
        ok: true,
        labId: opts?.displayLabId ?? opaqueToken ?? id,
        entries: sanitizedEntries,
        latestId: typeof data.latestId === 'number' ? data.latestId : safeAfter,
      };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new HttpError(504, 'Lab traffic polling timed out.', 'traffic_timeout');
      }
      throw new HttpError(
        502,
        'Unable to connect to the lab server for live traffic capture.',
        'traffic_upstream_error',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /** Clear the authenticated learner's captured HTTP traffic buffer in the live lab server. */
  async clearLabTraffic(
    uid: string,
    idOrToken: string,
    opts?: { bypassUnlock?: boolean; displayLabId?: string; traceparent?: string },
  ): Promise<{ ok: true; labId: string; cleared: true; latestId: number }> {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken && !opts?.bypassUnlock) {
      await this.assertLabAccess(uid, l);
    }
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }

    const labBaseUrl = this.resolveLabBaseUrl(l);
    const targetUrl = `${labBaseUrl}/api/traffic/clear`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TRAFFIC_TIMEOUT_MS);

    try {
      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: this.buildLabTrafficHeaders(uid, l, opts?.traceparent),
        signal: controller.signal,
      });
      if (!upstream.ok) {
        throw new HttpError(
          502,
          'Unable to clear live traffic buffer on the lab runtime.',
          'traffic_upstream_error',
        );
      }
      const data = (await upstream.json().catch(() => ({}))) as { latestId?: number };
      return {
        ok: true,
        labId: opts?.displayLabId ?? opaqueToken ?? id,
        cleared: true,
        latestId: typeof data.latestId === 'number' ? data.latestId : 0,
      };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new HttpError(504, 'Lab traffic clear timed out.', 'traffic_timeout');
      }
      throw new HttpError(
        502,
        'Unable to connect to the lab server to clear traffic.',
        'traffic_upstream_error',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Strict same-origin HTTP Repeater proxy for the Split-Screen Lab Workspace.
   * Resolves target exclusively from `cfg.labUrlTemplate` + `labId`, enforces strict 8s timeout,
   * 64 KB request/response caps, and per-(uid, labId) scoped lab cookie jars.
   * Accepts both structured `{ method, path, headers, body }` and Burp-style `{ rawRequest }`.
   */
  async proxyRequest(
    uid: string,
    idOrToken: string,
    input: LabProxyRequestInput,
    res?: Response,
    opts?: { bypassUnlock?: boolean; traceparent?: string },
  ): Promise<LabProxyResponseResult> {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken && !opts?.bypassUnlock) {
      await this.assertLabAccess(uid, l);
    }
    const user =
      this.cfg.requireRulesAcceptance || input.intruderLite || input.batch
        ? await this.store.getUser(uid)
        : null;
    if (this.cfg.requireRulesAcceptance) {
      if (!user?.rulesAcceptedAt) {
        throw new HttpError(
          403,
          'You must accept the Academy Rules of Engagement (/rules) before testing a lab.',
          'rules_not_accepted',
        );
      }
    }
    if (input.intruderLite || input.batch) {
      const entitlement = await this.store.getEntitlement(uid);
      assertPlan(entitlement, 'pro', {
        userRole: user?.role,
        featureLabel: 'Intruder-Lite Range Runner',
      });
    }
    await checkRateLimit(
      this.store,
      res,
      `proxy_${uid}_${id}`,
      120,
      60_000,
      'Too many Repeater requests. Slow down and retry in a few seconds.',
    );
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }

    const parsed = input.rawRequest
      ? parseRawHttpRequestForProxy(input.rawRequest)
      : {
          method: (input.method ?? 'GET') as ProxyHttpMethod,
          path: input.path ?? '/',
          headers: input.headers ?? {},
          body: input.body ?? '',
        };

    const bodyStr = parsed.body ?? '';
    if (Buffer.byteLength(bodyStr, 'utf8') > MAX_PROXY_BYTES) {
      throw new HttpError(
        413,
        'Proxy request body exceeds the 64 KB safety limit.',
        'payload_too_large',
      );
    }

    const labBaseUrl = this.resolveLabBaseUrl(l);
    const { targetUrl, normalizedPath } = validateAndBuildLabTargetUrl(labBaseUrl, parsed.path);

    const jarKey = repeaterCookieJarKey(uid, id);
    if (input.resetCookies) {
      await this.cache.del(jarKey);
    }
    const cachedJar = input.resetCookies
      ? null
      : await this.cache.getJson<Record<string, string>>(jarKey);
    const cookieMap = new Map<string, string>();
    if (cachedJar) {
      for (const [rawName, rawVal] of Object.entries(cachedJar)) {
        const cName = rawName.trim();
        const cVal = String(rawVal ?? '').trim();
        if (!cName || !cVal || isSensitivePlatformCookieName(cName) || cVal === '[REDACTED]') {
          continue;
        }
        cookieMap.set(cName, cVal);
      }
    }

    // Build sanitized headers + collect all incoming Cookie header values
    const outHeaders: Record<string, string> = {};
    const callerCookieHeaderParts: string[] = [];
    for (const [rawKey, rawVal] of Object.entries(parsed.headers)) {
      const key = rawKey.trim();
      const lower = key.toLowerCase();
      if (!key || BLOCKED_PROXY_HEADERS.has(lower)) continue;
      if (/[\r\n\0]/.test(rawVal)) {
        throw new HttpError(
          400,
          `Header "${key}" contains invalid control characters.`,
          'invalid_proxy_header',
        );
      }
      if (lower === 'cookie') {
        if (rawVal.trim()) callerCookieHeaderParts.push(rawVal.trim());
        continue;
      }
      outHeaders[key] = rawVal;
    }

    // Merge incoming callerCookies, then explicit Cookie header(s), into ONE deduplicated Map
    if (!input.resetCookies && input.callerCookies) {
      for (const [rawName, rawVal] of Object.entries(input.callerCookies)) {
        const cName = rawName.trim();
        const cVal = String(rawVal ?? '').trim();
        if (!cName || !cVal || /[\r\n\0;]/.test(cName) || /[\r\n\0;]/.test(cVal)) continue;
        if (isSensitivePlatformCookieName(cName) || cVal === '[REDACTED]') continue;
        cookieMap.set(cName, cVal);
      }
    }

    const callerCookieHeader = callerCookieHeaderParts.join('; ');
    if (callerCookieHeader.trim()) {
      for (const seg of callerCookieHeader.split(';')) {
        const idx = seg.indexOf('=');
        if (idx <= 0) continue;
        const cName = seg.slice(0, idx).trim();
        const cVal = seg.slice(idx + 1).trim();
        if (!cName || !cVal || /[\r\n\0;]/.test(cName) || /[\r\n\0;]/.test(cVal)) continue;
        if (isSensitivePlatformCookieName(cName) || cVal === '[REDACTED]') continue;
        cookieMap.set(cName, cVal);
      }
    }

    const outboundTrace = buildOutboundTraceHeaders({
      traceparent:
        opts?.traceparent ??
        (typeof res?.locals?.traceparent === 'string' ? res.locals.traceparent : undefined),
    });

    // Auto-bootstrap the tenant's isolated lab session cookie only if no lab session cookie is present.
    const hasLabSessionCookie = [...cookieMap.keys()].some(
      (k) => k === 'sess' || k.startsWith('sess_'),
    );
    if (!hasLabSessionCookie) {
      const { url: enterUrl } = this.buildLaunchUrl(uid, l);
      const bootController = new AbortController();
      const bootTimer = setTimeout(() => bootController.abort(), PROXY_TIMEOUT_MS);
      try {
        const bootRes = await fetch(enterUrl, {
          method: 'GET',
          headers: outboundTrace,
          redirect: 'manual',
          signal: bootController.signal,
        });
        applySetCookiesToJar(cookieMap, extractSetCookies(bootRes.headers));
        await bootRes.body?.cancel().catch(() => {});
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw new HttpError(
            504,
            'Lab session initialization timed out after 8 seconds.',
            'proxy_timeout',
          );
        }
        throw new HttpError(
          502,
          'Unable to connect to the lab server. Ensure the lab runtime is running.',
          'proxy_upstream_error',
        );
      } finally {
        clearTimeout(bootTimer);
      }
    }

    if (cookieMap.size > 0) {
      outHeaders.Cookie = [...cookieMap.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }

    const requestHeadersDisplay: Record<string, string> = {
      Host: targetUrl.host,
      ...outHeaders,
    };
    const canHaveBody = parsed.method !== 'GET' && parsed.method !== 'HEAD';
    const effectiveBody = canHaveBody ? bodyStr : '';
    const rawRequest = formatProxyRawRequest(
      parsed.method,
      normalizedPath,
      requestHeadersDisplay,
      effectiveBody,
    );

    const fetchHeaders: Record<string, string> = {
      ...outHeaders,
      ...outboundTrace,
      'x-try2at-source': 'repeater',
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
    const startedAt = performance.now();
    const proxySpan = startSpan(
      'portal.lab.proxy',
      { labId: id, method: parsed.method, path: normalizedPath },
      { traceparent: outboundTrace.traceparent },
    );

    let upstream: globalThis.Response;
    let bodyResult: { body: string; sizeBytes: number; truncated: boolean };
    try {
      upstream = await fetch(targetUrl.toString(), {
        method: parsed.method,
        headers: fetchHeaders,
        body: canHaveBody && bodyStr.length > 0 ? bodyStr : undefined,
        redirect: 'manual',
        signal: controller.signal,
      });
      bodyResult = await readResponseBodyCapped(upstream, MAX_PROXY_BYTES);
      proxySpan.setAttribute('http.status_code', upstream.status);
      proxySpan.end('ok');
    } catch (err) {
      proxySpan.end('error', err);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new HttpError(504, 'Lab target did not respond within 8 seconds.', 'proxy_timeout');
      }
      throw new HttpError(
        502,
        'Unable to reach the lab server. Ensure the lab runtime is running.',
        'proxy_upstream_error',
      );
    } finally {
      clearTimeout(timer);
    }

    const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
    const setCookies = extractSetCookies(upstream.headers)
      .map((sc) => redactSetCookieValue(sc))
      .filter((sc): sc is string => sc !== null);
    applySetCookiesToJar(cookieMap, setCookies);
    await this.cache.setJson(jarKey, Object.fromEntries(cookieMap), 3600);

    const rawResponseHeaders: Record<string, string> = {};
    upstream.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') return;
      rawResponseHeaders[key] = value;
    });
    if (setCookies.length > 0) {
      rawResponseHeaders['set-cookie'] = setCookies.join('\n');
    }
    const responseHeaders = sanitizeTrafficHeaders(rawResponseHeaders);
    const rawResponse = sanitizeRawHttpMessage(
      formatProxyRawResponse(
        upstream.status,
        upstream.statusText,
        responseHeaders,
        setCookies,
        bodyResult.body,
      ),
    );

    this.trackActiveLabUid(id, uid);
    await this.indexUserLabFlag(uid, id);
    return {
      ok: true,
      request: {
        method: parsed.method,
        path: normalizedPath,
        headers: requestHeadersDisplay,
        body: effectiveBody,
        rawRequest,
      },
      response: {
        status: upstream.status,
        statusText: upstream.statusText,
        durationMs,
        headers: responseHeaders,
        setCookies,
        body: bodyResult.body,
        sizeBytes: bodyResult.sizeBytes,
        responseLength: bodyResult.sizeBytes,
        truncated: bodyResult.truncated,
        contentType: upstream.headers.get('content-type') ?? '',
        rawResponse,
      },
      rawRequest,
      rawResponse,
      requestHeaders: requestHeadersDisplay,
      responseHeaders,
      status: upstream.status,
      statusText: upstream.statusText,
      body: bodyResult.body,
      durationMs,
      responseLength: bodyResult.sizeBytes,
      cookies: [...cookieMap.entries()].map(([name, value]) => ({ name, value })),
    };
  }

  async detail(uid: string, idOrToken: string) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken) {
      await this.assertLabUnlocked(uid, l);
    }
    const inExam = Boolean(opaqueToken) || (await this.isLabInActiveExam(uid, id));
    const [caller, p, notesList, entitlement] = await Promise.all([
      this.store.getUser(uid),
      this.store.getProgress(uid, id),
      this.store.listNotes(uid, id),
      this.store.getEntitlement(uid),
    ]);
    const valid = notesList.filter(noteIsValid).length;
    const mysteryActive = Boolean(caller?.preferences?.mysteryMode && !p.solvedAt && !inExam);
    const requiresPro = labRequiresPro(l);
    const hasProAccess = inExam || requirePlan(entitlement, 'pro', { userRole: caller?.role }).ok;
    const proLocked = requiresPro && !hasProAccess;
    const brief =
      !inExam && l.brief && existsSync(join(l.dir, l.brief))
        ? readFileSync(join(l.dir, l.brief), 'utf8')
        : inExam
          ? 'Active Practical Certification Exam Target. Exploit the live target application to retrieve your unique tenant flag and submit it in the Exam Command Room. Hints, vulnerability tags, and writeups are disabled during exam mode.'
          : '';
    const baseSummary = this.summary(l, p, false, null, { requiresPro, proLocked });
    if (inExam) {
      return {
        ...baseSummary,
        id: opaqueToken ?? baseSummary.id,
        title: 'Active Exam Target',
        tags: [],
        class: undefined,
        brief,
        launchable: this.isLaunchable(l),
        examMode: true,
        unlockedHintLevel: -1,
        progress: {
          activeMinutes: Math.floor(p.activeMinutes),
          wrongSubmits: p.wrongSubmits,
          solvedAt: p.solvedAt ?? null,
        },
      };
    }
    return {
      ...baseSummary,
      ...(mysteryActive ? { tags: [], mysteryMode: true } : {}),
      brief,
      launchable: this.isLaunchable(l),
      unlockedHintLevel:
        l.mode === 'capstone' ? -1 : unlockedLevel(p, valid, Date.now(), this.hintThresholds()),
      progress: {
        activeMinutes: Math.floor(p.activeMinutes),
        wrongSubmits: p.wrongSubmits,
        solvedAt: p.solvedAt ?? null,
      },
    };
  }

  /** Launch a live tenant-isolated target directly on behalf of an active practical exam stage. */
  async launchForExam(uid: string, id: string, res?: Response) {
    const l = this.get(id);
    await checkRateLimit(
      this.store,
      res,
      `launch_${uid}_${id}`,
      30,
      5 * 60_000,
      'Too many lab launch requests. Please wait a few minutes and try again.',
    );
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    this.trackActiveLabUid(id, uid);
    await this.indexUserLabFlag(uid, id);
    const [user, prev] = await Promise.all([
      this.store.getUser(uid),
      this.store.getProgress(uid, id),
    ]);
    const next = touch(prev);
    await this.store.putProgress(uid, id, next);
    await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    const { url, runtime, ttlMinutes } = this.buildLaunchUrl(
      uid,
      l,
      this.resolveLabTtlMinutes(user),
    );
    return { url, runtime, class: l.class, ttlMinutes };
  }

  async launch(uid: string, idOrToken: string, res?: Response) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    if (opaqueToken) {
      return this.launchForExam(uid, id, res);
    }
    const l = this.get(id);
    await this.assertLabAccess(uid, l);
    const user = await this.store.getUser(uid);
    if (this.cfg.requireRulesAcceptance) {
      if (!user?.rulesAcceptedAt) {
        throw new HttpError(
          403,
          'You must accept the Academy Rules of Engagement (/rules) before launching a lab.',
          'rules_not_accepted',
        );
      }
    }
    // CHT-010: Rate limit lab launches per user+lab to prevent instance thrashing.
    await checkRateLimit(
      this.store,
      res,
      `launch_${uid}_${id}`,
      30,
      5 * 60_000,
      'Too many lab launch requests. Please wait a few minutes and try again.',
    );
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    this.trackActiveLabUid(id, uid);
    await this.indexUserLabFlag(uid, id);
    const prev = await this.store.getProgress(uid, id);
    const next = touch(prev);
    await this.store.putProgress(uid, id, next);
    await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    const { url, runtime, ttlMinutes } = this.buildLaunchUrl(
      uid,
      l,
      this.resolveLabTtlMinutes(user),
    );
    return { url, runtime, class: l.class, ttlMinutes };
  }

  /** API-027 / API-028 / API-029: Idempotent open endpoint preserving firstOpenAt. */
  async open(uid: string, id: string, res?: Response) {
    const l = this.get(id);
    await this.assertLabAccess(uid, l);
    await checkRateLimit(
      this.store,
      res,
      `launch_${uid}_${id}`,
      30,
      5 * 60_000,
      'Too many lab launch requests. Please wait a few minutes and try again.',
    );
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    this.trackActiveLabUid(id, uid);
    await this.indexUserLabFlag(uid, id);
    const [user, prev] = await Promise.all([
      this.store.getUser(uid),
      this.store.getProgress(uid, id),
    ]);
    const alreadyOpened = Boolean(prev.firstOpenAt);
    const next = touch(prev);
    await this.store.putProgress(uid, id, next);
    if (!alreadyOpened) {
      await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    }
    const { url, runtime, ttlMinutes } = this.buildLaunchUrl(
      uid,
      l,
      this.resolveLabTtlMinutes(user),
    );
    return {
      url,
      runtime,
      class: l.class,
      ttlMinutes,
      firstOpenAt: next.firstOpenAt ?? Date.now(),
      alreadyOpened,
    };
  }

  async heartbeat(uid: string, idOrToken: string) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken) {
      await this.assertLabAccess(uid, l);
    }
    this.trackActiveLabUid(id, uid);
    await this.indexUserLabFlag(uid, id);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
  }

  private trackActiveLabUid(labId: string, uid: string) {
    let set = this.activeLabUids.get(labId);
    if (!set) {
      set = new Set<string>();
      this.activeLabUids.set(labId, set);
    }
    set.add(uid);
  }

  /**
   * Schema v5: Populate the non-reversible keyed HMAC `flag_index` entry for (uid, labId)
   * so cross-user flag detection executes in O(1) without scanning all users.
   * NEVER persists plaintext flags (Invariant #5).
   */
  private async indexUserLabFlag(uid: string, labId: string): Promise<void> {
    const secret = labSecret(this.cfg.master, labId, this.cfg.labKeyVersions?.[labId]);
    const expectedFlag = flagFor(secret, uid);
    const hash = flagIndexHash(this.cfg.master, expectedFlag);
    await this.store.putFlagHash(hash, uid, labId);
  }

  getHintHistory() {
    return [...this.hintHistory].reverse();
  }

  getFastSolves() {
    return [...this.fastSolves].reverse();
  }

  getAntiCheatSignals() {
    return [...this.antiCheatSignals].reverse();
  }

  /** HNT-034..HNT-037: Per-lab hint progression statistics & high-L3 alert signals for staff (O(Progress), zero N+1 getProgress reads). */
  async hintAnalytics(
    l3AlertThreshold = 0.5,
    prefetched?: { users?: User[]; allProgress?: ProgressEntry[] },
  ) {
    await this.ensurePlatformStateLoaded();
    const [allUsers, allProgress] = await Promise.all([
      prefetched?.users ? Promise.resolve(prefetched.users) : this.store.listUsers(),
      prefetched?.allProgress
        ? Promise.resolve(prefetched.allProgress)
        : this.store.listAllProgress(),
    ]);
    const students = allUsers.filter((u) => u.role === 'student');
    const studentIds = new Set(students.map((u) => u.id));
    const visible = this.visible().filter((l) => l.mode !== 'capstone');
    const thresholds = this.hintThresholds();
    const now = Date.now();

    // Index all student progress in O(Progress) — zero per-(student, lab) getProgress() N+1 queries.
    const progressByUserLab = new Map<string, Progress>();
    for (const entry of allProgress) {
      if (studentIds.has(entry.uid)) {
        progressByUserLab.set(`${entry.uid}_${entry.labId}`, entry.progress);
      }
    }

    // Index hint history by (uid, labId) in O(History).
    const historyByUserLab = new Map<string, typeof this.hintHistory>();
    for (const h of this.hintHistory) {
      if (!studentIds.has(h.uid)) continue;
      const key = `${h.uid}_${h.labId}`;
      let list = historyByUserLab.get(key);
      if (!list) {
        list = [];
        historyByUserLab.set(key, list);
      }
      list.push(h);
    }

    const labs = await Promise.all(
      visible.map(async (l) => {
        let startedCount = 0;
        let levelSum = 0;
        let l3Count = 0;
        const firstHintMinutes: number[] = [];

        for (const u of students) {
          const key = `${u.id}_${l.id}`;
          const p = progressByUserLab.get(key) ?? emptyProgress();
          const userHistory = historyByUserLab.get(key) ?? [];
          if (!p.firstOpenAt && userHistory.length === 0) continue;

          startedCount += 1;
          const notes = await this.store.listNotes(u.id, l.id);
          const valid = notes.filter(noteIsValid).length;
          const currentLv = unlockedLevel(p, valid, now, thresholds);
          const maxLogged = userHistory.reduce((m, h) => Math.max(m, h.level), 0);
          const effectiveLv = Math.min(
            3,
            Math.max(currentLv === 4 ? 3 : currentLv, Math.min(3, maxLogged)),
          );
          levelSum += effectiveLv;
          if (effectiveLv >= 3 || userHistory.some((h) => h.level === 3)) {
            l3Count += 1;
          }
          const firstNonDefault = userHistory
            .filter((h) => h.level >= 2)
            .sort((a, b) => a.ts - b.ts)[0];
          if (firstNonDefault && p.firstOpenAt && firstNonDefault.ts >= p.firstOpenAt) {
            firstHintMinutes.push((firstNonDefault.ts - p.firstOpenAt) / 60_000);
          }
        }

        const avgHintLevel =
          startedCount > 0 ? Math.round((levelSum / startedCount) * 100) / 100 : 0;
        const l3Rate = startedCount > 0 ? Math.round((l3Count / startedCount) * 100) / 100 : 0;
        const avgTimeToFirstHintMinutes =
          firstHintMinutes.length > 0
            ? Math.round(
                (firstHintMinutes.reduce((s, v) => s + v, 0) / firstHintMinutes.length) * 10,
              ) / 10
            : null;
        const highL3Alert = startedCount > 0 && l3Rate >= l3AlertThreshold;

        return {
          labId: l.id,
          chapter: l.chapter,
          title: l.title,
          startedCount,
          avgHintLevel,
          l3Count,
          l3Rate,
          avgTimeToFirstHintMinutes,
          highL3Alert,
        };
      }),
    );

    const alerts = labs
      .filter((x) => x.highL3Alert)
      .map((x) => ({
        labId: x.labId,
        title: x.title,
        l3Rate: x.l3Rate,
        startedCount: x.startedCount,
        message: `Lab ${x.labId} has ${Math.round(x.l3Rate * 100)}% of learners unlocking L3 hints (threshold ${Math.round(l3AlertThreshold * 100)}%). Review lab clarity or guidance.`,
      }));

    return { l3AlertThreshold, labs, alerts };
  }

  /** API-030 / API-031 / API-032: Tra trạng thái instance của lab (kèm trạng thái từ orchestrator nếu có). */
  async instanceStatus(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabAccess(uid, l);
    const launchable = this.isLaunchable(l);
    const live = this.instanceStates.get(`${uid}_${id}`);
    if (live) {
      const remainingSeconds = live.expiresAt
        ? Math.max(0, Math.floor((live.expiresAt - Date.now()) / 1000))
        : null;
      return {
        labId: id,
        class: l.class,
        status: live.state,
        launchable,
        instanceId: live.instanceId,
        url: live.url ?? null,
        expiresAt: live.expiresAt ?? null,
        remainingSeconds,
        updatedAt: live.updatedAt,
      };
    }
    return { labId: id, class: l.class, status: launchable ? 'ready' : 'unavailable', launchable };
  }

  /** INT-019: Receive lifecycle state updates from orchestrator/serverless hub. */
  async recordInstanceState(input: InstanceStateRequest): Promise<InstanceStateResponse> {
    this.get(input.labId);
    const recordedAt = Date.now();
    const sanitizedErr = input.errorMessage
      ? redactSecrets(input.errorMessage, [this.cfg.master, this.cfg.internalApiKey])
      : undefined;
    const record: StoredInstanceState = {
      instanceId: input.instanceId,
      uid: input.uid,
      labId: input.labId,
      state: input.state,
      ...(input.url ? { url: input.url } : {}),
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
      ...(sanitizedErr ? { errorMessage: sanitizedErr } : {}),
      updatedAt: recordedAt,
    };
    this.instanceStates.set(`${input.uid}_${input.labId}`, record);
    await this.store.addAuditLog?.({
      uid: input.uid,
      action: 'internal_instance_state',
      targetId: input.instanceId,
      metadata: {
        labId: input.labId,
        state: input.state,
        ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
        ...(sanitizedErr ? { errorMessage: sanitizedErr } : {}),
      },
      createdAt: recordedAt,
    });
    return {
      ok: true,
      instanceId: input.instanceId,
      uid: input.uid,
      labId: input.labId,
      state: input.state,
      recordedAt,
    };
  }

  /**
   * INT-010 / INT-014: Record learner active heartbeat from lab runtime.
   * Throttled to at most once per 30 seconds per (uid, labId); Portal itself decides
   * the safe activeMinutes increment and NEVER lets the lab write solvedAt or arbitrary progress.
   */
  async recordActivityPing(
    uid: string,
    labId: string,
    now = Date.now(),
  ): Promise<ActivityPingResponse> {
    this.get(labId);
    const user = await this.store.getUser(uid);
    if (!user) throw new HttpError(404, 'Learner account not found.', 'not_found');

    const key = `${uid}_${labId}`;
    const lastPing = this.activityPingLastAt.get(key);
    const current = await this.store.getProgress(uid, labId);
    const throttleMs = INTERNAL_HTTP_POLICY.activityPingThrottleMs;

    if (lastPing !== undefined && now - lastPing < throttleMs) {
      return {
        ok: true,
        uid,
        labId,
        accepted: false,
        throttled: true,
        nextAllowedAt: lastPing + throttleMs,
        activeMinutes: Number(current.activeMinutes.toFixed(4)),
      };
    }

    this.activityPingLastAt.set(key, now);
    this.trackActiveLabUid(labId, uid);

    // Bounded increment: 0.5 minutes (30s heartbeat slice) up to max 5 minutes gap.
    const rawGapMinutes = current.lastActivityAt
      ? Math.min(Math.max(0, now - current.lastActivityAt), 5 * 60_000) / 60_000
      : 0.5;
    const incrementMinutes = Math.max(0.5, rawGapMinutes);
    const next: Progress = {
      ...current,
      firstOpenAt: current.firstOpenAt ?? now,
      lastActivityAt: now,
      activeMinutes: Number((current.activeMinutes + incrementMinutes).toFixed(4)),
    };
    await this.store.putProgress(uid, labId, next);

    return {
      ok: true,
      uid,
      labId,
      accepted: true,
      throttled: false,
      nextAllowedAt: now + throttleMs,
      activeMinutes: next.activeMinutes,
    };
  }

  /**
   * API-054 / INT-011 / INT-014: Idempotently record capstone step completion.
   * Isolated from `progress.solvedAt` so lab runtimes can never mark a lab solved directly.
   * Durably persisted via Schema v5 `platform_state`.
   */
  async recordCapstoneStep(
    uid: string,
    labId: string,
    stepIndex: number,
    totalSteps: number,
  ): Promise<CapstoneStepResponse> {
    await this.ensurePlatformStateLoaded();
    this.get(labId);
    const user = await this.store.getUser(uid);
    if (!user) throw new HttpError(404, 'Learner account not found.', 'not_found');

    const key = `${uid}_${labId}`;
    let entry = this.capstoneSteps.get(key);
    if (!entry) {
      entry = { steps: new Set<number>(), totalSteps };
      this.capstoneSteps.set(key, entry);
    } else {
      entry.totalSteps = Math.max(entry.totalSteps, totalSteps);
    }

    const alreadyRecorded = entry.steps.has(stepIndex);
    if (!alreadyRecorded) {
      entry.steps.add(stepIndex);
      await this.store.setPlatformState(
        LabsService.STATE_KEYS.capstoneSteps,
        this.serializeCapstoneSteps(),
      );
      await this.store.addAuditLog?.({
        uid,
        action: 'capstone_step_completed',
        targetId: labId,
        metadata: { stepIndex, totalSteps: entry.totalSteps, completedCount: entry.steps.size },
        createdAt: Date.now(),
      });
    }

    return {
      ok: true,
      uid,
      labId,
      completedCount: entry.steps.size,
      totalSteps: entry.totalSteps,
      recorded: !alreadyRecorded,
      duplicate: alreadyRecorded,
    };
  }

  /** API-055: Returns ONLY numeric completed step counts — never step names, hints, or answers. */
  async getCapstoneSteps(uid: string, labId: string) {
    await this.ensurePlatformStateLoaded();
    const l = this.get(labId);
    await this.assertLabAccess(uid, l);
    const entry = this.capstoneSteps.get(`${uid}_${labId}`);
    return {
      labId,
      completedCount: entry ? entry.steps.size : 0,
      totalSteps: entry ? entry.totalSteps : 0,
    };
  }

  async reset(uid: string, idOrToken: string, res?: Response) {
    await this.ensurePlatformStateLoaded();
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken) {
      await this.assertLabAccess(uid, l);
    }
    await checkRateLimit(
      this.store,
      res,
      `reset_${uid}_${id}`,
      5,
      5 * 60_000,
      'Too many lab reset requests. Please wait a few minutes and try again.',
    );
    await this.cache.del(repeaterCookieJarKey(uid, id));
    if (this.capstoneSteps.delete(`${uid}_${id}`)) {
      await this.store.setPlatformState(
        LabsService.STATE_KEYS.capstoneSteps,
        this.serializeCapstoneSteps(),
      );
    }
    let runtimeReset = false;
    if (this.isLaunchable(l)) {
      const labBaseUrl = this.resolveLabBaseUrl(l);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      const reqTraceparent =
        typeof res?.locals?.traceparent === 'string' ? res.locals.traceparent : undefined;
      await fetch(`${labBaseUrl}/api/reset`, {
        method: 'POST',
        headers: this.buildLabRuntimeHeaders(uid, l, 'reset', reqTraceparent),
        signal: controller.signal,
      })
        .then((upstream) => {
          runtimeReset = upstream.ok;
        })
        .catch(() => {})
        .finally(() => clearTimeout(timer));
    }
    // Preserve solvedAt (and earlyL2Unlocked if solved) so resetting never wipes earned XP/certificates.
    const prev = await this.store.getProgress(uid, id);
    const resetProg = emptyProgress();
    await this.store.putProgress(
      uid,
      id,
      prev.solvedAt
        ? {
            ...resetProg,
            solvedAt: prev.solvedAt,
            ...(prev.earlyL2Unlocked ? { earlyL2Unlocked: true } : {}),
          }
        : resetProg,
    );
    return { ok: true, runtimeReset, solvedPreserved: Boolean(prev.solvedAt) };
  }

  async submit(uid: string, idOrToken: string, raw: string, res?: Response) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const lockKey = `${uid}_${id}`;
    const distLockKey = `lock:submit:${uid}:${id}`;
    const prev = this.submitLocks.get(lockKey) ?? Promise.resolve();
    const run = prev
      .catch(() => undefined)
      .then(() =>
        withDistributedLock(this.cache, distLockKey, 15_000, () =>
          this.submitSerialized(uid, id, raw, res, Boolean(opaqueToken)),
        ),
      );
    this.submitLocks.set(lockKey, run);
    try {
      return await run;
    } finally {
      if (this.submitLocks.get(lockKey) === run) {
        this.submitLocks.delete(lockKey);
      }
    }
  }

  private async submitSerialized(
    uid: string,
    id: string,
    raw: string,
    res?: Response,
    bypassUnlock = false,
  ) {
    const l = this.get(id);
    if (!bypassUnlock) {
      await this.assertLabAccess(uid, l);
    }
    const value = normalizeFlag(typeof raw === 'string' ? raw : '');
    if (!value) {
      throw new HttpError(400, 'Flag cannot be empty.', 'empty_flag');
    }
    await checkRateLimit(
      this.store,
      res,
      `submit_${uid}_${id}`,
      10,
      5 * 60_000,
      'Too many flag submission attempts. Please wait a few minutes and try again.',
    );
    this.trackActiveLabUid(id, uid);
    await this.indexUserLabFlag(uid, id);
    const keyVersion = this.cfg.labKeyVersions?.[id];
    const secret = labSecret(this.cfg.master, id, keyVersion);
    const correct = verifyFlag(this.cfg.master, id, uid, value, {
      keyVersion,
      previousMasters: this.cfg.previousMasters,
    });
    const now = Date.now();
    let mismatchReason: 'other_user' | 'wrong_lab' | undefined;
    let matchedLabId: string | undefined;

    const prevProgress = await this.store.getProgress(uid, id);
    let p = touch(prevProgress, now);
    if (correct) {
      if (!p.solvedAt) {
        await this.store.addEvent({ uid, type: 'solve', labId: id, ts: now });
        // CHT-016 / CHT-017 / CHT-033: Evaluate velocity & zero-activity anomalies cleanly as soft signals (NEVER auto-ban).
        const durations = this.labSolveDurations.get(id) ?? [];
        const velocitySignals = evaluateSolveVelocity({
          uid,
          labId: id,
          progress: prevProgress,
          labSolveDurationsMs: durations,
          now,
        });
        if (prevProgress.firstOpenAt !== undefined) {
          const elapsedMs = Math.max(0, now - prevProgress.firstOpenAt);
          durations.push(elapsedMs);
          this.labSolveDurations.set(id, durations);
          if (elapsedMs < 30_000) {
            this.fastSolves.push({
              uid,
              labId: id,
              elapsedMs,
              signalType: velocitySignals[0]?.type ?? 'fast_solve',
              ts: now,
            });
          }
        }
        for (const sig of velocitySignals) {
          this.antiCheatSignals.push({
            uid,
            labId: id,
            type: sig.type,
            summary: sig.summary,
            ts: sig.ts,
            metadata: sig.metadata,
          });
          // Queue into staff reviewQueue when the learner opened/launched the lab and triggered an impossible-speed / zero-activity signal.
          if (prevProgress.firstOpenAt !== undefined) {
            await recordReviewSignal(this.store, {
              uid,
              labId: id,
              signalType: sig.type,
              value: '',
              ownerUid: '',
              ts: now,
              metadata: sig.metadata,
            });
          }
        }
      }
      p = { ...p, solvedAt: p.solvedAt ?? now };
    } else {
      // Preserve clean-solve precision stats when replaying an already-solved lab
      p = { ...p, wrongSubmits: p.solvedAt ? p.wrongSubmits : p.wrongSubmits + 1 };
      if (isValidFlagFormat(value)) {
        // Schema v5: O(1) constant-time cross-user / cross-lab detection via non-reversible HMAC flag_index.
        const submittedHash = flagIndexHash(this.cfg.master, value);
        const indexed = await this.store.lookupFlagHash(submittedHash);
        let ownerUid: string | null = null;
        let otherLab: string | null = null;

        if (indexed && indexed.uid !== uid && indexed.labId === id) {
          ownerUid = indexed.uid;
        } else if (indexed && indexed.uid === uid && indexed.labId !== id) {
          otherLab = indexed.labId;
        } else {
          // Bounded fallback ONLY when flag_index has no entry (e.g. legacy/unindexed test accounts).
          otherLab = detectCrossLabFlag(
            this.cfg.master,
            uid,
            id,
            listLabIds(),
            value,
            this.cfg.labKeyVersions,
          );
          if (!otherLab) {
            const activeCandidates = [...(this.activeLabUids.get(id) ?? [])];
            ownerUid = detectCrossUserFlag(secret, uid, activeCandidates, value);
            if (!ownerUid) {
              const allUids = (await this.store.listUsers()).map((u) => u.id);
              ownerUid = detectCrossUserFlag(secret, uid, allUids, value);
              if (ownerUid) {
                await this.indexUserLabFlag(ownerUid, id);
              }
            }
          }
        }

        if (ownerUid) {
          mismatchReason = 'other_user';
          // CHT-014 / CHT-015 / CHT-020: Silent generic wrong response to learner; neutral aggregated item in staff reviewQueue.
          await recordReviewSignal(this.store, {
            uid,
            labId: id,
            signalType: 'cross_user_flag',
            value,
            ownerUid,
            ts: now,
            metadata: { ownerUid },
          });
        } else if (otherLab) {
          mismatchReason = 'wrong_lab';
          matchedLabId = otherLab;
        }
      }
    }
    await this.store.addSubmission({
      uid,
      labId: id,
      value,
      correct,
      ts: now,
      ...(mismatchReason ? { mismatchReason } : {}),
      ...(matchedLabId ? { matchedLabId } : {}),
    });
    await this.store.putProgress(uid, id, p);

    // CHT-019 + burst soft telemetry on wrong submissions (never affects learner response).
    if (!correct) {
      const labSubs = await this.store.listSubmissions({ labId: id, limit: 200 });
      const userLabSubs = labSubs.filter((s) => s.uid === uid);
      const burst = evaluateSubmissionBurst(userLabSubs, now);
      if (burst) {
        this.antiCheatSignals.push({
          uid,
          labId: id,
          type: burst.type,
          summary: burst.summary,
          ts: burst.ts,
          metadata: burst.metadata,
        });
      }
      const seqMatch = detectIdenticalWrongSequence(labSubs, uid, id, 3);
      if (seqMatch) {
        this.antiCheatSignals.push({
          uid,
          labId: id,
          type: 'identical_wrong_sequence',
          summary: 'Identical sequence of wrong attempts across accounts — needs verification',
          ts: now,
          metadata: { matchedUid: seqMatch.matchedUid, length: seqMatch.sequence.length },
        });
        await recordReviewSignal(this.store, {
          uid,
          labId: id,
          signalType: 'identical_wrong_sequence',
          value: '',
          ownerUid: seqMatch.matchedUid,
          ts: now,
          metadata: { matchedUid: seqMatch.matchedUid, length: seqMatch.sequence.length },
        });
      }
    }

    // FLG-020 / CHT-014: Mọi trường hợp sai (flag sai, flag người khác, flag lab khác) trả về cùng cấu trúc phản hồi.
    return { correct, solved: !!p.solvedAt };
  }

  async hints(uid: string, idOrToken: string) {
    const { labId: id } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    await this.assertNotInActiveExam(uid, id, 'Hints');
    await this.assertLabAccess(uid, l);
    if (l.mode === 'capstone') return { capstone: true, level: -1, levels: [] }; // HNT-023: capstone strictly zero hints
    const thresholds = this.hintThresholds();
    const now = Date.now();
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const level = unlockedLevel(p, valid, now, thresholds);
    const reason = unlockReason(p, valid, now, thresholds);
    this.recordHintUnlockOnce(uid, id, level, reason, now);
    const text = parseHints(join(l.dir, l.hints));
    const cond = conditions(p, valid, thresholds);
    // HNT-024 / HNT-025: Locked levels strictly omit content, length, and hash.
    const levels = LEVEL_TITLES.map((title, n) =>
      n <= level
        ? { level: n, title, unlocked: true, text: text[n] }
        : {
            level: n,
            title,
            unlocked: false,
            condition: (cond as Record<string, { need: string; have: string }>)[`L${n}`],
          },
    );
    return { capstone: false, level, levels };
  }

  private readOfficialWriteup(l: LabSpec): string {
    const standalone = join(l.dir, 'writeup.md');
    if (existsSync(standalone)) {
      const text = readFileSync(standalone, 'utf8').trim();
      if (text) return text;
    }
    const fromHints = existsSync(join(l.dir, l.hints)) ? parseHints(join(l.dir, l.hints))[4] : '';
    if (fromHints && fromHints.trim()) return fromHints;
    return '';
  }

  /** API-046 / API-047 / API-048 / HNT-023..025 / HNT-032..033: Server-enforced single hint level unlock with audit log. */
  async unlockHint(
    uid: string,
    idOrToken: string,
    level: number,
    opts?: { earlyUnlock?: boolean },
  ) {
    const { labId: id } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    await this.assertNotInActiveExam(uid, id, 'Hints');
    await this.assertLabAccess(uid, l);
    if (!Number.isInteger(level) || level < 0 || level > 4) {
      throw new HttpError(400, 'Hint level must be an integer between 0 and 4.', 'bad_request');
    }
    const thresholds = this.hintThresholds();
    const now = Date.now();
    const p = await this.store.getProgress(uid, id);
    if (l.mode === 'capstone') {
      // HNT-023 / CAP-028: Capstone only allows L4 writeup after solve; L0..L3 are strictly forbidden.
      if (level !== 4) {
        throw new HttpError(
          403,
          'Capstone assessments do not provide guided hints.',
          'capstone_no_hints',
        );
      }
      if (!p.solvedAt) {
        throw new HttpError(
          403,
          'Capstone solutions unlock only after you complete the challenge.',
          'writeup_locked',
        );
      }
      const writeupText = this.readOfficialWriteup(l);
      this.recordHintUnlockOnce(uid, id, 4, 'solved', now);
      await this.store.addAuditLog?.({
        uid,
        action: 'hint_unlocked',
        targetId: id,
        metadata: { level: 4, reason: 'solved', capstone: true },
        createdAt: now,
      });
      return {
        level: 4,
        title: LEVEL_TITLES[4],
        unlocked: true,
        text: writeupText,
      };
    }
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const maxLevel = unlockedLevel(p, valid, now, thresholds);
    if (level > maxLevel) {
      // Optional early L2 unlock for guided non-exam/non-capstone labs with transparent XP trade-off
      if (level === 2 && opts?.earlyUnlock) {
        const updatedProgress: Progress = { ...touch(p, now), earlyL2Unlocked: true };
        await this.store.putProgress(uid, id, updatedProgress);
        this.recordHintUnlockOnce(uid, id, 2, 'early_unlock', now);
        await this.store.addAuditLog?.({
          uid,
          action: 'hint_unlocked',
          targetId: id,
          metadata: { level: 2, reason: 'early_unlock', earlyUnlock: true },
          createdAt: now,
        });
        const text = parseHints(join(l.dir, l.hints));
        return {
          level: 2,
          title: LEVEL_TITLES[2],
          unlocked: true,
          earlyUnlock: true,
          text: text[2],
        };
      }
      const cond = conditions(p, valid, thresholds) as Record<
        string,
        { need: string; have: string }
      >;
      throw new HttpError(
        403,
        'You have not met the requirements to unlock this hint level yet.',
        'hint_locked',
        {
          level,
          condition: cond[`L${level}`],
        },
      );
    }
    const reason = unlockReason(p, valid, now, thresholds);
    this.recordHintUnlockOnce(uid, id, level, reason, now);
    await this.store.addAuditLog?.({
      uid,
      action: 'hint_unlocked',
      targetId: id,
      metadata: { level, reason },
      createdAt: now,
    });
    const text = parseHints(join(l.dir, l.hints));
    return {
      level,
      title: LEVEL_TITLES[level],
      unlocked: true,
      text: text[level],
    };
  }

  /** API-051 / HNT-038..040 / CHT-027..028: Return full writeup ONLY when eligible. */
  async writeup(uid: string, idOrToken: string) {
    const { labId: id } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    await this.assertNotInActiveExam(uid, id, 'Official writeups');
    await this.assertLabAccess(uid, l, { allowSolvedRead: true });
    const thresholds = this.hintThresholds();
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const eligible =
      l.mode === 'capstone'
        ? Boolean(p.solvedAt)
        : unlockedLevel(p, valid, Date.now(), thresholds) >= 4;
    if (!eligible) {
      throw new HttpError(
        403,
        l.mode === 'capstone'
          ? 'Capstone solutions unlock only after you solve the challenge.'
          : `Official writeup is locked until you solve the lab or ${thresholds.l4WriteupDays} days have elapsed since first opening it.`,
        'writeup_locked',
      );
    }
    const writeupText = this.readOfficialWriteup(l);
    return {
      labId: id,
      title: l.title,
      writeup: writeupText,
    };
  }

  /** HNT-026..029 / CHT-011: Rate-limited, anti-spam validated learner reflection note with timestamp & revision history. */
  async addNote(uid: string, idOrToken: string, text: string, res?: Response) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken) {
      await this.assertLabAccess(uid, l);
    }
    await checkRateLimit(
      this.store,
      res,
      `note_${uid}_${id}`,
      20,
      5 * 60_000,
      'Too many note submissions. Please wait a few minutes and try again.',
    );
    if (Buffer.byteLength(text, 'utf8') > 16 * 1024) {
      throw new HttpError(413, 'Reflection note exceeds the 16 KB limit.', 'payload_too_large');
    }
    const validation = validateNote(text);
    const now = Date.now();
    const entry = this.store.addNoteEntry
      ? await this.store.addNoteEntry(uid, id, text, now)
      : (await this.store.addNote(uid, id, text),
        {
          id: `note_${now}`,
          text,
          createdAt: now,
          updatedAt: now,
          revisions: [{ text, ts: now }],
        });
    return {
      id: entry.id,
      valid: validation.valid,
      ...(validation.code ? { code: validation.code, reason: validation.reason } : {}),
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      revisions: entry.revisions,
    };
  }

  /** HNT-030: Allow editing a previously saved reflection note while preserving full revision history. */
  async updateNote(uid: string, idOrToken: string, noteId: string, text: string, res?: Response) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken) {
      await this.assertLabAccess(uid, l);
    }
    await checkRateLimit(
      this.store,
      res,
      `note_${uid}_${id}`,
      20,
      5 * 60_000,
      'Too many note updates. Please wait a few minutes and try again.',
    );
    if (Buffer.byteLength(text, 'utf8') > 16 * 1024) {
      throw new HttpError(413, 'Reflection note exceeds the 16 KB limit.', 'payload_too_large');
    }
    if (!this.store.updateNoteEntry) {
      throw new HttpError(
        501,
        'Editing notes is not supported by the current storage backend.',
        'not_implemented',
      );
    }
    const updated = await this.store.updateNoteEntry(uid, id, noteId, text, Date.now());
    if (!updated) {
      throw new HttpError(404, 'Reflection note not found.', 'not_found');
    }
    const validation = validateNote(text);
    return {
      id: updated.id,
      text: updated.text,
      valid: validation.valid,
      ...(validation.code ? { code: validation.code, reason: validation.reason } : {}),
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
      revisions: updated.revisions,
    };
  }

  async notes(uid: string, idOrToken: string) {
    const { labId: id, opaqueToken } = await this.resolveLabIdForUser(uid, idOrToken);
    const l = this.get(id);
    if (!opaqueToken) {
      await this.assertLabAccess(uid, l, { allowSolvedRead: true });
    }
    if (this.store.listNoteEntries) {
      return (await this.store.listNoteEntries(uid, id)).map((entry) => {
        const validation = validateNote(entry.text);
        return {
          id: entry.id,
          text: entry.text,
          valid: validation.valid,
          ...(validation.code ? { code: validation.code, reason: validation.reason } : {}),
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          revisions: entry.revisions,
        };
      });
    }
    return (await this.store.listNotes(uid, id)).map((text) => ({
      text,
      valid: noteIsValid(text),
    }));
  }

  /** HNT-042: Learners who have solved a lab can submit their own writeup for instructor moderation (unified store + flag redaction). */
  async submitCommunityWriteup(uid: string, id: string, title: string, content: string) {
    const l = this.get(id);
    await this.assertLabAccess(uid, l, { allowSolvedRead: true });
    const p = await this.store.getProgress(uid, id);
    if (!p.solvedAt) {
      throw new HttpError(
        403,
        'You must solve this lab before submitting a community writeup.',
        'solve_required',
      );
    }
    if (Buffer.byteLength(content, 'utf8') > 32 * 1024) {
      throw new HttpError(413, 'Writeup exceeds the 32 KB limit.', 'payload_too_large');
    }
    const cleanTitle = scrubFlagTokens(title.trim()).text;
    const cleanContent = scrubFlagTokens(content.trim()).text;
    const author = await this.store.getUser(uid);
    const now = Date.now();
    const record = {
      id: `wu_${now}_${Math.random().toString(36).slice(2, 8)}`,
      uid,
      labId: id,
      title: cleanTitle,
      content: cleanContent,
      status: 'pending' as const,
      authorName: author?.name,
      authorHandle: author?.handle ?? null,
      upvoterUids: [uid],
      createdAt: now,
      updatedAt: now,
    };
    return this.store.saveCommunityWriteup(record);
  }

  /** HNT-043 / HNT-044 / CHT-029 / CHT-030: List moderated learner writeups (strictly gated on capstone). */
  async listCommunityWriteups(uid: string, role: 'student' | 'staff', id: string) {
    const l = this.get(id);
    await this.assertNotInActiveExam(uid, id, 'Community writeups');
    await this.assertLabAccess(uid, l, { allowSolvedRead: true });
    const p = await this.store.getProgress(uid, id);
    if (l.mode === 'capstone' && role !== 'staff' && !p.solvedAt) {
      throw new HttpError(
        403,
        'Community writeups for capstone assessments unlock only after you solve the challenge.',
        'writeup_locked',
      );
    }
    const all = await this.store.listAllCommunityWriteups({ labId: id });
    if (role === 'staff') return all;
    return all.filter((w) => w.status === 'approved' || w.uid === uid);
  }

  // ===== Admin Operations & Instructor Command Center Helpers (ADM-001..ADM-050) =====

  getMaintenanceState(): MaintenanceState {
    return { ...this.maintenanceState };
  }

  async getMaintenanceStateAsync(): Promise<MaintenanceState> {
    await this.ensurePlatformStateLoaded();
    const fresh = await this.store.getPlatformState<MaintenanceState>(
      LabsService.STATE_KEYS.maintenance,
    );
    if (fresh && typeof fresh.enabled === 'boolean') {
      this.maintenanceState = { ...fresh };
    }
    return { ...this.maintenanceState };
  }

  async setMaintenanceState(
    input: { enabled: boolean; message?: string; eta?: string | null },
    actorUid: string,
  ): Promise<MaintenanceState> {
    await this.ensurePlatformStateLoaded();
    const now = Date.now();
    this.maintenanceState = {
      enabled: input.enabled,
      message: (input.message ?? '').trim(),
      eta: input.eta ? input.eta.trim() : null,
      updatedAt: now,
      updatedBy: actorUid,
    };
    await this.store.setPlatformState(LabsService.STATE_KEYS.maintenance, this.maintenanceState);
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_maintenance_toggled',
      targetId: 'platform',
      metadata: {
        enabled: this.maintenanceState.enabled,
        message: this.maintenanceState.message,
        eta: this.maintenanceState.eta,
      },
      createdAt: now,
    });
    return this.getMaintenanceState();
  }

  /** ADM-030: Publish or unpublish a lab immediately with audit trail & durable platform_state persistence. */
  async setLabPublishOverride(labId: string, published: boolean, actorUid: string) {
    await this.ensurePlatformStateLoaded();
    const spec = this.allCatalogSpecs().find((l) => l.id === labId);
    if (!spec) {
      throw new HttpError(404, 'Lab not found.', 'not_found');
    }
    this.publishOverrides.set(labId, published);
    await this.store.setPlatformState(
      LabsService.STATE_KEYS.publishOverrides,
      Object.fromEntries(this.publishOverrides),
    );
    const now = Date.now();
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_lab_publish_toggled',
      targetId: labId,
      metadata: { published },
      createdAt: now,
    });
    return {
      labId,
      title: spec.title,
      published: this.healthy(labId),
      publishOverride: published,
      updatedAt: now,
    };
  }

  /** ADM-033: Trigger an on-demand health/integrity verification check for a single lab. */
  async runLabHealthCheck(labId: string, actorUid: string) {
    const spec = this.allCatalogSpecs().find((l) => l.id === labId);
    if (!spec) {
      throw new HttpError(404, 'Lab not found.', 'not_found');
    }
    const started = performance.now();
    const checks: { name: string; ok: boolean; err?: string }[] = [];
    if (spec.dir && existsSync(spec.dir)) {
      const briefPath = spec.brief ? join(spec.dir, spec.brief) : null;
      const hasBrief = !briefPath || existsSync(briefPath);
      checks.push({
        name: 'brief',
        ok: hasBrief,
        err: hasBrief ? undefined : `Missing brief file: ${spec.brief}`,
      });
      const hasIntended = existsSync(join(spec.dir, 'verify.intended.ts'));
      checks.push({
        name: 'intended',
        ok: hasIntended,
        err: hasIntended ? undefined : 'Missing verify.intended.ts verifier script',
      });
      const hasNegative = existsSync(join(spec.dir, 'verify.negative.ts'));
      checks.push({
        name: 'negative',
        ok: hasNegative,
        err: hasNegative ? undefined : 'Missing verify.negative.ts verifier script',
      });
    } else {
      checks.push({ name: 'intended', ok: true });
      checks.push({ name: 'negative', ok: true });
    }
    const failed = checks.find((c) => !c.ok);
    const durationMs = Math.max(1, Math.round(performance.now() - started));
    const checkedAt = new Date().toISOString();
    const record: VerifierCheckRecord = {
      ok: !failed,
      at: checkedAt,
      err: failed?.err ?? null,
      failedStep: failed?.name ?? null,
      durationMs,
      steps: {
        intended: checks.find((c) => c.name === 'intended')?.ok === false ? 'fail' : 'pass',
        negative: checks.find((c) => c.name === 'negative')?.ok === false ? 'fail' : 'pass',
      },
    };
    this.liveHealthChecks.set(labId, record);
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_lab_verify_triggered',
      targetId: labId,
      metadata: {
        ok: record.ok,
        failedStep: record.failedStep,
        durationMs: record.durationMs,
      },
      createdAt: Date.now(),
    });
    return {
      labId,
      title: spec.title,
      verifierStatus: record.ok ? ('healthy' as const) : ('failing' as const),
      checkedAt: record.at,
      durationMs: record.durationMs,
      error: record.err ?? null,
      failedStep: record.failedStep ?? null,
      steps: record.steps,
    };
  }

  /** ADM-029..036: Comprehensive lab catalog + verifier health + solve distribution + chapter comparison (O(Progress), zero N+1 reads). */
  async listAdminLabs() {
    await this.ensurePlatformStateLoaded();
    const specs = this.allCatalogSpecs();
    const [users, allProgress] = await Promise.all([
      this.store.listUsers(),
      this.store.listAllProgress(),
    ]);
    const students = users.filter((u) => u.role === 'student');
    const studentIds = new Set(students.map((u) => u.id));
    const health = this.healthSnapshot();
    const healthById = new Map(health.labs.map((h) => [h.id, h]));
    const hintStats = await this.hintAnalytics(0.5, { users, allProgress });
    const hintById = new Map(hintStats.labs.map((h) => [h.labId, h]));

    // Group student progress by labId in O(Progress) — eliminates O(Labs * Students) getProgress() storm.
    const progressByLab = new Map<string, Progress[]>();
    for (const entry of allProgress) {
      if (!studentIds.has(entry.uid)) continue;
      let list = progressByLab.get(entry.labId);
      if (!list) {
        list = [];
        progressByLab.set(entry.labId, list);
      }
      list.push(entry.progress);
    }

    const labs = specs.map((l) => {
      const progresses = progressByLab.get(l.id) ?? [];
      const started = progresses.filter((p) => p.firstOpenAt).length;
      const solvedItems = progresses.filter((p) => p.solvedAt);
      const solved = solvedItems.length;
      const totalMinutes = progresses.reduce((sum, p) => sum + p.activeMinutes, 0);
      const totalWrongs = progresses.reduce((sum, p) => sum + p.wrongSubmits, 0);
      const solveMinutes = solvedItems
        .map((p) => Math.max(0, Math.round(p.activeMinutes * 10) / 10))
        .sort((a, b) => a - b);
      const mid = Math.floor(solveMinutes.length / 2);
      const medianActiveMinutes =
        solveMinutes.length === 0
          ? null
          : solveMinutes.length % 2 === 0
            ? Math.round(((solveMinutes[mid - 1] + solveMinutes[mid]) / 2) * 10) / 10
            : solveMinutes[mid];

      // ADM-035: Solve-time distribution buckets so long tails are visible
      const buckets = [
        { label: '< 5m', count: solveMinutes.filter((m) => m < 5).length },
        { label: '5–15m', count: solveMinutes.filter((m) => m >= 5 && m < 15).length },
        { label: '15–30m', count: solveMinutes.filter((m) => m >= 15 && m < 30).length },
        { label: '30–60m', count: solveMinutes.filter((m) => m >= 30 && m < 60).length },
        { label: '60m+', count: solveMinutes.filter((m) => m >= 60).length },
      ];

      const hRec = healthById.get(l.id);
      const verifierStatus: 'healthy' | 'failing' | 'untested' =
        hRec?.status === 'pass' ? 'healthy' : hRec?.status === 'fail' ? 'failing' : 'untested';
      const hint = hintById.get(l.id);
      const published = this.healthy(l.id);
      const publishOverride = this.publishOverrides.has(l.id)
        ? Boolean(this.publishOverrides.get(l.id))
        : null;

      return {
        id: l.id,
        chapter: l.chapter,
        title: l.title,
        mode: l.mode,
        examOnly: Boolean(l.examOnly),
        class: l.class,
        tags: l.tags,
        published,
        publishOverride,
        verifierStatus,
        checkedAt: hRec?.checkedAt ?? null,
        durationMs: hRec?.durationMs ?? null,
        error: hRec?.error ?? null,
        failedStep: hRec?.failedStep ?? null,
        steps: hRec?.steps ?? { intended: 'unknown', negative: 'unknown' },
        started,
        solved,
        solveRate: started > 0 ? Math.round((solved / started) * 100) / 100 : 0,
        medianActiveMinutes,
        avgActiveMinutes: started > 0 ? Math.round((totalMinutes / started) * 10) / 10 : 0,
        avgWrongSubmits: started > 0 ? Math.round((totalWrongs / started) * 10) / 10 : 0,
        avgHintLevel: hint?.avgHintLevel ?? 0,
        l3Rate: hint?.l3Rate ?? 0,
        highL3Alert: hint?.highL3Alert ?? false,
        solveDurationBuckets: buckets,
      };
    });

    // ADM-036: Chapter-level difficulty comparison
    const chapterNums = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
    const chapters = chapterNums.map((chapter) => {
      const group = labs.filter((l) => l.chapter === chapter);
      const avgSolveRate =
        group.length > 0
          ? Math.round((group.reduce((s, l) => s + l.solveRate, 0) / group.length) * 100) / 100
          : 0;
      const avgL3Rate =
        group.length > 0
          ? Math.round((group.reduce((s, l) => s + l.l3Rate, 0) / group.length) * 100) / 100
          : 0;
      const outlierLabs = group
        .filter((l) => l.highL3Alert || (l.started >= 2 && avgSolveRate - l.solveRate >= 0.25))
        .map((l) => l.id);
      return {
        chapter,
        labCount: group.length,
        publishedCount: group.filter((l) => l.published).length,
        avgSolveRate,
        avgL3Rate,
        outlierLabs,
      };
    });

    return {
      summary: {
        total: labs.length,
        published: labs.filter((l) => l.published).length,
        healthy: labs.filter((l) => l.verifierStatus === 'healthy').length,
        failing: labs.filter((l) => l.verifierStatus === 'failing').length,
        untested: labs.filter((l) => l.verifierStatus === 'untested').length,
        highL3Count: labs.filter((l) => l.highL3Alert).length,
      },
      labs,
      chapters,
    };
  }

  /** ADM-037 / ADM-038: List active running and queued lab instances. */
  listAdminInstances() {
    const now = Date.now();
    const specsById = new Map(this.allCatalogSpecs().map((l) => [l.id, l]));
    const all = [...this.instanceStates.values()];
    const running = all
      .filter((i) => i.state === 'running' || i.state === 'starting')
      .map((i) => ({
        ...i,
        labTitle: specsById.get(i.labId)?.title ?? i.labId,
        remainingSeconds: i.expiresAt ? Math.max(0, Math.floor((i.expiresAt - now) / 1000)) : null,
      }))
      .sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity));
    const queued = all
      .filter((i) => i.state === 'queued')
      .map((i) => ({
        ...i,
        labTitle: specsById.get(i.labId)?.title ?? i.labId,
        waitSeconds: Math.max(0, Math.floor((now - i.updatedAt) / 1000)),
      }))
      .sort((a, b) => a.updatedAt - b.updatedAt);
    return {
      running,
      queued,
      totalRunning: running.length,
      totalQueued: queued.length,
    };
  }

  /** ADM-039: Stop a single active or queued instance with audit log. */
  async stopAdminInstance(instanceId: string, actorUid: string) {
    const now = Date.now();
    let targetKey: string | null = null;
    let target: StoredInstanceState | null = null;
    for (const [k, v] of this.instanceStates.entries()) {
      if (v.instanceId === instanceId) {
        targetKey = k;
        target = v;
        break;
      }
    }
    if (!target || !targetKey) {
      throw new HttpError(404, 'Lab instance not found.', 'not_found');
    }
    const stopped: StoredInstanceState = {
      ...target,
      state: 'stopped',
      expiresAt: now,
      errorMessage: 'Instance stopped by instructor.',
      updatedAt: now,
    };
    this.instanceStates.set(targetKey, stopped);
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_instance_stopped',
      targetId: instanceId,
      metadata: { learnerUid: target.uid, labId: target.labId },
      createdAt: now,
    });
    return { ok: true, instance: stopped };
  }

  /** ADM-040: Extend a running instance TTL within ceiling (max 120 minutes total remaining). */
  async extendAdminInstance(instanceId: string, addMinutes: number, actorUid: string) {
    const now = Date.now();
    let targetKey: string | null = null;
    let target: StoredInstanceState | null = null;
    for (const [k, v] of this.instanceStates.entries()) {
      if (v.instanceId === instanceId) {
        targetKey = k;
        target = v;
        break;
      }
    }
    if (!target || !targetKey || (target.state !== 'running' && target.state !== 'starting')) {
      throw new HttpError(404, 'Running lab instance not found.', 'not_found');
    }
    const maxExpiresAt = now + 120 * 60_000;
    const baseExpiresAt = Math.max(now, target.expiresAt ?? now + 30 * 60_000);
    const nextExpiresAt = Math.min(maxExpiresAt, baseExpiresAt + addMinutes * 60_000);
    const updated: StoredInstanceState = {
      ...target,
      expiresAt: nextExpiresAt,
      updatedAt: now,
    };
    this.instanceStates.set(targetKey, updated);
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_instance_extended',
      targetId: instanceId,
      metadata: {
        learnerUid: target.uid,
        labId: target.labId,
        addMinutes,
        expiresAt: nextExpiresAt,
      },
      createdAt: now,
    });
    return {
      ok: true,
      instance: {
        ...updated,
        remainingSeconds: Math.max(0, Math.floor((nextExpiresAt - now) / 1000)),
      },
    };
  }

  /** Emergency stop-all running/queued lab instances with audit trail. */
  async stopAllAdminInstances(actorUid: string) {
    const now = Date.now();
    let stoppedCount = 0;
    const stoppedIds: string[] = [];
    for (const [k, v] of this.instanceStates.entries()) {
      if (v.state === 'running' || v.state === 'starting' || v.state === 'queued') {
        this.instanceStates.set(k, {
          ...v,
          state: 'stopped',
          expiresAt: now,
          errorMessage: 'All lab instances stopped by administrator.',
          updatedAt: now,
        });
        stoppedIds.push(v.instanceId);
        stoppedCount += 1;
      }
    }
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_stop_all_labs',
      targetId: 'all_instances',
      metadata: { stoppedCount, stoppedIds: stoppedIds.slice(0, 50) },
      createdAt: now,
    });
    return { ok: true, stoppedCount, stoppedAt: now };
  }

  /** ADM-045: Learner submits feedback from a lab page (durably persisted via Schema v5 platform_state). */
  async submitLabFeedback(
    uid: string,
    labId: string,
    input: { category?: LabFeedbackItem['category']; rating?: number; message: string },
  ): Promise<LabFeedbackItem> {
    await this.ensurePlatformStateLoaded();
    const l = this.get(labId);
    await this.assertExamOnlyVisible(uid, l);
    const now = Date.now();
    const item: LabFeedbackItem = {
      id: `fb_${now}_${Math.random().toString(36).slice(2, 8)}`,
      uid,
      labId,
      category: input.category ?? 'other',
      ...(input.rating !== undefined ? { rating: input.rating } : {}),
      message: input.message.trim(),
      resolved: false,
      createdAt: now,
    };
    this.feedbackItems.unshift(item);
    await this.store.setPlatformState(LabsService.STATE_KEYS.feedbackItems, this.feedbackItems);
    return item;
  }

  /** ADM-045 / ADM-046: List learner feedback items for instructors. */
  listAdminFeedback(filter?: { resolved?: boolean; labId?: string }): LabFeedbackItem[] {
    return this.feedbackItems.filter((item) => {
      if (filter?.resolved !== undefined && item.resolved !== filter.resolved) return false;
      if (filter?.labId && item.labId !== filter.labId) return false;
      return true;
    });
  }

  /** Async durable reader for instructor feedback list (hydrates from platform_state). */
  async listAdminFeedbackAsync(filter?: {
    resolved?: boolean;
    labId?: string;
  }): Promise<LabFeedbackItem[]> {
    await this.ensurePlatformStateLoaded();
    const fresh = await this.store.getPlatformState<LabFeedbackItem[]>(
      LabsService.STATE_KEYS.feedbackItems,
    );
    if (Array.isArray(fresh)) {
      this.feedbackItems = fresh.map((item) => ({ ...item }));
    }
    return this.listAdminFeedback(filter);
  }

  /** ADM-046: Mark feedback resolved/unresolved with audit log & durable persistence. */
  async resolveAdminFeedback(
    feedbackId: string,
    actorUid: string,
    resolved: boolean,
    resolutionNote?: string,
  ): Promise<LabFeedbackItem | null> {
    await this.ensurePlatformStateLoaded();
    const item = this.feedbackItems.find((f) => f.id === feedbackId);
    if (!item) return null;
    const now = Date.now();
    item.resolved = resolved;
    item.resolvedBy = resolved ? actorUid : undefined;
    item.resolvedAt = resolved ? now : undefined;
    item.resolutionNote = resolutionNote?.trim() || undefined;
    await this.store.setPlatformState(LabsService.STATE_KEYS.feedbackItems, this.feedbackItems);
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: 'admin_feedback_resolved',
      targetId: feedbackId,
      metadata: { labId: item.labId, learnerUid: item.uid, resolved },
      createdAt: now,
    });
    return { ...item };
  }
}
