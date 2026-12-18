/**
 * @module core/telemetry (server-only)
 *
 * OpenTelemetry W3C Trace Context Level 1 (`traceparent`) propagation,
 * lightweight span collection, and Sentry / error-webhook reporting adapter
 * with automatic secret, token, cookie, and flag scrubbing.
 */
import { randomBytes } from 'node:crypto';
import { redactLogText, redactLogValue } from './logger.ts';

const W3C_TRACEPARENT_RE = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/i;
const ALL_ZERO_TRACE_ID = '00000000000000000000000000000000';
const ALL_ZERO_SPAN_ID = '0000000000000000';
const VALID_TRACE_ID_RE = /^[0-9a-f]{32}$/i;
const VALID_SPAN_ID_RE = /^[0-9a-f]{16}$/i;

export interface ParsedTraceparent {
  version: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  traceFlags: string;
  sampled: boolean;
  raw: string;
}

export type SpanStatus = 'ok' | 'error' | 'unset';

export interface SpanRecord {
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  traceparent: string;
  startedAtMs: number;
  durationMs: number;
  status: SpanStatus;
  attributes: Record<string, unknown>;
  errorMessage?: string;
}

export interface ActiveSpan {
  readonly name: string;
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly traceparent: string;
  setAttribute(key: string, value: unknown): void;
  end(status?: SpanStatus, err?: unknown): SpanRecord;
}

export interface ErrorReportContext {
  service?: string;
  traceId?: string;
  spanId?: string;
  traceparent?: string;
  requestId?: string;
  uid?: string;
  method?: string;
  path?: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  secrets?: readonly (string | undefined)[];
}

export interface ReportedErrorEvent {
  eventId: string;
  timestamp: string;
  service: string;
  name: string;
  message: string;
  traceId?: string;
  spanId?: string;
  traceparent?: string;
  requestId?: string;
  uid?: string;
  method?: string;
  path?: string;
  tags: Record<string, string>;
  extra: Record<string, unknown>;
  forwarded: boolean;
}

export type ErrorReporterTransport = (event: ReportedErrorEvent) => Promise<void> | void;

const MAX_RECORDED_SPANS = 500;
const recordedSpans: SpanRecord[] = [];
let customErrorTransport: ErrorReporterTransport | null = null;
let globalOtlpExporter: OtlpTraceExporter | null = null;

export interface OtlpAttributeValue {
  stringValue?: string;
  intValue?: string;
  doubleValue?: number;
  boolValue?: boolean;
}

export interface OtlpKeyValue {
  key: string;
  value: OtlpAttributeValue;
}

export interface OtlpSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  kind: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  attributes: OtlpKeyValue[];
  status: {
    code: number;
    message?: string;
  };
}

export interface OtlpTracePayload {
  resourceSpans: Array<{
    resource: {
      attributes: OtlpKeyValue[];
    };
    scopeSpans: Array<{
      scope: {
        name: string;
        version: string;
      };
      spans: OtlpSpan[];
    }>;
  }>;
}

