import express, { Router } from 'express';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCookies } from '@try2at/shared';
import type { LabSpec } from '@try2at/lab-contract';
import { labSessionCode, readLabSessionCode } from '../../core/lab-host.ts';
import {
  examStageAlias,
  flagFor,
  redactFlags,
  redactSecrets,
  safeEqual,
  sign,
  verify,
  verifyFlagWithLabSecret,
} from '../../core/crypto.ts';
import {
  INTERNAL_HTTP_POLICY,
  INTERNAL_KEY_HEADER,
  INTERNAL_SERVICE_HEADER,
} from '../../core/internal-contract.ts';
import type { CapstoneStepPayload, LabContext, LabReq, Sess, StructuredLabLog } from './context.ts';
import { labModuleUrl } from './lab-module.ts';
import { getModuleNavItems, loadModules } from './modules/index.ts';
import { registerShopRoutes } from './shop-routes.ts';
import { registerBlogTemplate, migrateBlog } from './templates/blog.ts';
import { registerHrTemplate, migrateHr } from './templates/hr.ts';
import {
  TenantError,
  Tenants,
  assertValidTenantId,
  isValidTenantId,
  runWithTenantContext,
  type Db,
  type SeedFn,
  type TenantsOptions,
} from './tenant.ts';
import {
  RepoError,
  TenantRepo,
  hasShopPermission,
  normalizeShopRole,
  type ShopPermission,
  type ShopRole,
} from './tenant-repo.ts';
import { loadTheme } from './themes/theme.ts';
import type { ThemeTokens } from './themes/tokens.ts';
import { countUnreadEmails, registerEmailClientRoutes } from './tools/email-client.ts';
import { registerResponseSandboxRoutes } from './tools/response-sandbox.ts';
import { countWebhookEvents, registerWebhookInspectorRoutes } from './tools/webhook-inspector.ts';
import {
  MAX_TRAFFIC_ENTRIES,
  TrafficStore,
  captureRawBodyVerify,
  createTrafficCaptureMiddleware,
} from './traffic.ts';
import { createGateHold } from './gate-hold.ts';
import { escHtml, renderPage, renderThemeCss } from './ui.ts';

/** How often a repeated solve is told to the portal again, and the pauses between failed tries. */
const SOLVE_REPORT_EVERY_MS = 60_000;
const SOLVE_REPORT_WAITS_MS = [0, 10_000, 60_000];

function getLabSolvedState(db: Db): { solved: boolean; solvedAt: number | null } {
  const row = db.prepare("SELECT value, updated_at FROM lab_meta WHERE key = 'solved'").get() as
    { value: string; updated_at: number } | undefined;
  if (!row || row.value !== '1') return { solved: false, solvedAt: null };
  return { solved: true, solvedAt: row.updated_at };
}

function markLabSolved(db: Db): number {
  const now = Date.now();
  db.prepare(
    `INSERT INTO lab_meta(key, value, updated_at)
     VALUES ('solved', '1', ?)
     ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
  ).run(now);
  return now;
}

function loadBriefSummary(specDir: string, fallback: string): string {
  const briefPath = join(specDir, 'brief.md');
  if (!existsSync(briefPath)) return fallback;
  try {
    const raw = readFileSync(briefPath, 'utf8').trim();
    return raw ? raw.slice(0, 3000) : fallback;
  } catch {
    return fallback;
  }
}

function computeFrameAncestorsCsp(portalOriginUrl: string): string {
  const origins = new Set<string>(["'self'"]);
  try {
    const parsed = new URL(portalOriginUrl);
    origins.add(parsed.origin);
    if (parsed.hostname === 'localhost') {
      origins.add(`${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ''}`);
    } else if (parsed.hostname === '127.0.0.1') {
      origins.add(`${parsed.protocol}//localhost${parsed.port ? `:${parsed.port}` : ''}`);
    }
  } catch {
    origins.add('http://localhost:3001');
    origins.add('http://127.0.0.1:3001');
  }
  return `frame-ancestors ${[...origins].join(' ')}`;
}

export interface ActivityPingPayload {
  uid: string;
  labId: string;
  ts: number;
}

export interface LabMountOptions {
  spec: LabSpec;
  secret: string;
  basePath: string;
  dataDir: string;
  portalOrigin?: string;
  tenantOptions?: TenantsOptions;
  /** Optional internal API key protecting `/api/internal/tenants/*` endpoints (`TEN-024`). */
  internalApiKey?: string;
  /** Optional portal internal base URL for activity pings (defaults to `PORTAL_INTERNAL_URL`). */
  portalInternalUrl?: string;
  /** Optional internal ping key sent in `x-internal-key` header (defaults to `LAB_INTERNAL_PING_KEY`). */
  activityPingKey?: string;
  /** Minimum interval between activity pings per tenant in ms (defaults to 30_000). */
  activityPingThrottleMs?: number;
  /** Optional custom activity-ping sink (used in tests or custom telemetry adapters). */
  onActivityPing?: (payload: ActivityPingPayload) => void | Promise<void>;
  /** Optional custom capstone-step sink (CAP-019: used in tests or custom telemetry adapters). */
  onCapstoneStep?: (payload: CapstoneStepPayload) => void | Promise<void>;
  /** Portal address told when a learner solves this lab, so progress needs no copied flag. */
  solveReportUrl?: string;
  /** Optional structured request log sink (`SHP-056`). */
  logSink?: (entry: StructuredLabLog) => void;
  /** Optional explicit override for secure/partitioned cross-origin cookies (auto-detected via HTTPS/LAB_COOKIE_SECURE). */
  secureCookies?: boolean;
}

