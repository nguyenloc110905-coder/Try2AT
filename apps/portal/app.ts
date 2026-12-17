import express from 'express';
import type { LabSpec } from '@try2at/lab-contract';
import type { IdentityVerifier } from '../../core/identity.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PortalStore } from '../../core/store.ts';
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
  securityHeaders,
  wrap,
} from './http.ts';
import { LabsService } from './labs-service.ts';
import { academyRoutes } from './routes/academy.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { internalRoutes } from './routes/internal.ts';
import { homeRoute, labRoutes } from './routes/labs.ts';
import { staffRoutes } from './routes/staff.ts';

export interface CreateAppOptions {
  logSink?: (entry: StructuredRequestLog) => void;
  catalogOverride?: () => LabSpec[];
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
  app.use(securityHeaders());
  app.use(
    requestLogger(opts?.logSink, [
      cfg.master,
      cfg.internalApiKey,
      ...(cfg.previousMasters ?? []),
      ...(cfg.previousInternalApiKeys ?? []),
    ]),
  );

  // API-011: Early body-size enforcement: 16 KB for lab notes, 32 KB default for all other JSON bodies.
  const json32kb = express.json({ limit: '32kb' });
  const json16kb = express.json({ limit: '16kb' });
  app.use((req, res, next) => {
    if (
      (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') &&
      /^\/api\/labs\/[^/]+\/notes(?:\/[^/]+)?\/?$/.test(req.path)
    ) {
      return json16kb(req, res, next);
    }
    return json32kb(req, res, next);
  });

  app.use('/api', csrf(cfg));

  const auth = requireAuth(cfg, store);
  const metrics = new PortalMetrics();
  app.use((_req, res, next) => {
    const start = performance.now();
    res.on('finish', () => metrics.recordRequest(performance.now() - start));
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
  const labs = new LabsService(store, cfg, opts?.catalogOverride);

  app.get('/healthz', (_q, r) => void r.send('ok'));

  /** API-017: Unauthenticated liveness/readiness health endpoint with version & checks. */
  app.get('/api/healthz', (_q, r) => {
    const labsLoaded = labs.visible().length;
    r.status(200).json({
      ok: true,
      status: 'ok',
      version: pkgVersion,
      commit: buildCommit,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      ts: Date.now(),
      checks: {
        store: 'ok',
        labsLoaded,
      },
    });
  });

  /** INF-017 / CID-038: Hiển thị phiên bản & mã commit đang chạy trên portal. */
  app.get(
    '/api/version',
    (_q, r) =>
      void r.json({
        version: pkgVersion,
        commit: buildCommit,
        env: process.env.NODE_ENV || 'development',
      }),
  );

  /** Live maintenance banner state (non-sensitive public status). */
  app.get('/api/maintenance', (_q, r) => {
    const m = labs.getMaintenanceState();
    r.json({ enabled: m.enabled, message: m.message, eta: m.eta, updatedAt: m.updatedAt });
  });

  /** OBS-017: Điểm đo hiệu năng nội bộ cho staff. */
  app.get(
    '/api/admin/metrics',
    auth,
    requireStaff,
    wrap(async (_req, res) => {
      const events = await store.listEvents(500);
      const launches = events.filter((e) => e.type === 'launch').length;
      const solves = events.filter((e) => e.type === 'solve').length;
      res.json({ ...metrics.snapshot(), launches, solves });
    }),
  );

  // INT-001..INT-025: Internal service-to-service endpoints (X-Internal-Key only).
  app.use('/api/internal', internalRoutes(cfg, store, labs));

  app.use('/api', authRoutes(cfg, store, auth, verifier));
  app.use('/api', academyRoutes(store, labs, auth));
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
  app.use('/api/labs', labRoutes(labs, auth, cfg));
  app.use('/api/staff', staffRoutes(store, auth, requireStaff));
  app.use('/api/admin', adminRoutes(store, labs, auth, requireStaff));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

/** Alias used by Firebase Cloud Functions v2 entrypoint (`functions/src/index.ts`). */
export const createPortalApp = createApp;
