import express from 'express';
import type { IdentityVerifier } from '../../core/identity.ts';
import type { PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import { csrf, errorHandler, ipLimiter, notFound, requestLog, requireAuth, requireStaff, securityHeaders } from './http.ts';
import { CommunityService } from './community.ts';
import { InviteService } from './invites.ts';
import { ProfileService } from './profile.ts';
import { communityRoutes } from './routes/community.ts';
import { LabsService } from './labs-service.ts';
import { authRoutes } from './routes/auth.ts';
import { homeRoute, labRoutes } from './routes/labs.ts';
import { staffRoutes } from './routes/staff.ts';

export function createApp(cfg: Config, store: PortalStore, verifier?: IdentityVerifier) {
  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', 1);
  app.use(requestLog(cfg));
  app.use(securityHeaders());
  app.use(express.json({ limit: '16kb' }));
  app.get('/healthz', (_q, r) => void r.send('ok'));
  app.get('/readyz', async (_q, r) => { try { await store.ping(); r.send('ready'); } catch { r.status(503).send('store unavailable'); } });
  app.use('/api', ipLimiter(cfg.apiRatePerMin));
  app.use('/api', csrf(cfg));

  const auth = requireAuth(cfg, (id) => store.getUser(id));
  const labs = new LabsService(store, cfg);
  const invites = new InviteService(store, cfg);
  app.use('/api', authRoutes(cfg, store, auth, invites, verifier));
  const community = new CommunityService(store, labs);
  app.use('/api', communityRoutes(community, new ProfileService(store, labs, cfg), auth));
  app.use('/api/home', homeRoute(labs, store, auth));
  app.use('/api/labs', labRoutes(labs, auth));
  app.use('/api/staff', staffRoutes(store, auth, requireStaff, invites, labs, community));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