export interface OtlpExportOptions {
  endpoint?: string;
  headers?: Record<string, string>;
  serviceName?: string;
  serviceVersion?: string;
  environment?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface OtlpExportResult {
  ok: boolean;
  exported: number;
  skipped?: boolean;
  status?: number;
  error?: string;
}

export interface OtlpTraceExporterOptions extends OtlpExportOptions {
  maxQueueSize?: number;
  maxBatchSize?: number;
  flushIntervalMs?: number;
  autoFlush?: boolean;
}

/** Generate a W3C-compliant 16-byte (32 lowercase hex chars) non-zero trace ID. */
export function generateTraceId(): string {
  let id = randomBytes(16).toString('hex');
  while (id === ALL_ZERO_TRACE_ID) {
    id = randomBytes(16).toString('hex');
  }
  return id;
}

/** Generate a W3C-compliant 8-byte (16 lowercase hex chars) non-zero span ID. */
export function generateSpanId(): string {
  let id = randomBytes(8).toString('hex');
  while (id === ALL_ZERO_SPAN_ID) {
    id = randomBytes(8).toString('hex');
  }
  return id;
}

/** Format a W3C `traceparent` header value (`00-<traceId>-<spanId>-<flags>`). */
export function formatTraceparent(ctx: {
  traceId: string;
  spanId: string;
  traceFlags?: string;
}): string {
  const traceId = VALID_TRACE_ID_RE.test(ctx.traceId)
    ? ctx.traceId.toLowerCase()
    : generateTraceId();
  const spanId = VALID_SPAN_ID_RE.test(ctx.spanId) ? ctx.spanId.toLowerCase() : generateSpanId();
  const flags = /^[0-9a-f]{2}$/i.test(ctx.traceFlags ?? '')
    ? (ctx.traceFlags as string).toLowerCase()
    : '01';
  return `00-${traceId}-${spanId}-${flags}`;
}

/** Parse and validate a W3C `traceparent` header value. Returns null if absent or malformed. */
export function parseTraceparent(header: string | string[] | undefined): ParsedTraceparent | null {
  const rawVal = Array.isArray(header) ? header[0] : header;
  if (typeof rawVal !== 'string') return null;
  const trimmed = rawVal.trim();
  const m = W3C_TRACEPARENT_RE.exec(trimmed);
  if (!m) return null;
  const version = m[1].toLowerCase();
  const traceId = m[2].toLowerCase();
  const spanId = m[3].toLowerCase();
  const traceFlags = m[4].toLowerCase();
  if (version === 'ff') return null;
  if (traceId === ALL_ZERO_TRACE_ID || spanId === ALL_ZERO_SPAN_ID) return null;
  const sampled = (Number.parseInt(traceFlags, 16) & 0x01) === 1;
  return {
    version,
    traceId,
    spanId,
    traceFlags,
    sampled,
    raw: `${version}-${traceId}-${spanId}-${traceFlags}`,
  };
}

/**
 * Extract incoming W3C `traceparent` (preserving `traceId` and creating a new server child `spanId`),
 * or mint a new root trace context when none is provided.
 */
export function extractOrCreateTraceparent(
  headers: Record<string, string | string[] | undefined>,
): ParsedTraceparent {
  const raw = headers['traceparent'] ?? headers['Traceparent'];
  const parsed = parseTraceparent(raw);
  const childSpanId = generateSpanId();
  if (parsed) {
    const rawChild = formatTraceparent({
      traceId: parsed.traceId,
      spanId: childSpanId,
      traceFlags: parsed.traceFlags,
    });
    return {
      version: '00',
      traceId: parsed.traceId,
      spanId: childSpanId,
      parentSpanId: parsed.spanId,
      traceFlags: parsed.traceFlags,
      sampled: parsed.sampled,
      raw: rawChild,
    };
  }
  const traceId = generateTraceId();
  const rawNew = formatTraceparent({ traceId, spanId: childSpanId, traceFlags: '01' });
  return {
    version: '00',
    traceId,
    spanId: childSpanId,
    traceFlags: '01',
    sampled: true,
    raw: rawNew,
  };
}

/**
 * Build downstream HTTP headers propagating W3C `traceparent` (new child span sharing `traceId`),
 * plus `x-trace-id` and optional `x-request-id`.
 */
export function buildOutboundTraceHeaders(
  ctx: {
    traceparent?: string;
    traceId?: string;
    requestId?: string;
  } = {},
  extra: Record<string, string> = {},
): Record<string, string> {
  const parsed = parseTraceparent(ctx.traceparent);
  const traceId =
    parsed?.traceId ??
    (ctx.traceId && VALID_TRACE_ID_RE.test(ctx.traceId)
      ? ctx.traceId.toLowerCase()
      : generateTraceId());
  const traceFlags = parsed?.traceFlags ?? '01';
  const childSpanId = generateSpanId();
  const traceparent = formatTraceparent({ traceId, spanId: childSpanId, traceFlags });

  const out: Record<string, string> = {
    ...extra,
    traceparent,
    'x-trace-id': traceId,
  };
  if (ctx.requestId) {
    out['x-request-id'] = ctx.requestId;
  }
  return out;
}

/** Start a lightweight trace span and record its scrubbed completion in the in-process ring buffer. */
export function startSpan(
  name: string,
  attrs: Record<string, unknown> = {},
  parent?: { traceId?: string; spanId?: string; traceparent?: string; traceFlags?: string },
): ActiveSpan {
  const parsedParent = parseTraceparent(parent?.traceparent);
  const traceId =
    parsedParent?.traceId ??
    (parent?.traceId && VALID_TRACE_ID_RE.test(parent.traceId)
      ? parent.traceId.toLowerCase()
      : generateTraceId());
  const parentSpanId =
    parsedParent?.spanId ??
    (parent?.spanId && VALID_SPAN_ID_RE.test(parent.spanId)
      ? parent.spanId.toLowerCase()
      : undefined);
  const traceFlags = parsedParent?.traceFlags ?? parent?.traceFlags ?? '01';
  const spanId = generateSpanId();
  const traceparent = formatTraceparent({ traceId, spanId, traceFlags });
  const startedAtMs = Date.now();
  const startPerf = performance.now();
  const attributes: Record<string, unknown> = { ...attrs };
  let finished: SpanRecord | null = null;

  return {
    name,
    traceId,
    spanId,
    parentSpanId,
    traceparent,
    setAttribute(key: string, value: unknown) {
      if (finished) return;
      attributes[key] = value;
    },
    end(status: SpanStatus = 'ok', err?: unknown): SpanRecord {
      if (finished) return finished;
      const durationMs = Math.max(0, Math.round((performance.now() - startPerf) * 100) / 100);
      const cleanAttrs = redactLogValue(attributes) as Record<string, unknown>;
      const errorMessage =
        err !== undefined
          ? redactLogText(err instanceof Error ? `${err.name}: ${err.message}` : String(err))
          : undefined;
      const finalStatus: SpanStatus = err !== undefined && status === 'ok' ? 'error' : status;
      finished = {
        name,
        traceId,
        spanId,
        ...(parentSpanId ? { parentSpanId } : {}),
        traceparent,
        startedAtMs,
        durationMs,
        status: finalStatus,
        attributes: cleanAttrs,
        ...(errorMessage ? { errorMessage } : {}),
      };
      recordedSpans.push(finished);
      if (recordedSpans.length > MAX_RECORDED_SPANS) {
        recordedSpans.splice(0, recordedSpans.length - MAX_RECORDED_SPANS);
      }
      const exporter = getOrInitGlobalOtlpExporter();
      if (exporter) {
        exporter.enqueue(finished);
      }
      return finished;
    },
  };
}

/** Parse W3C/OTEL `OTEL_EXPORTER_OTLP_HEADERS` (`k1=v1,k2=v2`) into a header dictionary. */
export function parseOtlpHeaders(raw?: string): Record<string, string> {
  if (!raw || typeof raw !== 'string') return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

/** Normalize an OTLP base endpoint (e.g. `https://otel.example.com` -> `https://otel.example.com/v1/traces`). */
export function resolveOtlpTracesUrl(endpoint: string): string | null {
  const trimmed = endpoint.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    const cleanPath = u.pathname.replace(/\/+$/, '');
    if (!cleanPath.endsWith('/v1/traces')) {
      u.pathname = `${cleanPath}/v1/traces`;
    }
    return u.toString();
  } catch {
    return null;
  }
}

function toOtlpAttribute(key: string, value: unknown): OtlpKeyValue | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') {
    return { key, value: { boolValue: value } };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    if (Number.isInteger(value)) {
      return { key, value: { intValue: String(value) } };
    }
    return { key, value: { doubleValue: value } };
  }
  if (typeof value === 'string') {
    return { key, value: { stringValue: value } };
  }
  try {
    return { key, value: { stringValue: JSON.stringify(value) } };
  } catch {
    return { key, value: { stringValue: String(value) } };
  }
}

