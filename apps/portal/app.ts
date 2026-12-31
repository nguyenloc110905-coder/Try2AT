import express from 'express';
import type { LabSpec } from '@try2at/lab-contract';
import {
  createDistributedCache,
  createSessionCache,
  type DistributedCache,
} from '../../core/distributed-cache.ts';
import { getFirebaseHealth } from '../../core/firebase.ts';
import type { IdentityVerifier } from '../../core/identity.ts';
import { PlatformMetrics, PROMETHEUS_CONTENT_TYPE } from '../../core/metrics.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MemoryStore, type PortalStore } from '../../core/store.ts';
import { PortalMetrics } from './metrics.ts';
import type { Config } from './config.ts';
import {
  type Authed,
  type StructuredRequestLog,
  csrf,
  errorHandler,
  notFound,
  requestLogger,
  requireAuth,
  requireStaff,
  requireStaffOrInternalKey,
  wrap,
} from './http.ts';
import { SharedReads } from '../../core/shared-reads.ts';
import { createSecurityHeadersMiddleware } from './security-headers.ts';
import { wakeLabHub } from './lab-wake.ts';
import { LabsService, type LabVerifier } from './labs-service.ts';
import { ExamService } from './exams.ts';
import { MissionsService } from './missions.ts';
import { academyRoutes } from './routes/academy.ts';
import {
  AdminLocalGate,
  attachReasonToAudit,
  backupUserBeforeDelete,
  localSurfaceOnly,
} from './admin-local.ts';
import { SiteControlsService } from './site-controls.ts';
import { adminControlRoutes } from './routes/admin-control.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { billingRoutes } from './routes/billing.ts';
import { communityRoutes } from './routes/community.ts';
import { examRoutes } from './routes/exam.ts';
import { internalRoutes } from './routes/internal.ts';
import { homeRoute, labEventRoutes, labRoutes } from './routes/labs.ts';
import { orgRoutes } from './routes/orgs.ts';
import { ssoRoutes, type OidcDnsLookup } from './routes/sso.ts';
import { staffRoutes } from './routes/staff.ts';

export interface CreateAppOptions {
  logSink?: (entry: StructuredRequestLog) => void;
  catalogOverride?: () => LabSpec[];
  metrics?: PlatformMetrics;
  examNow?: () => number;
  examFile?: string;
  missionsNow?: () => number;
  cache?: DistributedCache;
  fetchImpl?: typeof fetch;
  ssoLookupImpl?: OidcDnsLookup;
  ssoNow?: () => number;
  verifyLab?: LabVerifier;
}

