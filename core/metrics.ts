/**
 * @module core/metrics (server-only)
 *
 * OBS-013..OBS-020: Lightweight in-process Prometheus-compatible metrics collector.
 * Tracks HTTP request counts by route/status, latency histogram buckets & p50/p95/p99 quantiles,
 * error rates, active & total lab launches, flag submission outcomes, and rate-limit hits.
 */

export const DEFAULT_LATENCY_BUCKETS_MS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000] as const;

export type FlagSubmitOutcome =
  'correct' | 'incorrect' | 'cross_user' | 'cross_lab' | 'rate_limited';

export interface LatencyQuantiles {
  count: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  buckets: Record<string, number>;
}

export interface SloSummary {
  labLaunchSuccessRate: number;
  p95LatencyMs: number;
  error5xxRate: number;
  targets: {
    labLaunchSuccessRateMin: number;
    p95LatencyMsMax: number;
    error5xxRateMax: number;
  };
  healthy: boolean;
}

export const DEFAULT_SLO_TARGETS = {
  labLaunchSuccessRateMin: 0.99,
  p95LatencyMsMax: 500,
  error5xxRateMax: 0.01,
} as const;

export interface MetricsSnapshot {
  uptimeSeconds: number;
  requests: {
    total: number;
    errors: number;
    errors5xx: number;
    errorRate: number;
    error5xxRate: number;
    byRoute: Record<string, number>;
    byStatus: Record<string, number>;
  };
  latency: LatencyQuantiles;
  labs: {
    launchesTotal: number;
    launchFailuresTotal: number;
    launchSuccessRate: number;
    activeInstances: number;
    byLab: Record<string, number>;
    launchFailuresByReason: Record<string, number>;
  };
  flagSubmissions: {
    total: number;
    byOutcome: Record<string, number>;
  };
  rateLimitHits: {
    total: number;
    byScope: Record<string, number>;
  };
  orchestrator: {
    queueDepth: number;
  };
  slo: SloSummary;
}

/**
 * Normalize dynamic path segments to bounded Prometheus route labels
 * (prevents high-cardinality explosion from user IDs, lab IDs, UUIDs, or tokens).
 */
export function normalizeRoutePath(rawPath: string): string {
  const clean = (rawPath || '/').split('?')[0].replace(/\/+$/, '') || '/';
  return clean
    .replace(/^\/api\/labs\/[^/]+(\/.*)?$/, '/api/labs/:id$1')
    .replace(/^\/api\/internal\/lab-manifest\/[^/]+$/, '/api/internal/lab-manifest/:id')
    .replace(/^\/api\/admin\/users\/[^/]+(\/.*)?$/, '/api/admin/users/:id$1')
    .replace(/^\/api\/admin\/invites\/[^/]+$/, '/api/admin/invites/:code')
    .replace(/^\/api\/admin\/reviews\/[^/]+$/, '/api/admin/reviews/:id')
    .replace(/^\/api\/verify\/[^/]+$/, '/api/verify/:certId')
    .replace(/^\/api\/users\/[^/]+$/, '/api/users/:handle')
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
    .replace(/\/FLAG\{[^}]+\}/gi, '/:redacted');
}