function spanStatusToOtlpCode(status: SpanStatus): number {
  if (status === 'ok') return 1; // STATUS_CODE_OK
  if (status === 'error') return 2; // STATUS_CODE_ERROR
  return 0; // STATUS_CODE_UNSET
}

/** Build a spec-compliant OpenTelemetry OTLP/HTTP JSON `resourceSpans` payload. */
export function buildOtlpTracePayload(
  spans: readonly SpanRecord[],
  opts: { serviceName?: string; serviceVersion?: string; environment?: string } = {},
): OtlpTracePayload {
  const serviceName =
    opts.serviceName?.trim() || process.env.OTEL_SERVICE_NAME?.trim() || 'try2at-portal';
  const serviceVersion = opts.serviceVersion?.trim() || '1.0.0';
  const environment = opts.environment?.trim() || process.env.NODE_ENV || 'development';

  const otlpSpans: OtlpSpan[] = spans.map((s) => {
    const startMs = Math.max(0, Math.round(s.startedAtMs));
    const durNanos = BigInt(Math.max(0, Math.round(s.durationMs * 1_000_000)));
    const startNanos = BigInt(startMs) * 1_000_000n;
    const endNanos = startNanos + durNanos;

    const cleanAttrs = redactLogValue(s.attributes) as Record<string, unknown>;
    const attributes: OtlpKeyValue[] = [];
    for (const [k, v] of Object.entries(cleanAttrs)) {
      const attr = toOtlpAttribute(k, v);
      if (attr) attributes.push(attr);
    }

    return {
      traceId: s.traceId,
      spanId: s.spanId,
      ...(s.parentSpanId ? { parentSpanId: s.parentSpanId } : {}),
      name: s.name,
      kind: 2, // SPAN_KIND_SERVER
      startTimeUnixNano: startNanos.toString(),
      endTimeUnixNano: endNanos.toString(),
      attributes,
      status: {
        code: spanStatusToOtlpCode(s.status),
        ...(s.errorMessage ? { message: redactLogText(s.errorMessage) } : {}),
      },
    };
  });

  return {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: serviceName } },
            { key: 'service.version', value: { stringValue: serviceVersion } },
            { key: 'deployment.environment', value: { stringValue: environment } },
          ],
        },
        scopeSpans: [
          {
            scope: {
              name: 'try2at.telemetry',
              version: '1.0.0',
            },
            spans: otlpSpans,
          },
        ],
      },
    ],
  };
}

