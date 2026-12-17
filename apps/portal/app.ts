import express from 'express';
import type { IdentityVerifier } from '../../core/identity.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PortalStore } from '../../core/store.ts';
import { PortalMetrics } from './metrics.ts';
import type { Config } from './config.ts';
import {
  type Authed,
  csrf,
  errorHandler,
  notFound,
  requireAuth,
  requireStaff,
  securityHeaders,
  wrap,
} from './http.ts';
import { LabsService } from './labs-service.ts';
import { academyRoutes } from './routes/academy.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { homeRoute, labRoutes } from './routes/labs.ts';
import { staffRoutes } from './routes/staff.ts';

export function createApp(cfg: Config, store: PortalStore, verifier?: IdentityVerifier) {
  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', 1);
  app.use(securityHeaders());
  app.use(express.json({ limit: '16kb' }));
  app.use('/api', csrf(cfg));

  const auth = requireAuth(cfg, (id) => store.getUser(id));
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
  const labs = new LabsService(store, cfg);
  app.get('/healthz', (_q, r) => void r.send('ok'));
  /** INF-017: Hiển thị phiên bản đang chạy trên portal. */
  app.get('/api/version', (_q, r) => void r.json({ version: pkgVersion }));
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
  app.use('/api', authRoutes(cfg, store, auth, verifier));
  app.use('/api', academyRoutes(store, labs, auth));
  app.get(
    '/api/me/progress',
    auth,
    wrap(async (req, res) => res.json(await labs.myProgress((req as Authed).user.id))),
  );
  app.use('/api/home', homeRoute(labs, store, auth));
  app.use('/api/labs', labRoutes(labs, auth));
  app.use('/api/staff', staffRoutes(store, auth, requireStaff));
  app.use('/api/admin', adminRoutes(store, labs, auth, requireStaff));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

/** Alias used by Firebase Cloud Functions v2 entrypoint (`functions/src/index.ts`). */
export const createPortalApp = createApp;
