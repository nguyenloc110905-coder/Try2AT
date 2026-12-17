/**
 * BOT-001..BOT-035:
 * Sandboxed Admin Visit Bot service for Try2AT educational client-side verification exercises.
 *
 * Security & operational guardrails:
 * - Strict URL & origin allowlist (only registered lab origins; blocks private/loopback/metadata/portal & non-http schemes)
 * - Redirect & subresource interception preventing open-redirect & SSRF escapes
 * - Ephemeral browser profile created and destroyed per visit + orphan process reaper
 * - Cryptographically scoped admin cookies bound strictly to `(labId, tenantId, targetOrigin)`
 * - Bounded FIFO queue, concurrency cap, per-tenant+lab rate limiter, and hard navigation timeout (default 10s)
 * - `X-Internal-Key` constant-time authentication on `/visit`, `/logs`, `/metrics`
 * - Minimal learner-safe API response (never returns page HTML, cookies, or internal traces)
 * - Scrubbed structured JSON logs, operational metrics, and high-failure-rate alerts
 */
import express from 'express';
import { safeEqual } from '../../core/crypto.ts';
import { INTERNAL_KEY_HEADER } from '../../core/internal-contract.ts';
import { mintScopedBotCookie, verifyScopedBotCookie, type BotScopedCookie } from './cookies.ts';
import {
  ALLOWED_SCHEMES,
  isCloudMetadataHost,
  isPrivateOrLoopbackHost,
  validateBotRedirect,
  validateBotTargetUrl,
  type BotGuardrailConfig,
  type UrlValidationResult,
} from './guardrails.ts';
import {
  BotQueueFullError,
  BotRateLimitError,
  BotRateLimiter,
  BoundedVisitQueue,
  BrowserProcessTracker,
  DEFAULT_BOT_RETRY_POLICY,
  runWithRetry,
  type RetryPolicy,
} from './queue.ts';
import {
  BotPolicyViolationError,
  MockBotRunner,
  createPlaywrightLaunchPolicy,
  type BotBrowserRunner,
  type MockPageSimulation,
} from './runner.ts';
import {
  PlaywrightBotDriver,
  PlaywrightBrowserRunner,
  PlaywrightUnavailableError,
  type PlaywrightBotDriverOptions,
  type PlaywrightBrowserLike,
  type PlaywrightContextLike,
  type PlaywrightModuleLike,
  type PlaywrightPageLike,
  type PlaywrightRequestLike,
  type PlaywrightRouteLike,
} from './playwright-driver.ts';
import {
  BotScenarioSchema,
  buildDefaultAdminScenario,
  parseLabBotScenario,
  renderBotSubmitWidget,
  type BotScenario,
} from './scenarios.ts';
import {
  BotTelemetry,
  scrubBotLogText,
  scrubBotUrlForLog,
  type BotAlert,
  type BotMetricsSnapshot,
  type BotRunLog,
  type TelemetryAlertConfig,
} from './telemetry.ts';

export const BOT_ENGINE = 'playwright';

export {
  ALLOWED_SCHEMES,
  BotPolicyViolationError,
  BotQueueFullError,
  BotRateLimitError,
  BotRateLimiter,
  BotScenarioSchema,
  BotTelemetry,
  BoundedVisitQueue,
  BrowserProcessTracker,
  MockBotRunner,
  PlaywrightBotDriver,
  PlaywrightBrowserRunner,
  PlaywrightUnavailableError,
  buildDefaultAdminScenario,
  createPlaywrightLaunchPolicy,
  isCloudMetadataHost,
  isPrivateOrLoopbackHost,
  mintScopedBotCookie,
  parseLabBotScenario,
  renderBotSubmitWidget,
  scrubBotLogText,
  scrubBotUrlForLog,
  validateBotRedirect,
  validateBotTargetUrl,
  verifyScopedBotCookie,
};
export type {
  BotAlert,
  BotBrowserRunner,
  BotGuardrailConfig,
  BotMetricsSnapshot,
  BotRunLog,
  BotScopedCookie,
  BotScenario,
  MockPageSimulation,
  PlaywrightBotDriverOptions,
  PlaywrightBrowserLike,
  PlaywrightContextLike,
  PlaywrightModuleLike,
  PlaywrightPageLike,
  PlaywrightRequestLike,
  PlaywrightRouteLike,
  UrlValidationResult,
};

