/**
 * BOT-026 / BOT-027 / BOT-028 / BOT-029:
 * Structured JSON audit logging (with strict cookie/secret/HTML redaction),
 * operational metrics aggregation, and high-failure-rate alerting.
 */
import { redactFlags } from '../../core/crypto.ts';

export interface BotRunLog {
  id: string;
  labId: string;
  tenantId: string;
  url: string;
  scenario: string;
  ok: boolean;
  status: 'completed' | 'failed' | 'blocked' | 'timed_out';
  durationMs: number;
  error?: string;
  ts: number;
}

export interface BotMetricsSnapshot {
  totalRuns: number;
  succeeded: number;
  failed: number;
  blocked: number;
  timedOut: number;
  failureRate: number;
  avgDurationMs: number;
  p95DurationMs: number;
  queueDepth: number;
  activeBrowsers: number;
  orphanProcessesCleaned: number;
}

export interface BotAlert {
  code: 'HIGH_FAILURE_RATE';
  severity: 'warning' | 'critical';
  message: string;
  failureRate: number;
  totalRuns: number;
  ts: number;
}

const SENSITIVE_PATTERNS: readonly RegExp[] = [
  /(?:cookie|set-cookie|authorization|x-internal-key)\s*[:=]\s*[^\s;,\n]+/gi,
  /\b(?:bot_admin_[a-z0-9_]+|try2at_sess|hr_session|sessionid|connect\.sid)=[^\s;,\n]+/gi,
  /bearer\s+[a-z0-9._-]+/gi,
  /<html[\s\S]*$/i,
  /<body[\s\S]*$/i,
];

/**
 * BOT-027: Scrub cookies, auth tokens, flags, and HTML bodies before any log entry is persisted.
 */
export function scrubBotLogText(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let out = redactFlags(String(raw));
  for (const re of SENSITIVE_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out.slice(0, 240);
}

/** Strip query secrets/cookies from logged URLs while preserving path/origin for auditability. */
export function scrubBotUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/cookie|token|secret|auth|session|key|pass/i.test(key)) {
        parsed.searchParams.set(key, 'REDACTED');
      }
    }
    return redactFlags(parsed.toString()).slice(0, 512);
  } catch {
    return '[INVALID_URL]';
  }
}

export interface TelemetryAlertConfig {
  failureRateThreshold?: number;
  minSampleSize?: number;
  onAlert?: (alert: BotAlert) => void;
}

export class BotTelemetry {
  private readonly logs: BotRunLog[] = [];
  private readonly durations: number[] = [];
  private readonly alerts: BotAlert[] = [];
  private readonly maxLogs: number;
  private readonly failureRateThreshold: number;
  private readonly minSampleSize: number;
  private readonly onAlert?: (alert: BotAlert) => void;

  private totalRuns = 0;
  private succeeded = 0;
  private failed = 0;
  private blocked = 0;
  private timedOut = 0;
  private orphanProcessesCleaned = 0;

  constructor(opts: TelemetryAlertConfig & { maxLogs?: number } = {}) {
    this.maxLogs = opts.maxLogs ?? 500;
    this.failureRateThreshold = opts.failureRateThreshold ?? 0.35;
    this.minSampleSize = opts.minSampleSize ?? 5;
    this.onAlert = opts.onAlert;
  }

  record(raw: BotRunLog): BotRunLog {
    const sanitized: BotRunLog = {
      id: raw.id,
      labId: raw.labId,
      tenantId: raw.tenantId,
      url: scrubBotUrlForLog(raw.url),
      scenario: raw.scenario,
      ok: raw.ok,
      status: raw.status,
      durationMs: Math.max(0, Math.round(raw.durationMs)),
      error: scrubBotLogText(raw.error),
      ts: raw.ts,
    };

    this.logs.push(sanitized);
    if (this.logs.length > this.maxLogs) this.logs.shift();

    this.durations.push(sanitized.durationMs);
    if (this.durations.length > 500) this.durations.shift();

    this.totalRuns += 1;
    if (sanitized.ok) this.succeeded += 1;
    else {
      this.failed += 1;
      if (sanitized.status === 'blocked') this.blocked += 1;
      if (sanitized.status === 'timed_out') this.timedOut += 1;
    }

    this.evaluateAlerts();
    return sanitized;
  }

  recordOrphanCleaned(count = 1): void {
    this.orphanProcessesCleaned += count;
  }

  private evaluateAlerts(): void {
    if (this.totalRuns < this.minSampleSize) return;
    const rate = this.failed / this.totalRuns;
    if (rate >= this.failureRateThreshold) {
      const alert: BotAlert = {
        code: 'HIGH_FAILURE_RATE',
        severity: rate >= 0.7 ? 'critical' : 'warning',
        message: `Admin Bot failure rate ${(rate * 100).toFixed(1)}% exceeded threshold ${(this.failureRateThreshold * 100).toFixed(0)}% (${this.failed}/${this.totalRuns} runs).`,
        failureRate: Math.round(rate * 1000) / 1000,
        totalRuns: this.totalRuns,
        ts: Date.now(),
      };
      this.alerts.push(alert);
      if (this.alerts.length > 50) this.alerts.shift();
      this.onAlert?.(alert);
    }
  }

  getMetrics(runtime: { queueDepth: number; activeBrowsers: number }): BotMetricsSnapshot {
    const sorted = [...this.durations].sort((a, b) => a - b);
    const avg =
      sorted.length > 0 ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length) : 0;
    const p95 =
      sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    return {
      totalRuns: this.totalRuns,
      succeeded: this.succeeded,
      failed: this.failed,
      blocked: this.blocked,
      timedOut: this.timedOut,
      failureRate:
        this.totalRuns > 0 ? Math.round((this.failed / this.totalRuns) * 1000) / 1000 : 0,
      avgDurationMs: avg,
      p95DurationMs: p95,
      queueDepth: runtime.queueDepth,
      activeBrowsers: runtime.activeBrowsers,
      orphanProcessesCleaned: this.orphanProcessesCleaned,
    };
  }

  listLogs(): BotRunLog[] {
    return [...this.logs].reverse();
  }

  listAlerts(): BotAlert[] {
    return [...this.alerts].reverse();
  }
}