/**
 * Export completed W3C spans to an OpenTelemetry OTLP/HTTP JSON collector.
 * Never throws; network and HTTP errors are captured in the returned result.
 */
export async function exportSpansToOtlp(
  spans: readonly SpanRecord[],
  opts: OtlpExportOptions = {},
): Promise<OtlpExportResult> {
  if (spans.length === 0) {
    return { ok: true, exported: 0, skipped: true };
  }

  const rawEndpoint = opts.endpoint ?? process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? '';
  const url = resolveOtlpTracesUrl(rawEndpoint);
  if (!url) {
    return { ok: true, exported: 0, skipped: true };
  }

  const envHeaders = parseOtlpHeaders(process.env.OTEL_EXPORTER_OTLP_HEADERS);
  const mergedHeaders: Record<string, string> = {
    ...envHeaders,
    ...(opts.headers ?? {}),
    'content-type': 'application/json',
  };

  const payload = buildOtlpTracePayload(spans, {
    serviceName: opts.serviceName,
    serviceVersion: opts.serviceVersion,
    environment: opts.environment,
  });

  const fetchFn = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 3000;

  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: mergedHeaders,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return {
        ok: false,
        exported: 0,
        status: res.status,
        error: `OTLP collector responded with HTTP ${res.status}`,
      };
    }
    return { ok: true, exported: spans.length, status: res.status };
  } catch (err) {
    return {
      ok: false,
      exported: 0,
      error: redactLogText(err instanceof Error ? err.message : String(err)),
    };
  }
}

/**
 * Bounded, non-blocking OpenTelemetry OTLP/HTTP JSON span batcher & exporter.
 * Designed for production Node.js services with clean `flush()` / `shutdown()` lifecycle hooks.
 */