export interface BotVisitRequest {
  url: string;
  labId?: string;
  tenantId?: string;
  waitMs?: number;
  scenario?: unknown;
  cookieName?: string;
  httpOnlyCookie?: boolean;
}

/** BOT-024 / BOT-025: Strictly minimal learner-facing job status (never contains HTML or cookies). */
export interface BotPublicJobStatus {
  jobId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  durationMs?: number;
}

export interface BotServiceOptions {
  runner?: BotBrowserRunner;
  guardrails?: BotGuardrailConfig;
  cookieSecret?: string;
  timeoutMs?: number;
  maxConcurrency?: number;
  maxQueueDepth?: number;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  retryPolicy?: RetryPolicy;
  alertConfig?: TelemetryAlertConfig;
}

export interface CreateBotAppOptions {
  /** Required `X-Internal-Key` protecting `/visit`, `/logs`, `/metrics` (BOT-006). */
  internalKey?: string;
}

export class BotService {
  public readonly guardrails: BotGuardrailConfig;
  public readonly queue: BoundedVisitQueue;
  public readonly rateLimiter: BotRateLimiter;
  public readonly tracker = new BrowserProcessTracker();
  public readonly telemetry: BotTelemetry;

  private readonly runner: BotBrowserRunner;
  private readonly cookieSecret: string;
  private readonly timeoutMs: number;
  private readonly retryPolicy: RetryPolicy;
  private readonly jobs = new Map<string, BotPublicJobStatus>();
  private seq = 0;

  constructor(
    visitFnOrOptions?: ((url: string, signal: AbortSignal) => Promise<void>) | BotServiceOptions,
    legacyTimeoutMs = 10_000,
  ) {
    if (typeof visitFnOrOptions === 'function') {
      const legacyFn = visitFnOrOptions;
      this.timeoutMs = legacyTimeoutMs;
      this.cookieSecret = 'dev-bot-cookie-secret-0123456789abcdef';
      this.guardrails = {
        allowedOrigins: ['http://127.0.0.1:4100', 'http://localhost:4100'],
        allowedLocalTestHosts: ['127.0.0.1:4100', 'localhost:4100'],
        portalOrigins: ['http://127.0.0.1:3000', 'http://localhost:3000'],
      };
      this.queue = new BoundedVisitQueue(4, 50);
      this.rateLimiter = new BotRateLimiter(100, 60_000);
      this.retryPolicy = { ...DEFAULT_BOT_RETRY_POLICY, maxRetries: 0 };
      this.telemetry = new BotTelemetry();
      this.runner = {
        engine: BOT_ENGINE,
        async visit(ctx) {
          await legacyFn(ctx.url, ctx.signal);
          return { profileId: 'legacy', stepsExecuted: 1, redirectsFollowed: 0 };
        },
      };
      return;
    }

    const opts = visitFnOrOptions ?? {};
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.cookieSecret =
      opts.cookieSecret ??
      process.env.BOT_COOKIE_SECRET ??
      'dev-bot-cookie-secret-0123456789abcdef';
    this.guardrails = opts.guardrails ?? {
      allowedOrigins: ['http://127.0.0.1:4100'],
      allowedLocalTestHosts: ['127.0.0.1:4100'],
      portalOrigins: ['http://127.0.0.1:3000'],
      denyPublicInternet: true,
      maxRedirects: 3,
    };
    this.queue = new BoundedVisitQueue(opts.maxConcurrency ?? 2, opts.maxQueueDepth ?? 20);
    this.rateLimiter = new BotRateLimiter(opts.rateLimitMax ?? 6, opts.rateLimitWindowMs ?? 60_000);
    this.retryPolicy = opts.retryPolicy ?? DEFAULT_BOT_RETRY_POLICY;
    this.telemetry = new BotTelemetry(opts.alertConfig);
    this.runner = opts.runner ?? new MockBotRunner();
  }

