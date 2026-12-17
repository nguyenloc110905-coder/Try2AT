/**
 * @module core/logger (server-only)
 *
 * OBS-001 / OBS-002 / OBS-005 / OBS-006 / OBS-007 / OBS-008 / OBS-009 / SEC-053:
 * Structured JSON logger with dynamic log levels, distributed trace context propagation,
 * and automatic redaction of secrets, flags, auth tokens, cookies, passwords, and PII.
 */
import { randomUUID } from 'node:crypto';
import { redactFlags } from './crypto.ts';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface TraceContext {
  requestId: string;
  traceId: string;
}

export interface LogEntry {
  ts: string;
  level: LogLevel;
  service: string;
  msg: string;
  requestId?: string;
  traceId?: string;
  event?: string;
  [key: string]: unknown;
}

export interface LoggerOptions {
  service: string;
  level?: LogLevel;
  secrets?: readonly (string | undefined)[];
  sink?: (entry: LogEntry, serialized: string) => void;
  context?: Record<string, unknown>;
  /** Redact email addresses in debug logs (default: true). */
  redactEmailsInDebug?: boolean;
  /** Redact email addresses across all log levels (default: false). */
  redactEmailsAlways?: boolean;
}

const SENSITIVE_KEY_RE =
  /^(authorization|cookie|set-cookie|x-internal-key|x-api-key|password|passwd|pwd|secret|token|access_token|refresh_token|id_token|api_?key|master_?secret|lab_?secret|private_?key|client_?secret|firebase_service_account_json|psess|session_?token|credential|credentials)$/i;

const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{6,}\b/gi;
const API_TOKEN_RE = /\btry2at_[A-Za-z0-9_-]{8,128}\b/gi;
const COOKIE_SECRET_RE = /\b(psess|session|connect\.sid|__session)=([^;\s,"']+)/gi;
const KV_SECRET_RE =
  /\b(password|passwd|pwd|secret|token|x-internal-key|authorization|api_key|apikey)\s*[:=]\s*([^\s,;}"']+)/gi;
const PRIVATE_KEY_RE =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;
const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

const SAFE_TRACE_ID_RE = /^[a-zA-Z0-9_.-]{1,128}$/;

let globalLogLevelOverride: LogLevel | null = null;

export function parseLogLevel(raw: string | undefined, fallback: LogLevel = 'info'): LogLevel {
  const norm = (raw ?? '').trim().toLowerCase();
  if (norm === 'debug' || norm === 'info' || norm === 'warn' || norm === 'error') {
    return norm;
  }
  return fallback;
}

/** OBS-007: Change the active runtime log level dynamically without redeploying. */
export function setGlobalLogLevel(level: LogLevel | null): void {
  globalLogLevelOverride = level;
}

export function getGlobalLogLevel(): LogLevel {
  if (globalLogLevelOverride) return globalLogLevelOverride;
  return parseLogLevel(process.env.LOG_LEVEL, 'info');
}

/** OBS-005 / OBS-006: Extract or mint trace & request correlation IDs from HTTP headers. */
export function extractTraceContext(
  headers: Record<string, string | string[] | undefined>,
): TraceContext {
  const pick = (name: string): string | undefined => {
    const v = headers[name] ?? headers[name.toLowerCase()];
    const raw = Array.isArray(v) ? v[0] : v;
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    return SAFE_TRACE_ID_RE.test(trimmed) ? trimmed : undefined;
  };

  let traceFromParent: string | undefined;
  const rawTraceparent = headers['traceparent'];
  const tp = Array.isArray(rawTraceparent) ? rawTraceparent[0] : rawTraceparent;
  if (typeof tp === 'string') {
    const m = /^[0-9a-f]{2}-([0-9a-f]{32})-[0-9a-f]{16}-[0-9a-f]{2}$/i.exec(tp.trim());
    if (m) traceFromParent = m[1].toLowerCase();
  }

  const requestId = pick('x-request-id') ?? randomUUID();
  const traceId = pick('x-trace-id') ?? traceFromParent ?? requestId;
  return { requestId, traceId };
}

/** OBS-006: Inject trace headers when calling downstream services (e.g. orchestrator or lab). */
export function injectTraceHeaders(
  ctx: Partial<TraceContext>,
  extra: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = { ...extra };
  if (ctx.requestId) out['x-request-id'] = ctx.requestId;
  if (ctx.traceId) out['x-trace-id'] = ctx.traceId;
  return out;
}

/** OBS-008 / OBS-009 / SEC-053: Scrub flags, secrets, bearer tokens, cookies, keys, and optional PII from text. */
export function redactLogText(
  input: string,
  secrets: readonly (string | undefined)[] = [],
  opts: { redactEmails?: boolean } = {},
): string {
  let out = redactFlags(input);
  out = out.replace(PRIVATE_KEY_RE, '[REDACTED_PRIVATE_KEY]');
  out = out.replace(BEARER_RE, 'Bearer [REDACTED]');
  out = out.replace(API_TOKEN_RE, 'try2at_[REDACTED]');
  out = out.replace(COOKIE_SECRET_RE, '$1=[REDACTED]');
  out = out.replace(KV_SECRET_RE, '$1=[REDACTED]');
  if (opts.redactEmails) {
    out = out.replace(EMAIL_RE, '[REDACTED_EMAIL]');
  }
  for (const s of secrets) {
    if (s && s.length >= 8) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  return out;
}

/** Recursively clone and redact sensitive keys and values from structured log metadata. */
export function redactLogValue(
  value: unknown,
  secrets: readonly (string | undefined)[] = [],
  opts: { redactEmails?: boolean } = {},
  seen = new WeakSet<object>(),
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return redactLogText(value, secrets, opts);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactLogText(value.message, secrets, opts),
    };
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    return value.map((item) => redactLogValue(item, secrets, opts, seen));
  }
  if (typeof value === 'object') {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactLogValue(v, secrets, opts, seen);
      }
    }
    return out;
  }
  return redactLogText(String(value), secrets, opts);
}