export class OtlpTraceExporter {
  private readonly queue: SpanRecord[] = [];
  private readonly maxQueueSize: number;
  private readonly maxBatchSize: number;
  private readonly autoFlush: boolean;
  private readonly exportOpts: OtlpExportOptions;
  private timer: ReturnType<typeof setInterval> | null = null;
  private inflight: Promise<OtlpExportResult> | null = null;
  private droppedCount = 0;

  constructor(opts: OtlpTraceExporterOptions = {}) {
    this.maxQueueSize = Math.max(1, opts.maxQueueSize ?? 512);
    this.maxBatchSize = Math.max(1, Math.min(this.maxQueueSize, opts.maxBatchSize ?? 64));
    this.autoFlush = opts.autoFlush !== false;
    this.exportOpts = {
      endpoint: opts.endpoint,
      headers: opts.headers,
      serviceName: opts.serviceName,
      serviceVersion: opts.serviceVersion,
      environment: opts.environment,
      timeoutMs: opts.timeoutMs,
      fetchImpl: opts.fetchImpl,
    };

    const flushIntervalMs = opts.flushIntervalMs ?? 5000;
    if (this.autoFlush && flushIntervalMs > 0) {
      this.timer = setInterval(() => {
        void this.flush();
      }, flushIntervalMs);
      this.timer.unref?.();
    }
  }

  enqueue(span: SpanRecord): void {
    if (this.queue.length >= this.maxQueueSize) {
      this.queue.shift();
      this.droppedCount += 1;
    }
    this.queue.push(span);
    if (this.autoFlush && this.queue.length >= this.maxBatchSize && !this.inflight) {
      void this.flush();
    }
  }

  pendingCount(): number {
    return this.queue.length;
  }

  getDroppedCount(): number {
    return this.droppedCount;
  }

  async flush(): Promise<OtlpExportResult> {
    if (this.inflight) {
      await this.inflight;
    }
    if (this.queue.length === 0) {
      return { ok: true, exported: 0, skipped: true };
    }

    const drain = async (): Promise<OtlpExportResult> => {
      let totalExported = 0;
      let lastResult: OtlpExportResult = { ok: true, exported: 0 };

      while (this.queue.length > 0) {
        const batch = this.queue.splice(0, this.maxBatchSize);
        const res = await exportSpansToOtlp(batch, this.exportOpts);
        lastResult = res;
        if (!res.ok) {
          return { ...res, exported: totalExported };
        }
        totalExported += res.exported;
      }

      return { ...lastResult, ok: true, exported: totalExported };
    };

    const p = drain().finally(() => {
      if (this.inflight === p) this.inflight = null;
    });
    this.inflight = p;
    return p;
  }

  async shutdown(): Promise<OtlpExportResult> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return this.flush();
  }
}

function getOrInitGlobalOtlpExporter(): OtlpTraceExporter | null {
  if (globalOtlpExporter) return globalOtlpExporter;
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
  if (!endpoint) return null;
  globalOtlpExporter = new OtlpTraceExporter({ endpoint });
  return globalOtlpExporter;
}

/** Configure or clear the process-wide OTLP trace exporter used by `startSpan().end()`. */
export function setGlobalOtlpExporter(exporter: OtlpTraceExporter | null): void {
  globalOtlpExporter = exporter;
}

/** Read the currently configured process-wide OTLP trace exporter (if any). */
export function getGlobalOtlpExporter(): OtlpTraceExporter | null {
  return globalOtlpExporter;
}

/** Flush any buffered spans in the global OTLP exporter (ideal for graceful SIGTERM shutdown). */
export async function flushTelemetry(): Promise<OtlpExportResult> {
  if (!globalOtlpExporter) return { ok: true, exported: 0, skipped: true };
  return globalOtlpExporter.flush();
}

/** Read recently completed spans (most recent last). */
export function getRecordedSpans(limit = 100): SpanRecord[] {
  const safeLimit = Math.max(1, Math.min(MAX_RECORDED_SPANS, Math.floor(limit)));
  return recordedSpans.slice(-safeLimit).map((s) => ({
    ...s,
    attributes: { ...s.attributes },
  }));
}

