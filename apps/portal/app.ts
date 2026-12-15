import express from 'express';
import type { IdentityVerifier } from '../../core/identity.ts';
import type { PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import { type Authed, csrf, errorHandler, notFound, requireAuth, requireStaff, securityHeaders, wrap } from './http.ts';
import { LabsService } from './labs-service.ts';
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
  const labs = new LabsService(store, cfg);
  app.get('/healthz', (_q, r) => void r.send('ok'));
  app.use('/api', authRoutes(cfg, store, auth, verifier));
  app.get('/api/me/progress', auth, wrap(async (req, res) => res.json(await labs.myProgress((req as Authed).user.id))));
  app.use('/api/home', homeRoute(labs, store, auth));
  app.use('/api/labs', labRoutes(labs, auth));
  app.use('/api/staff', staffRoutes(store, auth, requireStaff));
  app.use('/api/admin', adminRoutes(store, labs, auth, requireStaff));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