/** The hub reaches the portal through the web address unless it was given a direct one. */
export const solveReportUrl = (portalOrigin: string): string =>
  (process.env.PORTAL_INTERNAL_URL || portalOrigin).replace(/\/+$/, '');

export type LabRoutesRegistrar = (
  router: Router,
  ctx: LabContext,
) => { extraNav?: { href: string; label: string; key: string }[]; topicLabel?: string } | void;

export async function createLabRouter(opts: LabMountOptions): Promise<{
  router: Router;
  theme: ThemeTokens;
  tenants: Tenants;
}> {
  const { spec, secret, basePath, dataDir, portalOrigin, tenantOptions } = opts;
  const enabledModules = loadModules(spec.modules ?? []);
  const seed: SeedFn = (await import(labModuleUrl(join(spec.dir, spec.seed)))).default;
  const theme = loadTheme(spec.theme);

  const templateMigrations: ((db: Db) => void)[] = [];
  if (spec.template === 'blog') templateMigrations.push(migrateBlog);
  else if (spec.template === 'hr') templateMigrations.push(migrateHr);

  const tenants = new Tenants(
    dataDir,
    secret,
    seed,
    [...templateMigrations, ...enabledModules.map((m) => m.migrate)],
    tenantOptions,
  );

  const stageAlias = spec.examOnly ? examStageAlias(secret, spec.id) : null;
  const sessionLabId = stageAlias ?? spec.id;
  const publicLabId = spec.examOnly ? 'exam-target' : spec.id;
  const cookieName = basePath
    ? stageAlias
      ? `sess_${stageAlias}`
      : `sess_${spec.id.replace(/[^a-z0-9]/gi, '_')}`
    : 'sess';
  const cookiePath = basePath || '/';
  const effectivePortalOrigin =
    portalOrigin ?? process.env.PORTAL_URL ?? process.env.WEB_ORIGIN ?? 'http://localhost:3001';
  const internalApiKey =
    opts.internalApiKey ?? process.env.LAB_INTERNAL_API_KEY ?? process.env.INTERNAL_API_KEY ?? '';
  const portalInternalUrl = (
    opts.portalInternalUrl ??
    process.env.PORTAL_INTERNAL_URL ??
    ''
  ).replace(/\/+$/, '');
  const activityPingKey = opts.activityPingKey ?? process.env.LAB_INTERNAL_PING_KEY ?? '';
  const activityPingThrottleMs =
    opts.activityPingThrottleMs ?? INTERNAL_HTTP_POLICY.activityPingThrottleMs;
  const lastActivityPingByTenant = new Map<string, number>();
  const reportedCapstoneSteps = new Map<string, Set<number>>();
  /** Bounded single-use `/enter` token JTI replay guard (jti -> expMs). */
  const consumedEnterJtis = new Map<string, number>();
  const MAX_CONSUMED_JTIS = 10_000;
  const pruneConsumedJtis = (nowMs: number) => {
    for (const [jti, expMs] of consumedEnterJtis.entries()) {
      if (expMs <= nowMs) consumedEnterJtis.delete(jti);
    }
    while (consumedEnterJtis.size >= MAX_CONSUMED_JTIS) {
      const oldestKey = consumedEnterJtis.keys().next().value;
      if (oldestKey === undefined) break;
      consumedEnterJtis.delete(oldestKey);
    }
  };
  /** Per-tenant sliding-window failed local flag verification attempts (max 5 per 5m). */
  const submitFlagFailuresByTenant = new Map<string, number[]>();
  const SUBMIT_FLAG_MAX_FAILURES = 5;
  const SUBMIT_FLAG_WINDOW_MS = 5 * 60_000;
  const trafficStore = new TrafficStore(MAX_TRAFFIC_ENTRIES, spec.id);
  tenants.onReset((tenantId) => {
    reportedCapstoneSteps.delete(tenantId);
    trafficStore.clear(tenantId);
  });

  const rawDifficulty = spec.difficulty ?? (spec.mode === 'capstone' ? 'expert' : 'practitioner');
  const difficulty =
    { apprentice: 'Spark', practitioner: 'Blade', expert: 'Phantom' }[rawDifficulty] ??
    rawDifficulty;
  const briefSummary = spec.examOnly
    ? `Inspect the assigned assessment target (${theme.brand}), authenticate with your candidate account (\`candidate\` / \`candidate123\`), identify the security boundary weakness, and recover your tenant-isolated assessment flag.`
    : loadBriefSummary(spec.dir, spec.title);

  /**
   * TEN-018 / TEN-046: Verify HMAC-signed session cookie AND enforce strict binding to BOTH
   * `(lab === spec.id)` and a sanitized `tenant` ID so cookies can NEVER be replayed across labs
   * or across tenants.
   */
  const readCookieSess = (req: express.Request): Sess | null => {
    const rawCookie = parseCookies(req.headers.cookie)[cookieName];
    if (!rawCookie) return null;
    const payload = verify<Sess>(secret, rawCookie);
    if (!payload) return null;
    if (payload.lab !== sessionLabId) return null;
    if (!isValidTenantId(payload.tenant)) return null;
    return payload;
  };

  /**
   * Personal lab addresses (`<lab>--<code>.<base>`) that are open now. The address itself admits its
   * holder, so a second browser or a proxy works without signing in again. Kept in memory; after a
   * restart the first request that still has a cookie opens the address again.
   */
  const openAddresses = new Map<string, { tenant: string; exp: number }>();
  const openAddress = (tenant: string, exp: number): void => {
    if (spec.examOnly) return;
    const code = labSessionCode(secret, tenant);
    if (openAddresses.size >= 10_000 && !openAddresses.has(code)) {
      const oldest = openAddresses.keys().next().value;
      if (oldest !== undefined) openAddresses.delete(oldest);
    }
    openAddresses.set(code, { tenant, exp: Math.max(exp, openAddresses.get(code)?.exp ?? 0) });
  };

  const getSess = (req: express.Request): Sess | null => {
    const fromCookie = readCookieSess(req);
    const code = spec.examOnly ? null : readLabSessionCode(req.headers.host);
    if (!code) return fromCookie;
    if (fromCookie && code === labSessionCode(secret, fromCookie.tenant)) {
      if (!openAddresses.has(code)) openAddress(fromCookie.tenant, fromCookie.exp ?? 0);
      return fromCookie;
    }
    const open = openAddresses.get(code);
    if (!open) return null;
    if (open.exp <= Date.now() / 1000) {
      openAddresses.delete(code);
      return null;
    }
    return { tenant: open.tenant, lab: sessionLabId, exp: open.exp };
  };

  const isSecureCookieContext = (res: express.Response): boolean => {
    if (opts.secureCookies !== undefined) return opts.secureCookies;
    if (process.env.LAB_COOKIE_SECURE === '1') return true;
    const req = (res as express.Response & { req?: express.Request }).req;
    if (!req) return false;
    const forwardedProto = String(req.headers?.['x-forwarded-proto'] ?? '')
      .split(',')[0]
      ?.trim()
      .toLowerCase();
    return Boolean(req.secure || forwardedProto === 'https');
  };

  const cookieSecurityAttrs = (res: express.Response): string =>
    isSecureCookieContext(res) ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';

  const setSess = (res: express.Response, s: Sess, wantedTtlSec?: number): void => {
    const validTenant = assertValidTenantId(s.tenant);
    // Signing in or out inside the lab keeps the time the learner was given at launch.
    const endsAt = openAddresses.get(labSessionCode(secret, validTenant))?.exp;
    const leftSec = endsAt ? endsAt - Math.floor(Date.now() / 1000) : 0;
    if (wantedTtlSec === undefined && leftSec > 0) {
      const exp = endsAt!;
      const bound: Sess = { ...s, tenant: validTenant, lab: sessionLabId, exp };
      res.setHeader(
        'Set-Cookie',
        `${cookieName}=${sign(secret, bound, leftSec)}; HttpOnly; Path=${cookiePath}; ${cookieSecurityAttrs(res)}`,
      );
      return;
    }
    const ttlSec = wantedTtlSec ?? 3600;
    const safeTtlSec =
      typeof ttlSec === 'number' && Number.isFinite(ttlSec)
        ? Math.max(15 * 60, Math.min(240 * 60, Math.floor(ttlSec)))
        : 3600;
    const exp = Math.floor(Date.now() / 1000) + safeTtlSec;
    const bound: Sess = { ...s, tenant: validTenant, lab: sessionLabId, exp };
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${sign(secret, bound, safeTtlSec)}; HttpOnly; Path=${cookiePath}; ${cookieSecurityAttrs(res)}`,
    );
  };

  const clearSess = (res: express.Response): void => {
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=; Max-Age=0; HttpOnly; Path=${cookiePath}; ${cookieSecurityAttrs(res)}`,
    );
  };

  /** Deterministic per-(lab, tenant, actor) CSRF token helper for non-CSRF labs. */
  const csrfTokenFor = (s: Sess): string =>
    createHmac('sha256', secret)
      .update(`csrf:${spec.id}:${s.tenant}:${s.actor ?? 'anon'}`)
      .digest('hex')
      .slice(0, 32);

  const verifyCsrf = (req: express.Request, s: Sess): boolean => {
    const headerTok =
      typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'] : '';
    const bodyTok = typeof req.body?._csrf === 'string' ? req.body._csrf : '';
    const candidate = (headerTok || bodyTok).trim();
    if (!candidate) return false;
    return safeEqual(candidate, csrfTokenFor(s));
  };

  const requireCsrf: express.RequestHandler = (req, res, next) => {
    const s = (req as Partial<LabReq>).s ?? getSess(req);
    if (!s || !verifyCsrf(req, s)) {
      if (req.path.startsWith('/api/') || req.headers.accept?.includes('application/json')) {
        return void res.status(403).json({ error: 'Invalid or missing CSRF token.' });
      }
      return void res
        .status(403)
        .type('html')
        .send(
          '<!doctype html><meta charset=utf-8><title>Forbidden</title><h1>403 — Invalid CSRF Token</h1><p>Please reload the form and try again.</p>',
        );
    }
    next();
  };

  /**
   * Tells the portal a learner solved this lab. The flag travels in a token signed with the lab's own
   * secret, and the portal checks that flag exactly like one typed by hand.
   */
  const solveReportedAt = new Map<string, number>();
  const reportSolve = (tenantId: string): boolean => {
    if (!opts.solveReportUrl || spec.examOnly) return false;
    const now = Date.now();
    if (now - (solveReportedAt.get(tenantId) ?? 0) < SOLVE_REPORT_EVERY_MS) return true;
    if (solveReportedAt.size >= 10_000) solveReportedAt.clear();
    solveReportedAt.set(tenantId, now);
    void (async () => {
      for (const waitMs of SOLVE_REPORT_WAITS_MS) {
        if (waitMs) await new Promise((r) => setTimeout(r, waitMs).unref());
        try {
          const token = sign(
            secret,
            {
              uid: tenantId,
              lab: spec.id,
              scope: 'solved',
              flag: flagFor(secret, tenantId),
            },
            300,
          );
          const res = await fetch(`${opts.solveReportUrl}/api/lab-events/solved`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
            body: JSON.stringify({ labId: spec.id, token }),
            // A sleeping portal needs up to a minute to answer its first request.
            signal: AbortSignal.timeout(60_000),
          });
          if (res.ok || (res.status < 500 && res.status !== 429)) return;
        } catch {
          // Tried again below.
        }
      }
      solveReportedAt.delete(tenantId);
    })();
    return true;
  };

  /** Standardized fire-and-forget activity ping to portal `/api/internal/activity-ping`. */
  const maybeSendActivityPing = (tenantId: string): void => {
    if (!opts.onActivityPing && (!portalInternalUrl || !activityPingKey)) return;
    const now = Date.now();
    const prev = lastActivityPingByTenant.get(tenantId) ?? 0;
    if (now - prev < activityPingThrottleMs) return;
    lastActivityPingByTenant.set(tenantId, now);

    const payload: ActivityPingPayload = { uid: tenantId, labId: spec.id, ts: now };
    if (opts.onActivityPing) {
      try {
        void Promise.resolve(opts.onActivityPing(payload)).catch(() => {});
      } catch {
        // Ignore telemetry sink errors
      }
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), INTERNAL_HTTP_POLICY.pingTimeoutMs);
    void fetch(`${portalInternalUrl}/api/internal/activity-ping`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: activityPingKey,
        [INTERNAL_SERVICE_HEADER]: 'lab-runtime',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  };

  /**
   * CAP-019 / CAP-020 / CAP-021: Idempotent server-side capstone milestone reporter.
   * Deduplicates repeated triggers per tenant and posts strictly via X-Internal-Key.
   */
  const reportCapstoneStep = (tenantId: string, stepIndex: number, totalSteps: number): void => {
    const validTenant = assertValidTenantId(tenantId);
    if (
      !Number.isInteger(stepIndex) ||
      !Number.isInteger(totalSteps) ||
      stepIndex < 0 ||
      stepIndex >= totalSteps
    ) {
      return;
    }
    let seen = reportedCapstoneSteps.get(validTenant);
    if (!seen) {
      seen = new Set<number>();
      reportedCapstoneSteps.set(validTenant, seen);
    }
    if (seen.has(stepIndex)) return;
    seen.add(stepIndex);

    const payload: CapstoneStepPayload = {
      uid: validTenant,
      labId: spec.id,
      stepIndex,
      totalSteps,
    };
    if (opts.onCapstoneStep) {
      try {
        void Promise.resolve(opts.onCapstoneStep(payload)).catch(() => {});
      } catch {
        // Ignore telemetry sink errors
      }
      return;
    }

    const key = activityPingKey || internalApiKey;
    if (!portalInternalUrl || !key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), INTERNAL_HTTP_POLICY.pingTimeoutMs);
    void fetch(`${portalInternalUrl}/api/internal/capstone-step`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [INTERNAL_KEY_HEADER]: key,
        [INTERNAL_SERVICE_HEADER]: 'lab-runtime',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  };

  const needTenant: express.RequestHandler = (req, res, next) => {
    const s = getSess(req);
    if (!s) {
      if (req.path.startsWith('/api/')) {
        return void res
          .status(401)
          .json({ error: 'Please launch this lab from the portal first.' });
      }
      return void res
        .status(401)
        .type('html')
        .send(
          renderPage({
            basePath,
            labId: spec.id,
            labTitle: spec.title,
            examOnly: Boolean(spec.examOnly),
            capstone: spec.mode === 'capstone',
            topicLabel: spec.examOnly
              ? 'Assessment Target'
              : spec.mode === 'capstone'
                ? 'Capstone Assessment'
                : (spec.tags[0] ?? 'Web Security'),
            theme,
            actor: null,
            activeNav: '',
            portalOrigin: effectivePortalOrigin,
            difficulty,
            body: spec.examOnly
              ? `<div class="panel"><h2>Assessment Session Required</h2><p>Launch this target from your active <strong>Try2AT Exam Room</strong> to receive an isolated session.</p><a class="btn" href="${escHtml(effectivePortalOrigin)}/exam">Return to Exam Room</a></div>`
              : `<div class="panel"><h2>Lab Session Required</h2><p>This lab address is not open: it expired, or the lab restarted. Launch the lab from its Try2AT page, then use the new address in any browser.</p><a class="btn" href="${escHtml(effectivePortalOrigin)}/labs/${escHtml(spec.id)}">Return to Lab Page</a></div>`,
          }),
        );
    }
    const db = tenants.open(s.tenant);
    const repo = new TenantRepo(db, s.tenant);
    (req as LabReq).s = s;
    (req as LabReq).db = db;
    (req as LabReq).repo = repo;
    maybeSendActivityPing(s.tenant);

    // TEN-008: Propagate authenticated tenant context across the entire request lifecycle.
    runWithTenantContext({ tenantId: s.tenant, labId: spec.id, db, actorId: s.actor }, () =>
      next(),
    );
  };

  const needActor: express.RequestHandler = (req, res, next) => {
    if ((req as LabReq).s?.actor) return next();
    if (req.path.startsWith('/api/')) {
      return void res.status(401).json({ error: 'Authentication required.' });
    }
    res.redirect(`${basePath}/account`);
  };

  const loadActor = (db: Db, actorId?: number) => {
    if (!actorId) return null;
    const row = db
      .prepare(
        'SELECT id, username, display, role, email, balance, api_key FROM users WHERE id = ?',
      )
      .get(actorId) as
      | {
          id: number;
          username: string;
          display: string;
          role: string;
          email: string;
          balance: number;
          api_key: string;
        }
      | undefined;
    return row ?? null;
  };

  const requireRole =
    (role: ShopRole): express.RequestHandler =>
    (req, res, next) => {
      const { repo, s } = req as LabReq;
      const actor = s?.actor ? repo.getUserById(s.actor) : null;
      const actual = normalizeShopRole(actor?.role);
      const allowed = actual === role || (role === 'merchant' && actual === 'admin');
      if (!allowed) {
        if (req.path.startsWith('/api/') || req.headers.accept?.includes('application/json')) {
          return void res.status(403).json({ error: `Forbidden: ${role} role required.` });
        }
        return void res
          .status(403)
          .type('html')
          .send(
            '<!doctype html><meta charset=utf-8><title>Forbidden</title><h1>403 — Access Denied</h1><p>You do not have permission to access this area.</p>',
          );
      }
      next();
    };

  const requirePermission =
    (perm: ShopPermission): express.RequestHandler =>
    (req, res, next) => {
      const { repo, s } = req as LabReq;
      const actor = s?.actor ? repo.getUserById(s.actor) : null;
      if (!hasShopPermission(actor?.role, perm)) {
        if (req.path.startsWith('/api/') || req.headers.accept?.includes('application/json')) {
          return void res.status(403).json({ error: `Forbidden: missing permission "${perm}".` });
        }
        return void res
          .status(403)
          .type('html')
          .send(
            '<!doctype html><meta charset=utf-8><title>Forbidden</title><h1>403 — Access Denied</h1>',
          );
      }
      next();
    };

  const router = Router();

  // SHP-015 / SHP-059: Default security headers on every response.
  // Embeddable lab frame: allow framing strictly from self + configured WEB_ORIGIN (never X-Frame-Options: DENY).
  const frameAncestorsCsp = computeFrameAncestorsCsp(effectivePortalOrigin);
  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy', frameAncestorsCsp);
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // SHP-056: Structured request logging (redacting flags/secrets)
  router.use((req, res, next) => {
    const start = Date.now();
    res.once('finish', () => {
      if (!opts.logSink && process.env.LAB_ACCESS_LOG !== '1') return;
      const reqAny = req as Partial<LabReq>;
      const entry: StructuredLabLog = {
        ts: new Date().toISOString(),
        labId: spec.id,
        tenant: reqAny.s?.tenant ?? null,
        actor: reqAny.s?.actor ?? null,
        method: req.method,
        path: redactFlags(req.path),
        status: res.statusCode,
        durationMs: Date.now() - start,
      };
      if (opts.logSink) {
        opts.logSink(entry);
      } else {
        console.log(JSON.stringify(entry));
      }
    });
    next();
  });

  // Real-time per-tenant HTTP traffic capture for the Burp-Lite Workspace Inspector
  router.use(
    createTrafficCaptureMiddleware({
      store: trafficStore,
      resolveTenantId: (req) => {
        const reqAny = req as Partial<LabReq>;
        return reqAny.s?.tenant ?? getSess(req)?.tenant ?? null;
      },
      // The flag only reaches a browser once the exploit worked, so seeing it leave means solved.
      onAnswer: (tenantId, body) => {
        if (spec.examOnly || !body.includes(flagFor(secret, tenantId))) return;
        const db = tenants.open(tenantId);
        if (!getLabSolvedState(db).solved) markLabSolved(db);
        reportSolve(tenantId);
      },
    }),
  );

  // Body parsing: higher limit exclusively for image upload endpoint, strict 64kb elsewhere
  const uploadJsonParser = express.json({ limit: '768kb', verify: captureRawBodyVerify });
  const defaultJsonParser = express.json({ limit: '64kb', verify: captureRawBodyVerify });
  router.use((req, res, next) => {
    if (req.path === '/api/uploads') return void uploadJsonParser(req, res, next);
    defaultJsonParser(req, res, next);
  });
  router.use(express.urlencoded({ extended: false, limit: '64kb', verify: captureRawBodyVerify }));

  // A session extended on the site reaches lab tabs that are already open.
  router.use((req, res, next) => {
    const s = req.path === '/enter' ? null : readCookieSess(req);
    const endsAt = s ? openAddresses.get(labSessionCode(secret, s.tenant))?.exp : undefined;
    if (s && endsAt && endsAt > (s.exp ?? 0) + 30) setSess(res, s);
    next();
  });

  // The Gate's server side: holds browser requests (page loads and files included).
  const gate = createGateHold((req) => getSess(req)?.tenant ?? null);
  tenants.onReset((tenantId) => gate.releaseAll(tenantId));
  router.post('/__gate', gate.control);
  router.use(gate.hold);

  const ctx: LabContext = {
    spec,
    secret,
    basePath,
    portalOrigin: effectivePortalOrigin,
    cookieName,
    theme,
    tenants,
    topicLabel:
      spec.mode === 'capstone'
        ? 'Capstone Assessment'
        : (spec.topic ?? (spec.tags[0] ? spec.tags[0].toUpperCase() : 'WEB LAB')),
    difficulty,
    briefSummary,
    extraNav: getModuleNavItems(enabledModules, basePath),
    reportCapstoneStep,
    getSess,
    setSess,
    clearSess,
    csrfTokenFor,
    verifyCsrf,
    requireCsrf,
    needTenant,
    needActor,
    requireRole,
    requirePermission,
    loadActor,
    renderLabPage: (req, pageOpts) => {
      const reqAny = req as Partial<LabReq>;
      const session =
        pageOpts.session !== undefined ? pageOpts.session : (reqAny.s ?? getSess(req));
      const db =
        pageOpts.db !== undefined
          ? pageOpts.db
          : (reqAny.db ?? (session ? tenants.open(session.tenant) : null));
      const actor =
        pageOpts.actor !== undefined ? pageOpts.actor : db ? loadActor(db, session?.actor) : null;
      const solvedState = db ? getLabSolvedState(db) : { solved: false, solvedAt: null };
      const unreadEmails = db ? countUnreadEmails(db) : 0;
      const webhookCount = db && session ? countWebhookEvents(db, session.tenant) : 0;
      let cartCount = 0;
      if (db && session?.actor) {
        try {
          const row = db
            .prepare('SELECT COALESCE(SUM(qty), 0) AS cnt FROM cart_items WHERE user_id = ?')
            .get(session.actor) as { cnt: number } | undefined;
          cartCount = Number(row?.cnt ?? 0) || 0;
        } catch {
          cartCount = 0;
        }
      }

      return renderPage({
        basePath,
        labId: spec.id,
        labTitle: spec.title,
        examOnly: Boolean(spec.examOnly),
        capstone: spec.mode === 'capstone',
        notesOwner: session?.tenant ?? null,
        topicLabel: spec.examOnly
          ? 'Assessment Target'
          : spec.mode === 'capstone'
            ? 'Capstone Assessment'
            : (pageOpts.topicLabel ?? ctx.topicLabel),
        theme,
        actor,
        activeNav: pageOpts.activeNav,
        navItems: ctx.navItems,
        extraNav: ctx.extraNav,
        portalOrigin: effectivePortalOrigin,
        solved: solvedState.solved,
        solvedAt: solvedState.solvedAt,
        sessionExp: session?.exp ?? null,
        difficulty: ctx.difficulty,
        briefSummary: ctx.briefSummary,
        unreadEmails,
        webhookCount,
        oobCount: webhookCount,
        cartCount,
        body: pageOpts.body,
      });
    },
  };

  // SHP-008: Minimal health endpoint leaking zero internal details
  router.get('/healthz', (_req, res) => void res.status(200).type('text/plain').send('ok'));

  // Launch entry: verify signed launch token, enforce single-use JTI replay guard, and sanitize tenant ID
  router.get('/enter', (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    const t = verify<{
      uid: string;
      lab: string;
      ttlMinutes?: number;
      jti?: string;
      exp?: number;
      reusable?: boolean;
    }>(secret, String(req.query.token ?? ''));
    if (!t || t.lab !== sessionLabId || !isValidTenantId(t.uid)) {
      return void res.status(401).send('Invalid launch token');
    }
    const ttlMinutes =
      typeof t.ttlMinutes === 'number' && Number.isFinite(t.ttlMinutes)
        ? Math.max(15, Math.min(240, Math.round(t.ttlMinutes)))
        : 60;
    // The portal marks normal lab links reusable, so one link opens the lab in several browsers.
    const reusable = t.reusable === true && !spec.examOnly;
    if (!reusable && typeof t.jti === 'string' && t.jti.length > 0) {
      const nowMs = Date.now();
      pruneConsumedJtis(nowMs);
      if (consumedEnterJtis.has(t.jti)) {
        return void res
          .status(401)
          .send('This lab launch link has already been used. Please launch again from the portal.');
      }
      const expMs =
        typeof t.exp === 'number' && Number.isFinite(t.exp)
          ? t.exp * 1000
          : nowMs + ttlMinutes * 60_000;
      consumedEnterJtis.set(t.jti, Math.max(expMs, nowMs + 60_000));
    }
    openAddress(t.uid, Math.floor(Date.now() / 1000) + ttlMinutes * 60);
    // Preserve existing logged-in actor for the same (tenant, lab) unless fresh=1 is explicitly requested (e.g. Reset Lab)
    const existing = req.query.fresh === '1' ? null : getSess(req);
    const preserveActor =
      existing && existing.tenant === t.uid && existing.lab === sessionLabId
        ? existing.actor
        : undefined;
    setSess(
      res,
      preserveActor !== undefined
        ? { tenant: t.uid, lab: sessionLabId, actor: preserveActor }
        : { tenant: t.uid, lab: sessionLabId },
      ttlMinutes * 60,
    );
    res.redirect(`${basePath}/`);
  });

  router.get('/theme.css', (_req, res) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.type('css').send(renderThemeCss(theme));
  });

  // TEN-023 / TEN-024 / TEN-035 / TEN-036: Internal tenant management APIs guarded by x-internal-key
  const requireInternalKey: express.RequestHandler = (req, res, next) => {
    const provided = String(req.headers[INTERNAL_KEY_HEADER] ?? '').trim();
    if (!internalApiKey || !provided || !safeEqual(provided, internalApiKey)) {
      return void res.status(401).json({ error: 'Unauthorized internal service request.' });
    }
    next();
  };

  router.post('/api/internal/tenants/provision', requireInternalKey, (req, res) => {
    const tenantId = req.body?.tenantId;
    if (!isValidTenantId(tenantId)) {
      return void res.status(400).json({ error: 'Invalid tenantId format.' });
    }
    const info = tenants.provision(tenantId);
    res.status(201).json({ ok: true, labId: spec.id, ...info });
  });

  router.post('/api/internal/tenants/cleanup', requireInternalKey, (req, res) => {
    const evictDisk = Boolean(req.body?.evictDisk);
    const evicted = tenants.cleanupExpiredTenants(Date.now(), { evictDisk });
    res.json({ ok: true, labId: spec.id, evicted, stats: tenants.getTenantStats() });
  });

  router.get('/api/internal/tenants/stats', requireInternalKey, (_req, res) => {
    res.json({ ok: true, labId: spec.id, stats: tenants.getTenantStats() });
  });

  // Per-tenant real-time HTTP traffic inspection & reset endpoints (authenticated via tenant cookie, signed lab token, or internal key + X-Tenant-Id)
  const resolveRuntimeAuthTenant = (
    req: express.Request,
    allowedScopes: ReadonlySet<string>,
  ): { tenantId: string; fromCookie: boolean } | null => {
    const sess = getSess(req);
    if (sess) return { tenantId: sess.tenant, fromCookie: true };
    const providedKey = String(req.headers[INTERNAL_KEY_HEADER] ?? '').trim();
    const headerTenant = String(req.headers['x-tenant-id'] ?? '').trim();
    if (
      internalApiKey &&
      providedKey &&
      safeEqual(providedKey, internalApiKey) &&
      isValidTenantId(headerTenant)
    ) {
      return { tenantId: headerTenant, fromCookie: false };
    }
    const signedHeader = String(req.headers['x-lab-auth'] ?? '').trim();
    if (signedHeader) {
      const parsed = verify<{ uid: string; lab: string; scope?: string }>(secret, signedHeader);
      if (
        parsed &&
        (parsed.lab === spec.id || (stageAlias !== null && parsed.lab === stageAlias)) &&
        typeof parsed.scope === 'string' &&
        allowedScopes.has(parsed.scope) &&
        isValidTenantId(parsed.uid)
      ) {
        return { tenantId: parsed.uid, fromCookie: false };
      }
    }
    return null;
  };

  const TRAFFIC_SCOPES = new Set(['traffic']);
  const RESET_SCOPES = new Set(['reset', 'traffic']);

  router.get('/api/traffic', (req, res) => {
    const authTenant = resolveRuntimeAuthTenant(req, TRAFFIC_SCOPES);
    if (!authTenant) {
      return void res
        .status(401)
        .json({ error: 'Authentication required to inspect lab traffic.' });
    }
    const rawAfter = String(req.query.after ?? '0').trim();
    const afterId = /^\d+$/.test(rawAfter) ? Number.parseInt(rawAfter, 10) : 0;
    const result = trafficStore.list(
      authTenant.tenantId,
      afterId,
      typeof req.query.run === 'string' ? req.query.run : undefined,
    );
    res.json({ ok: true, labId: publicLabId, ...result });
  });

  router.get('/api/traffic/stream', (req, res) => {
    const authTenant = resolveRuntimeAuthTenant(req, TRAFFIC_SCOPES);
    if (!authTenant) {
      return void res.status(401).json({ error: 'Authentication required to stream lab traffic.' });
    }
    const rawAfter = String(req.query.after ?? '0').trim();
    const afterId = /^\d+$/.test(rawAfter) ? Number.parseInt(rawAfter, 10) : 0;

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (event: string, payload: unknown) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const initial = trafficStore.list(
      authTenant.tenantId,
      afterId,
      typeof req.query.run === 'string' ? req.query.run : undefined,
    );
    writeEvent('init', {
      ok: true,
      labId: publicLabId,
      entries: initial.entries,
      latestId: initial.latestId,
      runId: initial.runId,
    });

    const unsubscribe = trafficStore.subscribe(authTenant.tenantId, (entry) => {
      writeEvent('traffic', {
        ok: true,
        labId: publicLabId,
        entry,
        latestId: entry.id,
      });
    });

    const heartbeat = setInterval(() => {
      if (res.writableEnded || res.destroyed) return;
      res.write(': heartbeat\n\n');
    }, 20_000);
    heartbeat.unref?.();

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearInterval(heartbeat);
      unsubscribe();
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  router.post('/api/traffic/clear', (req, res) => {
    const authTenant = resolveRuntimeAuthTenant(req, TRAFFIC_SCOPES);
    if (!authTenant) {
      return void res.status(401).json({ error: 'Authentication required to clear lab traffic.' });
    }
    const latestId = trafficStore.clear(authTenant.tenantId);
    res.json({ ok: true, labId: publicLabId, cleared: true, latestId, runId: trafficStore.runId });
  });

  router.post('/api/reset', (req, res) => {
    const authTenant = resolveRuntimeAuthTenant(req, RESET_SCOPES);
    if (!authTenant) {
      return void res.status(401).json({ error: 'Please launch this lab from the portal first.' });
    }
    tenants.reset(authTenant.tenantId);
    if (authTenant.fromCookie) {
      setSess(res, { tenant: authTenant.tenantId, lab: sessionLabId });
    }
    res.json({ ok: true, labId: publicLabId, reset: true });
  });

  // Load optional lab-specific routes before defaults so a lab can define its own route behavior.
  const customRoutesPath = join(spec.dir, 'routes.ts');
  if (existsSync(customRoutesPath)) {
    const mod = await import(labModuleUrl(customRoutesPath));
    const register: LabRoutesRegistrar | undefined = mod.default;
    if (typeof register === 'function') {
      const meta = register(router, ctx);
      if (meta?.extraNav) ctx.extraNav = [...ctx.extraNav, ...meta.extraNav];
      if (meta?.topicLabel) ctx.topicLabel = meta.topicLabel;
    }
  }

  // Academy educational web-testing tools & live lab status APIs
  registerEmailClientRoutes(router, ctx);
  registerResponseSandboxRoutes(router, ctx);
  registerWebhookInspectorRoutes(router, ctx);

  router.get('/api/status', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const { solved, solvedAt } = getLabSolvedState(db);
    const webhookCount = countWebhookEvents(db, s.tenant);
    res.json({
      labId: publicLabId,
      solved,
      solvedAt,
      sessionExp: s.exp ?? null,
      unreadEmails: countUnreadEmails(db),
      webhookCount,
      oobCount: webhookCount,
    });
  });

  router.post('/api/submit-flag', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const nowMs = Date.now();
    const cutoff = nowMs - SUBMIT_FLAG_WINDOW_MS;
    const recentFailures = (submitFlagFailuresByTenant.get(s.tenant) ?? []).filter(
      (ts) => ts > cutoff,
    );
    if (recentFailures.length >= SUBMIT_FLAG_MAX_FAILURES) {
      submitFlagFailuresByTenant.set(s.tenant, recentFailures);
      const retryAfterSec = Math.max(
        1,
        Math.ceil((recentFailures[0]! + SUBMIT_FLAG_WINDOW_MS - nowMs) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      return void res.status(429).json({
        correct: false,
        solved: getLabSolvedState(db).solved,
        error: 'Too many local verification attempts. Submit via the Try2AT Portal.',
        message: 'Too many local verification attempts. Submit via the Try2AT Portal.',
      });
    }
    const submitted = typeof req.body?.flag === 'string' ? req.body.flag.trim() : '';
    if (!submitted) {
      return void res.status(400).json({
        correct: false,
        solved: getLabSolvedState(db).solved,
        message: 'Flag token is required.',
      });
    }
    if (!verifyFlagWithLabSecret(secret, s.tenant, submitted)) {
      recentFailures.push(nowMs);
      if (submitFlagFailuresByTenant.size >= 5_000 && !submitFlagFailuresByTenant.has(s.tenant)) {
        const oldestTenant = submitFlagFailuresByTenant.keys().next().value;
        if (oldestTenant !== undefined) submitFlagFailuresByTenant.delete(oldestTenant);
      }
      submitFlagFailuresByTenant.set(s.tenant, recentFailures);
      return void res.status(400).json({
        correct: false,
        solved: getLabSolvedState(db).solved,
        message: 'Incorrect flag token.',
      });
    }
    if (recentFailures.length === 0) submitFlagFailuresByTenant.delete(s.tenant);
    const solvedAt = markLabSolved(db);
    res.json({ correct: true, solved: true, solvedAt, reported: reportSolve(s.tenant) });
  });

  // Mount template-specific SSR application routes (Blog, HR Portal, or default Shop storefront)
  if (spec.template === 'blog') {
    registerBlogTemplate(router, ctx);
  } else if (spec.template === 'hr') {
    registerHrTemplate(router, ctx);
  }

  // Default commercial storefront routes (skipped where template/custom routes already matched)
  registerShopRoutes(router, ctx);

  for (const mod of enabledModules) {
    mod.registerRoutes(router as unknown as Parameters<typeof mod.registerRoutes>[0], {
      needTenant,
      needActor,
    });
  }

  // SHP-006: Clean 404 handler (structured JSON for APIs, themed HTML for browser routes)
  router.use((req, res) => {
    if (req.path.startsWith('/api/') || req.headers.accept?.includes('application/json')) {
      return void res.status(404).json({ error: 'Route not found.' });
    }
    res
      .status(404)
      .type('html')
      .send(
        ctx.renderLabPage(req, {
          activeNav: '',
          body: `<div class="panel"><h2>404 — Page Not Found</h2><p>The page <code>${escHtml(req.path)}</code> does not exist in ${escHtml(theme.brand)}.</p><a class="btn" href="${escHtml(basePath)}/">Return to Storefront</a></div>`,
        }),
      );
  });

  // SHP-006: Centralized error handler — never leaks stack traces, secrets, or flags
  router.use(
    (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
      if (err instanceof RepoError || err instanceof TenantError) {
        if (req.path.startsWith('/api/') || req.headers.accept?.includes('application/json')) {
          return void res.status(err.status).json({ error: err.message });
        }
        return void res
          .status(err.status)
          .type('html')
          .send(
            `<!doctype html><meta charset=utf-8><title>Error ${err.status}</title><h1>Error ${err.status}</h1><p>${escHtml(err.message)}</p>`,
          );
      }

      const errMeta =
        typeof err === 'object' && err !== null
          ? (err as { status?: number; statusCode?: number; type?: string })
          : null;
      if (
        errMeta?.type === 'entity.too.large' ||
        errMeta?.status === 413 ||
        errMeta?.statusCode === 413
      ) {
        return void res.status(413).json({ error: 'Request payload too large.' });
      }
      const bodyParserStatus =
        errMeta !== null ? Number(errMeta.status ?? errMeta.statusCode ?? 500) : 500;
      const status = bodyParserStatus >= 400 && bodyParserStatus < 500 ? bodyParserStatus : 500;

      if (status >= 500) {
        console.error(
          `[lab:${spec.id}] unhandled error:`,
          redactFlags(redactSecrets(err instanceof Error ? err.message : String(err), [secret])),
        );
      }

      const clientMsg =
        status === 413
          ? 'Request payload too large.'
          : status === 400
            ? 'Malformed request payload.'
            : 'Internal server error.';

      if (req.path.startsWith('/api/') || req.headers.accept?.includes('application/json')) {
        return void res.status(status).json({ error: clientMsg });
      }
      res
        .status(status)
        .type('html')
        .send(
          `<!doctype html><meta charset=utf-8><title>Error ${status}</title><h1>Error ${status}</h1><p>${escHtml(clientMsg)}</p>`,
        );
    },
  );

  return { router, theme, tenants };
}