/** Clear recorded spans (primarily for test isolation). */
export function clearRecordedSpans(): void {
  recordedSpans.length = 0;
}

/** Register an optional custom error-reporting transport (e.g. in tests or custom APM sinks). */
export function setErrorReporterTransport(transport: ErrorReporterTransport | null): void {
  customErrorTransport = transport;
}

function buildSentryStoreEndpoint(dsn: string): { url: string; authHeader: string } | null {
  try {
    const u = new URL(dsn);
    const key = u.username;
    const projectId = u.pathname.replace(/^\/+/, '').split('/')[0];
    if (!key || !projectId) return null;
    const url = `${u.protocol}//${u.host}/api/${projectId}/store/`;
    const authHeader = `Sentry sentry_version=7, sentry_client=try2at-telemetry/1.0, sentry_key=${key}`;
    return { url, authHeader };
  } catch {
    return null;
  }
}

/**
 * Scrub secrets, flags, cookies, and tokens from an error and optionally forward
 * a structured event to Sentry (`SENTRY_DSN`), `ERROR_WEBHOOK_URL`, or a custom transport.
 * Never throws and never leaks sensitive tokens.
 */
export async function reportError(
  err: unknown,
  ctx: ErrorReportContext = {},
): Promise<ReportedErrorEvent> {
  const secrets = ctx.secrets ?? [];
  const rawName = err instanceof Error ? err.name : 'Error';
  const rawMessage = err instanceof Error ? err.message : String(err);

  const cleanName = redactLogText(rawName, secrets);
  const cleanMessage = redactLogText(rawMessage, secrets);
  const cleanPath = ctx.path ? redactLogText(ctx.path, secrets) : undefined;
  const cleanTags = (redactLogValue(ctx.tags ?? {}, secrets) ?? {}) as Record<string, string>;
  const cleanExtra = (redactLogValue(ctx.extra ?? {}, secrets) ?? {}) as Record<string, unknown>;

  const event: ReportedErrorEvent = {
    eventId: randomBytes(16).toString('hex'),
    timestamp: new Date().toISOString(),
    service: ctx.service ?? 'portal',
    name: cleanName,
    message: cleanMessage,
    ...(ctx.traceId ? { traceId: ctx.traceId } : {}),
    ...(ctx.spanId ? { spanId: ctx.spanId } : {}),
    ...(ctx.traceparent ? { traceparent: ctx.traceparent } : {}),
    ...(ctx.requestId ? { requestId: ctx.requestId } : {}),
    ...(ctx.uid ? { uid: ctx.uid } : {}),
    ...(ctx.method ? { method: ctx.method } : {}),
    ...(cleanPath ? { path: cleanPath } : {}),
    tags: cleanTags,
    extra: cleanExtra,
    forwarded: false,
  };

  if (customErrorTransport) {
    try {
      await customErrorTransport(event);
      event.forwarded = true;
    } catch {
      // Never let telemetry transport break request handling
    }
    return event;
  }

  const sentryDsn = process.env.SENTRY_DSN?.trim();
  const webhookUrl = process.env.ERROR_WEBHOOK_URL?.trim();

  if (sentryDsn) {
    const target = buildSentryStoreEndpoint(sentryDsn);
    if (target) {
      try {
        const res = await fetch(target.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-sentry-auth': target.authHeader,
          },
          body: JSON.stringify({
            event_id: event.eventId,
            timestamp: event.timestamp,
            level: 'error',
            platform: 'node',
            server_name: event.service,
            exception: {
              values: [{ type: event.name, value: event.message }],
            },
            tags: {
              ...event.tags,
              ...(event.traceId ? { trace_id: event.traceId } : {}),
              ...(event.requestId ? { request_id: event.requestId } : {}),
            },
            extra: event.extra,
          }),
          signal: AbortSignal.timeout(2500),
        });
        event.forwarded = res.ok;
      } catch {
        // Swallow network failures in telemetry
      }
    }
  } else if (webhookUrl && /^https?:\/\//i.test(webhookUrl)) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(2500),
      });
      event.forwarded = res.ok;
    } catch {
      // Swallow network failures in telemetry
    }
  }

  return event;
}