  /** Validate URL and enforce per-tenant+lab rate limit + bounded queue + hard timeout. */
  async run(input: string | BotVisitRequest): Promise<BotRunLog> {
    const req: BotVisitRequest = typeof input === 'string' ? { url: input } : input;
    const labId = (req.labId ?? 'default-lab').trim();
    const tenantId = (req.tenantId ?? 'default-tenant').trim();

    // 1. Validate URL against origin allowlist & SSRF guardrails BEFORE enqueueing (BOT-007)
    const check = validateBotTargetUrl(req.url, this.guardrails);
    if (!check.allowed || !check.normalizedUrl || !check.origin) {
      const id = `bot_${++this.seq}`;
      const blocked = this.telemetry.record({
        id,
        labId,
        tenantId,
        url: req.url,
        scenario: 'blocked',
        ok: false,
        status: 'blocked',
        durationMs: 0,
        error: check.reason ?? 'URL blocked by policy',
        ts: Date.now(),
      });
      this.jobs.set(id, { jobId: id, status: 'failed', durationMs: 0 });
      throw new BotPolicyViolationError(
        check.code ?? 'ORIGIN_NOT_ALLOWLISTED',
        blocked.error ?? 'URL blocked',
      );
    }

    // 2. Per-tenant + lab rate limit (BOT-022)
    const rl = this.rateLimiter.consume(tenantId, labId);
    if (!rl.allowed) {
      throw new BotRateLimitError(rl.retryAfterMs);
    }

    // 3. Parse scenario (default or lab.yaml custom)
    const scenario = req.scenario
      ? parseLabBotScenario(req.scenario)
      : buildDefaultAdminScenario(req.waitMs ?? 0);

    // 4. Mint isolated session cookie bound strictly to (labId, tenantId, targetOrigin) (BOT-015..017)
    const cookie = mintScopedBotCookie({
      secret: this.cookieSecret,
      labId,
      tenantId,
      targetOrigin: check.origin,
      cookieName: req.cookieName,
      httpOnly: req.httpOnlyCookie,
    });

    const id = `bot_${++this.seq}`;
    this.jobs.set(id, { jobId: id, status: 'queued' });
    const start = performance.now();

    try {
      const result = await this.queue.enqueue(async () => {
        this.jobs.set(id, { jobId: id, status: 'running' });

        return runWithRetry(async () => {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(new Error('Bot timeout')), this.timeoutMs);
          try {
            await Promise.race([
              this.runner.visit({
                url: check.normalizedUrl!,
                labId,
                tenantId,
                cookie,
                scenario,
                guardrails: this.guardrails,
                signal: ctrl.signal,
                tracker: this.tracker,
              }),
              new Promise<never>((_, reject) => {
                ctrl.signal.addEventListener('abort', () => reject(new Error('Bot timeout')), {
                  once: true,
                });
              }),
            ]);
          } finally {
            clearTimeout(timer);
          }
        }, this.retryPolicy);
      });

      void result;
      const durationMs = Math.round(performance.now() - start);
      const entry = this.telemetry.record({
        id,
        labId,
        tenantId,
        url: check.normalizedUrl,
        scenario: scenario.name,
        ok: true,
        status: 'completed',
        durationMs,
        ts: Date.now(),
      });
      this.jobs.set(id, { jobId: id, status: 'completed', durationMs });
      return entry;
    } catch (err) {
      if (err instanceof BotQueueFullError) {
        this.jobs.delete(id);
        throw err;
      }
      const durationMs = Math.round(performance.now() - start);
      const isTimeout = err instanceof Error && /timeout/i.test(err.message);
      const isPolicy = err instanceof BotPolicyViolationError;
      const entry = this.telemetry.record({
        id,
        labId,
        tenantId,
        url: check.normalizedUrl,
        scenario: scenario.name,
        ok: false,
        status: isPolicy ? 'blocked' : isTimeout ? 'timed_out' : 'failed',
        durationMs,
        error: err instanceof Error ? err.message : 'Lỗi bot',
        ts: Date.now(),
      });
      this.jobs.set(id, { jobId: id, status: 'failed', durationMs });
      return entry;
    }
  }

  /** BOT-030: Reap any lingering browser profiles/processes older than `maxAgeMs`. */
  async reapOrphans(maxAgeMs = this.timeoutMs * 2): Promise<number> {
    const count = await this.tracker.reapOrphans(maxAgeMs);
    if (count > 0) this.telemetry.recordOrphanCleaned(count);
    return count;
  }

  getJobStatus(jobId: string): BotPublicJobStatus | null {
    return this.jobs.get(jobId) ?? null;
  }

  getMetrics(): BotMetricsSnapshot {
    return this.telemetry.getMetrics({
      queueDepth: this.queue.queuedCount,
      activeBrowsers: this.tracker.activeCount,
    });
  }

  listAlerts(): BotAlert[] {
    return this.telemetry.listAlerts();
  }

  listLogs(): BotRunLog[] {
    return this.telemetry.listLogs();
  }
}