export function createApp(
  cfg: Config,
  store: PortalStore,
  verifier?: IdentityVerifier,
  opts?: CreateAppOptions,
) {
  const app = express();
  const startedAt = Date.now();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', 1);
  app.use(createSecurityHeadersMiddleware({ enableHsts: cfg.secureCookies }));
  const isLocalConsole = cfg.adminSurface === 'local';
  if (isLocalConsole) {
    attachReasonToAudit(store);
    app.use(localSurfaceOnly);
  }
  app.use(
    requestLogger(opts?.logSink, [
      cfg.master,
      cfg.internalApiKey,
      cfg.stripeSecretKey,
      cfg.stripeWebhookSecret,
      cfg.payosApiKey,
      cfg.payosChecksumKey,
      cfg.payosWebhookSecret,
      ...(cfg.previousMasters ?? []),
      ...(cfg.previousInternalApiKeys ?? []),
    ]),
  );

  // API-011 / SEC-013: Early body-size enforcement: 16 KB for lab notes, 72 KB envelope for Repeater proxy (64 KB strict cap inside route), 32 KB default elsewhere.
  // Capture exact UTF-8 rawBody for cryptographic HMAC webhook signature verification.
  const captureRawBody = (req: express.Request, _res: express.Response, buf: Buffer) => {
    if (buf.length > 0) {
      (req as Partial<Authed>).rawBody = buf.toString('utf8');
    }
  };
  const json72kb = express.json({ limit: '72kb', verify: captureRawBody });
  const json32kb = express.json({ limit: '32kb', verify: captureRawBody });
  const json16kb = express.json({ limit: '16kb', verify: captureRawBody });
  const samlUrlencoded = express.urlencoded({ extended: false, limit: '192kb' });
  const samlJson = express.json({ limit: '192kb', verify: captureRawBody });
  app.use((req, res, next) => {
    if (req.method === 'POST' && /^\/api\/auth\/saml\/[^/]+\/acs\/?$/.test(req.path)) {
      if (req.is('application/x-www-form-urlencoded')) {
        return samlUrlencoded(req, res, next);
      }
      return samlJson(req, res, next);
    }
    if (
      (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') &&
      /^\/api\/labs\/[^/]+\/notes(?:\/[^/]+)?\/?$/.test(req.path)
    ) {
      return json16kb(req, res, next);
    }
    if (
      req.method === 'POST' &&
      (/^\/api\/labs\/[^/]+\/proxy\/?$/.test(req.path) ||
        /^\/api\/exams\/[^/]+\/stage\/\d+\/proxy\/?$/.test(req.path))
    ) {
      return json72kb(req, res, next);
    }
    return json32kb(req, res, next);
  });

  app.use('/api', csrf(cfg));

  const cache = opts?.cache ?? createDistributedCache();
  // Enable 30s session caching for Firestore/remote stores, Redis REST, or explicitly injected caches;
  // local dev/test MemoryStore is already an O(1) in-memory map so direct `store.d.sessions` mutations stay live.
  const useSessionCache =
    Boolean(opts?.cache) || cache.mode === 'redis-rest' || !(store instanceof MemoryStore);
  const sessionCache = useSessionCache ? createSessionCache(cache, 30) : undefined;
  if (sessionCache) {
    store.onSessionRevoked?.((sid) => sessionCache.invalidate(sid));
  }

  const auth = requireAuth(cfg, store, sessionCache);
  const sharedReads = new SharedReads(store, store instanceof MemoryStore ? 0 : 20_000);
  const metrics = new PortalMetrics();
  const platformMetrics = opts?.metrics ?? new PlatformMetrics({ startedAtMs: startedAt });
  app.use((req, res, next) => {
    const start = performance.now();
    const cleanPath = (req.originalUrl || req.path || '/').split('?')[0] || '/';
    // Capture structured flag submit outcomes when JSON response is emitted.
    const origJson = res.json.bind(res);
    let submitPayload: { correct?: boolean } | null = null;
    if (req.method === 'POST' && /^\/api\/labs\/[^/]+\/submit\/?$/.test(cleanPath)) {
      res.json = ((body: unknown) => {
        if (body && typeof body === 'object' && 'correct' in body) {
          submitPayload = body as { correct?: boolean };
        }
        return origJson(body);
      }) as typeof res.json;
    }

    res.on('finish', () => {
      const durationMs = performance.now() - start;
      metrics.recordRequest(durationMs);
      platformMetrics.recordHttpRequest(req.method, cleanPath, res.statusCode, durationMs);

      const launchMatch = /^\/api\/labs\/([^/]+)\/launch\/?$/.exec(cleanPath);
      if (req.method === 'POST' && launchMatch) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          platformMetrics.recordLabLaunch(launchMatch[1]);
        } else if (res.statusCode >= 500) {
          platformMetrics.recordLabLaunchFailure(`http_${res.statusCode}`);
        }
      }

      const submitMatch = /^\/api\/labs\/([^/]+)\/submit\/?$/.exec(cleanPath);
      if (req.method === 'POST' && submitMatch) {
        if (res.statusCode === 429) {
          platformMetrics.recordFlagSubmit(submitMatch[1], 'rate_limited');
        } else if (res.statusCode >= 200 && res.statusCode < 300 && submitPayload) {
          platformMetrics.recordFlagSubmit(
            submitMatch[1],
            submitPayload.correct ? 'correct' : 'incorrect',
          );
        }
      }
    });
    next();
  });
  const pkgVersion = (() => {
    try {
      return (
        JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8'))
          .version ?? '0.0.0'
      );
    } catch {
      return '0.0.0';
    }
  })();
  const buildCommit = (process.env.BUILD_COMMIT || process.env.GITHUB_SHA || 'dev').slice(0, 12);
  const labs = new LabsService(store, cfg, opts?.catalogOverride, cache, opts?.verifyLab);
  const exams = new ExamService(store, labs, cfg, {
    now: opts?.examNow,
    file: opts?.examFile,
  });
  const missions = new MissionsService(store, labs, { now: opts?.missionsNow });
  labs.setActiveExamLabsResolver((uid) => exams.activeExamLabIds(uid));
  labs.setExamStageTokenResolver((uid, token) => exams.resolveStageToken(uid, token));
  const storeMode =
    store.constructor?.name === 'FirestoreStore' || process.env.STORE === 'firestore'
      ? 'firestore'
      : 'memory';

  const site = new SiteControlsService(store, labs);
  if (!isLocalConsole) app.use(site.middleware(auth));

  // Everything under /api/admin and /api/staff goes through this instead of plain `auth`.
  const gate = isLocalConsole ? new AdminLocalGate(cfg, store) : null;
  const adminAuth: express.RequestHandler = gate
    ? (req, res, next) =>
        void auth(req, res, (err?: unknown) =>
          err ? next(err) : gate.requireUnlocked(req, res, next),
        )
    : auth;
  const adminOn = cfg.adminSurface !== 'off';

  app.get('/healthz', (_q, r) => void r.send('ok'));
  app.get(
    ['/api/home', '/api/labs'],
    wakeLabHub(cfg.labUrlTemplate, { fetchImpl: opts?.fetchImpl }),
  );

  /** API-017 / OBS-023: Unauthenticated liveness & deep readiness health endpoint (zero secret leakage). */
  app.get(
    '/api/healthz',
    wrap(async (_q, r) => {
      const labsLoaded = labs.visible().length;
      const uptimeSeconds = Math.floor((Date.now() - startedAt) / 1000);
      const fb = await getFirebaseHealth();
      r.status(200).json({
        ok: true,
        status: 'ok',
        version: pkgVersion,
        commit: buildCommit,
        uptimeSec: uptimeSeconds,
        uptimeSeconds,
        storeMode,
        labsLoaded,
        firebaseHealth: {
          initialized: fb.initialized,
          mode: fb.mode,
          configured: Boolean(fb.projectId),
          hasAuth: fb.hasAuth,
          hasFirestore: fb.hasFirestore,
        },
        ts: Date.now(),
        checks: {
          store: 'ok',
          labsLoaded,
        },
      });
    }),
  );

  /** INF-017 / CID-038: Return version publicly; expose commit & env strictly to authenticated staff. */
  app.get(
    '/api/version',
    (req, res, next) => {
      auth(req, res, () => next());
    },
    (req, res) => {
      const caller = (req as Partial<Authed>).user;
      if (caller?.role === 'staff') {
        return void res.json({
          ok: true,
          version: pkgVersion,
          commit: buildCommit,
          env: process.env.NODE_ENV || 'development',
        });
      }
      res.json({
        ok: true,
        version: pkgVersion,
      });
    },
  );

  /** Live maintenance banner state (non-sensitive public status, durably hydrated from platform_state). */
  app.get(
    '/api/maintenance',
    wrap(async (_q, r) => {
      const m = await labs.getMaintenanceStateAsync();
      r.json({
        enabled: m.enabled,
        mode: m.mode ?? 'banner',
        message: m.message,
        eta: m.eta,
        updatedAt: m.updatedAt,
      });
    }),
  );

  /**
   * OBS-016 / OBS-017 / OBS-023 / OBS-026:
   * Prometheus-compatible metrics endpoint guarded by `requireStaff` OR valid `X-Internal-Key`.
   * Returns `text/plain; version=0.0.4` by default, or structured JSON via `?format=json`.
   */
  app.get('/api/metrics', requireStaffOrInternalKey(cfg, auth), (req, res) => {
    if (req.query.format === 'json') {
      return void res.json(platformMetrics.snapshot());
    }
    res.setHeader('Content-Type', PROMETHEUS_CONTENT_TYPE);
    res.status(200).end(platformMetrics.toPrometheusText());
  });

  /** OBS-017: Điểm đo hiệu năng nội bộ cho staff. */
  if (adminOn)
    app.get(
      '/api/admin/metrics',
      adminAuth,
      requireStaff,
      wrap(async (_req, res) => {
        const events = await store.listEvents(500);
        const launches = events.filter((e) => e.type === 'launch').length;
        const solves = events.filter((e) => e.type === 'solve').length;
        const snap = platformMetrics.snapshot();
        res.json({
          ...metrics.snapshot(),
          p50Ms: snap.latency.p50Ms,
          p95Ms: snap.latency.p95Ms,
          p99Ms: snap.latency.p99Ms,
          errorRate: snap.requests.errorRate,
          error5xxRate: snap.slo.error5xxRate,
          labLaunchSuccessRate: snap.slo.labLaunchSuccessRate,
          slo: snap.slo,
          rateLimitHits: snap.rateLimitHits.total,
          launches,
          solves,
        });
      }),
    );

  app.use('/api/lab-events', labEventRoutes(labs));

  // INT-001..INT-025: Internal service-to-service endpoints (X-Internal-Key only).
  app.use('/api/internal', internalRoutes(cfg, store, labs));

  app.use(
    '/api',
    authRoutes(cfg, store, auth, verifier, sessionCache, cache, () => site.assertOpen('signups')),
  );
  app.use(
    '/api/auth',
    ssoRoutes(cfg, store, {
      cache,
      sessionCache,
      fetchImpl: opts?.fetchImpl,
      lookupImpl: opts?.ssoLookupImpl,
      now: opts?.ssoNow,
    }),
  );
  app.use(
    '/api/billing',
    billingRoutes(cfg, store, auth, {
      fetchImpl: opts?.fetchImpl,
      cache,
      isPaused: () => site.isPaused('billing'),
    }),
  );
  app.get(
    '/api/me/org-invites',
    auth,
    wrap(async (req, res) => {
      const user = (req as Authed).user;
      const normEmail = user.email?.trim().toLowerCase() ?? '';
      if (!normEmail) {
        return void res.json({ invites: [] });
      }
      const now = Date.now();
      const invites = (await store.listOrgInvitesForEmail(normEmail)).filter(
        (inv) => inv.status === 'pending' && inv.expiresAt > now,
      );
      res.json({ invites });
    }),
  );
  app.use('/api/orgs', orgRoutes(store, labs, auth, cfg.webOrigin, cfg.master));
  app.use('/api', academyRoutes(store, labs, auth, missions, cfg, sharedReads));
  app.use('/api/community', communityRoutes(store, labs, auth, sharedReads));
  app.get(
    '/api/me/progress',
    auth,
    wrap(async (req, res) => res.json(await labs.myProgress((req as Authed).user.id))),
  );
  /** API-053: Tổng hợp tiến độ người học theo từng chương. */
  app.get(
    '/api/me/summary',
    auth,
    wrap(async (req, res) => res.json(await labs.mySummary((req as Authed).user.id))),
  );
  app.use('/api/home', homeRoute(labs, store, auth));
  app.use('/api/exams', examRoutes(exams, auth));
  app.use('/api/labs', labRoutes(labs, auth, cfg));
  if (gate) app.use('/api/admin-session', gate.routes(auth));
  if (adminOn) {
    app.use('/api/staff', staffRoutes(store, adminAuth, requireStaff));
    app.use(
      '/api/admin',
      adminControlRoutes(store, labs, site, adminAuth, requireStaff, {
        sessionCache,
        ...(isLocalConsole ? { beforeDelete: (uid) => backupUserBeforeDelete(store, uid) } : {}),
      }),
      adminRoutes(store, labs, adminAuth, requireStaff, sessionCache),
    );
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

/** Alias used by Firebase Cloud Functions v2 entrypoint (`functions/src/index.ts`). */
export const createPortalApp = createApp;