function escapePromLabel(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/"/g, '\\"');
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

export class PlatformMetrics {
  private readonly startedAtMs: number;
  private readonly bucketBounds: readonly number[];
  private readonly maxSamples: number;

  private totalRequests = 0;
  private totalErrors = 0;
  private total5xxErrors = 0;
  private latencySumMs = 0;
  private readonly bucketCounts: number[];
  private readonly latencySamples: number[] = [];

  private readonly requestsByKey = new Map<string, number>();
  private readonly requestsByRoute = new Map<string, number>();
  private readonly requestsByStatus = new Map<string, number>();
  private readonly errorsByKey = new Map<string, number>();

  private labLaunchesTotal = 0;
  private labLaunchFailuresTotal = 0;
  private activeLabInstances = 0;
  private readonly labLaunchesByLab = new Map<string, number>();
  private readonly launchFailuresByReason = new Map<string, number>();

  private flagSubmissionsTotal = 0;
  private readonly flagSubmissionsByKey = new Map<string, number>();
  private readonly flagSubmissionsByOutcome = new Map<string, number>();

  private rateLimitHitsTotal = 0;
  private readonly rateLimitHitsByScope = new Map<string, number>();

  private orchestratorQueueDepth = 0;

  constructor(opts?: { bucketsMs?: readonly number[]; maxSamples?: number; startedAtMs?: number }) {
    this.startedAtMs = opts?.startedAtMs ?? Date.now();
    this.bucketBounds = opts?.bucketsMs ?? DEFAULT_LATENCY_BUCKETS_MS;
    this.maxSamples = opts?.maxSamples ?? 2000;
    this.bucketCounts = new Array(this.bucketBounds.length).fill(0);
  }

  recordHttpRequest(method: string, rawPath: string, status: number, durationMs: number): void {
    const safeDuration = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
    const normMethod = (method || 'GET').toUpperCase();
    const route = normalizeRoutePath(rawPath);
    const statusStr = String(status);

    this.totalRequests += 1;
    this.latencySumMs += safeDuration;

    const reqKey = `${normMethod}|${route}|${statusStr}`;
    this.requestsByKey.set(reqKey, (this.requestsByKey.get(reqKey) ?? 0) + 1);
    this.requestsByRoute.set(route, (this.requestsByRoute.get(route) ?? 0) + 1);
    this.requestsByStatus.set(statusStr, (this.requestsByStatus.get(statusStr) ?? 0) + 1);

    for (let i = 0; i < this.bucketBounds.length; i++) {
      if (safeDuration <= this.bucketBounds[i]) {
        this.bucketCounts[i] += 1;
      }
    }

    if (this.latencySamples.length >= this.maxSamples) {
      this.latencySamples.shift();
    }
    this.latencySamples.push(safeDuration);

    if (status >= 400) {
      this.totalErrors += 1;
      if (status >= 500) {
        this.total5xxErrors += 1;
      }
      const statusClass = status >= 500 ? '5xx' : '4xx';
      const errKey = `${route}|${statusClass}`;
      this.errorsByKey.set(errKey, (this.errorsByKey.get(errKey) ?? 0) + 1);
    }

    if (status === 429) {
      this.recordRateLimitHit(route);
    }
  }

  recordLabLaunch(labId: string, activeDelta = 1): void {
    const safeLab = (labId || 'unknown').slice(0, 64);
    this.labLaunchesTotal += 1;
    this.labLaunchesByLab.set(safeLab, (this.labLaunchesByLab.get(safeLab) ?? 0) + 1);
    this.activeLabInstances = Math.max(0, this.activeLabInstances + activeDelta);
  }

  setActiveLabInstances(count: number): void {
    this.activeLabInstances = Math.max(0, Math.floor(count));
  }

  recordLabLaunchFailure(reason: string): void {
    const safeReason = (reason || 'unknown').slice(0, 64);
    this.labLaunchFailuresTotal += 1;
    this.launchFailuresByReason.set(
      safeReason,
      (this.launchFailuresByReason.get(safeReason) ?? 0) + 1,
    );
  }

  setOrchestratorQueueDepth(depth: number): void {
    this.orchestratorQueueDepth = Math.max(0, Math.floor(depth));
  }

  recordFlagSubmit(labId: string, outcome: FlagSubmitOutcome): void {
    const safeLab = (labId || 'unknown').slice(0, 64);
    this.flagSubmissionsTotal += 1;
    const key = `${safeLab}|${outcome}`;
    this.flagSubmissionsByKey.set(key, (this.flagSubmissionsByKey.get(key) ?? 0) + 1);
    this.flagSubmissionsByOutcome.set(
      outcome,
      (this.flagSubmissionsByOutcome.get(outcome) ?? 0) + 1,
    );
  }

  recordRateLimitHit(scope: string): void {
    const safeScope = (scope || 'global').slice(0, 80);
    this.rateLimitHitsTotal += 1;
    this.rateLimitHitsByScope.set(safeScope, (this.rateLimitHitsByScope.get(safeScope) ?? 0) + 1);
  }

  snapshot(): MetricsSnapshot {
    const sorted = [...this.latencySamples].sort((a, b) => a - b);
    const buckets: Record<string, number> = {};
    for (let i = 0; i < this.bucketBounds.length; i++) {
      buckets[String(this.bucketBounds[i])] = this.bucketCounts[i];
    }
    buckets['+Inf'] = this.totalRequests;

    const p50Ms = percentile(sorted, 50);
    const p95Ms = percentile(sorted, 95);
    const p99Ms = percentile(sorted, 99);
    const errorRate =
      this.totalRequests > 0
        ? Math.round((this.totalErrors / this.totalRequests) * 10000) / 10000
        : 0;
    const error5xxRate =
      this.totalRequests > 0
        ? Math.round((this.total5xxErrors / this.totalRequests) * 10000) / 10000
        : 0;
    const totalLaunchAttempts = this.labLaunchesTotal + this.labLaunchFailuresTotal;
    const labLaunchSuccessRate =
      totalLaunchAttempts > 0
        ? Math.round((this.labLaunchesTotal / totalLaunchAttempts) * 10000) / 10000
        : 1;
    const sloHealthy =
      labLaunchSuccessRate >= DEFAULT_SLO_TARGETS.labLaunchSuccessRateMin &&
      p95Ms <= DEFAULT_SLO_TARGETS.p95LatencyMsMax &&
      error5xxRate <= DEFAULT_SLO_TARGETS.error5xxRateMax;

    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAtMs) / 1000),
      requests: {
        total: this.totalRequests,
        errors: this.totalErrors,
        errors5xx: this.total5xxErrors,
        errorRate,
        error5xxRate,
        byRoute: Object.fromEntries(this.requestsByRoute),
        byStatus: Object.fromEntries(this.requestsByStatus),
      },
      latency: {
        count: this.totalRequests,
        avgMs:
          this.totalRequests > 0
            ? Math.round((this.latencySumMs / this.totalRequests) * 100) / 100
            : 0,
        p50Ms,
        p95Ms,
        p99Ms,
        buckets,
      },
      labs: {
        launchesTotal: this.labLaunchesTotal,
        launchFailuresTotal: this.labLaunchFailuresTotal,
        launchSuccessRate: labLaunchSuccessRate,
        activeInstances: this.activeLabInstances,
        byLab: Object.fromEntries(this.labLaunchesByLab),
        launchFailuresByReason: Object.fromEntries(this.launchFailuresByReason),
      },
      flagSubmissions: {
        total: this.flagSubmissionsTotal,
        byOutcome: Object.fromEntries(this.flagSubmissionsByOutcome),
      },
      rateLimitHits: {
        total: this.rateLimitHitsTotal,
        byScope: Object.fromEntries(this.rateLimitHitsByScope),
      },
      orchestrator: {
        queueDepth: this.orchestratorQueueDepth,
      },
      slo: {
        labLaunchSuccessRate,
        p95LatencyMs: p95Ms,
        error5xxRate,
        targets: { ...DEFAULT_SLO_TARGETS },
        healthy: sloHealthy,
      },
    };
  }

  /** Export metrics in Prometheus exposition text format (`text/plain; version=0.0.4`). */
  toPrometheusText(): string {
    const lines: string[] = [];
    const snap = this.snapshot();

    lines.push('# HELP try2at_process_uptime_seconds Process uptime in seconds.');
    lines.push('# TYPE try2at_process_uptime_seconds gauge');
    lines.push(`try2at_process_uptime_seconds ${snap.uptimeSeconds}`);

    lines.push(
      '# HELP try2at_http_requests_total Total HTTP requests by method, route, and status.',
    );
    lines.push('# TYPE try2at_http_requests_total counter');
    for (const [key, count] of this.requestsByKey.entries()) {
      const [method, route, status] = key.split('|');
      lines.push(
        `try2at_http_requests_total{method="${escapePromLabel(method)}",route="${escapePromLabel(route)}",status="${escapePromLabel(status)}"} ${count}`,
      );
    }

    lines.push('# HELP try2at_http_errors_total Total HTTP 4xx and 5xx responses by route.');
    lines.push('# TYPE try2at_http_errors_total counter');
    for (const [key, count] of this.errorsByKey.entries()) {
      const [route, statusClass] = key.split('|');
      lines.push(
        `try2at_http_errors_total{route="${escapePromLabel(route)}",status_class="${escapePromLabel(statusClass)}"} ${count}`,
      );
    }

    lines.push(
      '# HELP try2at_http_request_duration_ms HTTP request duration histogram in milliseconds.',
    );
    lines.push('# TYPE try2at_http_request_duration_ms histogram');
    for (let i = 0; i < this.bucketBounds.length; i++) {
      lines.push(
        `try2at_http_request_duration_ms_bucket{le="${this.bucketBounds[i]}"} ${this.bucketCounts[i]}`,
      );
    }
    lines.push(`try2at_http_request_duration_ms_bucket{le="+Inf"} ${this.totalRequests}`);
    lines.push(`try2at_http_request_duration_ms_sum ${Math.round(this.latencySumMs * 100) / 100}`);
    lines.push(`try2at_http_request_duration_ms_count ${this.totalRequests}`);

    lines.push(
      '# HELP try2at_http_request_duration_quantile_ms Rolling HTTP latency quantiles (ms).',
    );
    lines.push('# TYPE try2at_http_request_duration_quantile_ms gauge');
    lines.push(`try2at_http_request_duration_quantile_ms{quantile="0.5"} ${snap.latency.p50Ms}`);
    lines.push(`try2at_http_request_duration_quantile_ms{quantile="0.95"} ${snap.latency.p95Ms}`);
    lines.push(`try2at_http_request_duration_quantile_ms{quantile="0.99"} ${snap.latency.p99Ms}`);

    lines.push('# HELP try2at_lab_launches_total Total lab launches by lab_id.');
    lines.push('# TYPE try2at_lab_launches_total counter');
    for (const [labId, count] of this.labLaunchesByLab.entries()) {
      lines.push(`try2at_lab_launches_total{lab_id="${escapePromLabel(labId)}"} ${count}`);
    }

    lines.push('# HELP try2at_lab_active_instances Estimated active lab instances.');
    lines.push('# TYPE try2at_lab_active_instances gauge');
    lines.push(`try2at_lab_active_instances ${this.activeLabInstances}`);

    lines.push('# HELP try2at_orchestrator_queue_depth Current orchestrator launch queue depth.');
    lines.push('# TYPE try2at_orchestrator_queue_depth gauge');
    lines.push(`try2at_orchestrator_queue_depth ${this.orchestratorQueueDepth}`);

    lines.push('# HELP try2at_orchestrator_launch_failures_total Lab launch failures by reason.');
    lines.push('# TYPE try2at_orchestrator_launch_failures_total counter');
    for (const [reason, count] of this.launchFailuresByReason.entries()) {
      lines.push(
        `try2at_orchestrator_launch_failures_total{reason="${escapePromLabel(reason)}"} ${count}`,
      );
    }

    lines.push(
      '# HELP try2at_flag_submissions_total Total flag submissions by lab_id and outcome.',
    );
    lines.push('# TYPE try2at_flag_submissions_total counter');
    for (const [key, count] of this.flagSubmissionsByKey.entries()) {
      const [labId, outcome] = key.split('|');
      lines.push(
        `try2at_flag_submissions_total{lab_id="${escapePromLabel(labId)}",outcome="${escapePromLabel(outcome)}"} ${count}`,
      );
    }

    lines.push('# HELP try2at_rate_limit_hits_total Total rate-limit rejections by scope.');
    lines.push('# TYPE try2at_rate_limit_hits_total counter');
    for (const [scope, count] of this.rateLimitHitsByScope.entries()) {
      lines.push(`try2at_rate_limit_hits_total{scope="${escapePromLabel(scope)}"} ${count}`);
    }

    lines.push(
      '# HELP try2at_slo_lab_launch_success_rate Ratio of successful lab launches (0..1).',
    );
    lines.push('# TYPE try2at_slo_lab_launch_success_rate gauge');
    lines.push(`try2at_slo_lab_launch_success_rate ${snap.slo.labLaunchSuccessRate}`);

    lines.push('# HELP try2at_slo_p95_latency_ms Rolling HTTP p95 latency in milliseconds.');
    lines.push('# TYPE try2at_slo_p95_latency_ms gauge');
    lines.push(`try2at_slo_p95_latency_ms ${snap.slo.p95LatencyMs}`);

    lines.push('# HELP try2at_slo_error_5xx_rate Ratio of HTTP 5xx responses (0..1).');
    lines.push('# TYPE try2at_slo_error_5xx_rate gauge');
    lines.push(`try2at_slo_error_5xx_rate ${snap.slo.error5xxRate}`);

    lines.push(
      '# HELP try2at_slo_healthy Whether all production SLO thresholds are met (1=healthy, 0=degraded).',
    );
    lines.push('# TYPE try2at_slo_healthy gauge');
    lines.push(`try2at_slo_healthy ${snap.slo.healthy ? 1 : 0}`);

    return `${lines.join('\n')}\n`;
  }
}

export const PROMETHEUS_CONTENT_TYPE = 'text/plain; version=0.0.4; charset=utf-8';