export function createBotApp(svc: BotService, opts: CreateBotAppOptions = {}) {
  const internalKey = opts.internalKey ?? process.env.BOT_INTERNAL_KEY ?? '';
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const requireInternalKey: express.RequestHandler = (req, res, next) => {
    if (!internalKey) return next();
    const provided = String(req.headers[INTERNAL_KEY_HEADER] ?? '');
    if (!provided || !safeEqual(provided, internalKey)) {
      return void res.status(401).json({ error: 'Unauthorized internal bot call.' });
    }
    next();
  };

  app.get('/healthz', (_req, res) => {
    const metrics = svc.getMetrics();
    res.json({
      ok: true,
      engine: BOT_ENGINE,
      queueDepth: metrics.queueDepth,
      activeBrowsers: metrics.activeBrowsers,
      alerts: svc.listAlerts().length,
    });
  });

  app.get('/metrics', requireInternalKey, (_req, res) => {
    res.json({
      metrics: svc.getMetrics(),
      alerts: svc.listAlerts(),
    });
  });

  app.get('/logs', requireInternalKey, (_req, res) => {
    res.json({ logs: svc.listLogs() });
  });

  app.get('/visit/:jobId', requireInternalKey, (req, res) => {
    const job = svc.getJobStatus(String(req.params.jobId));
    if (!job) return void res.status(404).json({ error: 'Job not found.' });
    res.json(job);
  });

  /**
   * BOT-006 / BOT-024 / BOT-025:
   * Authenticated internal endpoint to trigger a sandboxed admin visit.
   * Response contains ONLY minimal status (`jobId`, `ok`, `status`, `durationMs`) —
   * NEVER leaks page HTML, cookies, response headers, or internal stack traces.
   */
  app.post('/visit', requireInternalKey, async (req, res) => {
    const body = (req.body ?? {}) as BotVisitRequest;
    if (!body.url || typeof body.url !== 'string') {
      return void res.status(400).json({ error: 'Thiếu url.' });
    }

    try {
      const result = await svc.run(body);
      const statusCode = result.ok ? 200 : result.status === 'blocked' ? 403 : 504;
      res.status(statusCode).json({
        jobId: result.id,
        ok: result.ok,
        status: result.ok ? 'completed' : 'failed',
        durationMs: result.durationMs,
      });
    } catch (err) {
      if (err instanceof BotPolicyViolationError) {
        return void res.status(403).json({
          ok: false,
          status: 'failed',
          code: err.code,
          error: 'URL bị từ chối bởi chính sách an toàn của Admin Bot.',
        });
      }
      if (err instanceof BotRateLimitError) {
        res.setHeader('Retry-After', String(Math.ceil(err.retryAfterMs / 1000)));
        return void res.status(429).json({
          ok: false,
          status: 'failed',
          retryAfterMs: err.retryAfterMs,
          error: err.message,
        });
      }
      if (err instanceof BotQueueFullError) {
        return void res.status(503).json({
          ok: false,
          status: 'failed',
          error: err.message,
        });
      }
      res.status(400).json({
        ok: false,
        status: 'failed',
        error: 'Yêu cầu gọi bot không hợp lệ.',
      });
    }
  });

  return app;
}