export class StructuredLogger {
  private readonly service: string;
  private levelOverride: LogLevel | undefined;
  private readonly secrets: readonly (string | undefined)[];
  private readonly sink: (entry: LogEntry, serialized: string) => void;
  private readonly baseContext: Record<string, unknown>;
  private readonly redactEmailsInDebug: boolean;
  private readonly redactEmailsAlways: boolean;

  constructor(opts: LoggerOptions) {
    this.service = opts.service;
    this.levelOverride = opts.level;
    this.secrets = opts.secrets ?? [];
    this.baseContext = opts.context ? { ...opts.context } : {};
    this.redactEmailsInDebug = opts.redactEmailsInDebug ?? true;
    this.redactEmailsAlways = opts.redactEmailsAlways ?? false;
    this.sink =
      opts.sink ??
      ((entry, serialized) => {
        if (entry.level === 'error') {
          console.error(serialized);
        } else if (entry.level === 'warn') {
          console.warn(serialized);
        } else {
          console.log(serialized);
        }
      });
  }

  setLevel(level: LogLevel | undefined): void {
    this.levelOverride = level;
  }

  getLevel(): LogLevel {
    return this.levelOverride ?? getGlobalLogLevel();
  }

  child(context: Record<string, unknown>): StructuredLogger {
    return new StructuredLogger({
      service: this.service,
      level: this.levelOverride,
      secrets: this.secrets,
      sink: this.sink,
      context: { ...this.baseContext, ...context },
      redactEmailsInDebug: this.redactEmailsInDebug,
      redactEmailsAlways: this.redactEmailsAlways,
    });
  }

  log(level: LogLevel, msg: string, fields: Record<string, unknown> = {}): LogEntry | null {
    if (LEVEL_RANK[level] < LEVEL_RANK[this.getLevel()]) {
      return null;
    }

    const redactEmails = this.redactEmailsAlways || (level === 'debug' && this.redactEmailsInDebug);
    const mergedFields = { ...this.baseContext, ...fields };
    const cleanFields = redactLogValue(mergedFields, this.secrets, {
      redactEmails,
    }) as Record<string, unknown>;

    const entry: LogEntry = {
      ...cleanFields,
      ts: new Date().toISOString(),
      level,
      service: this.service,
      msg: redactLogText(msg, this.secrets, { redactEmails }),
    };

    const serialized = redactLogText(JSON.stringify(entry), this.secrets, { redactEmails });
    this.sink(entry, serialized);
    return entry;
  }

  debug(msg: string, fields?: Record<string, unknown>): LogEntry | null {
    return this.log('debug', msg, fields);
  }

  info(msg: string, fields?: Record<string, unknown>): LogEntry | null {
    return this.log('info', msg, fields);
  }

  warn(msg: string, fields?: Record<string, unknown>): LogEntry | null {
    return this.log('warn', msg, fields);
  }

  error(msg: string, fields?: Record<string, unknown>): LogEntry | null {
    return this.log('error', msg, fields);
  }
}

export function createLogger(opts: LoggerOptions): StructuredLogger {
  return new StructuredLogger(opts);
}
