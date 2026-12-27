import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';
import { createPortalApp } from '../../apps/portal/app.ts';
import { loadConfig } from '../../apps/portal/config.ts';
import {
  createServerlessLabHandler,
  type ServerlessLabHandler,
} from '../../apps/lab-shop/serverless.ts';
import { firebaseVerifier } from '../../core/identity.ts';
import { openStore } from '../../core/store.ts';

export type NodeHttpHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

/**
 * Create a lazily initialized serverless handler for the Try2AT Portal API.
 * Reuses the initialized Express app across warm Cloud Functions invocations.
 */
export function createPortalApiHandler(env: NodeJS.ProcessEnv = process.env): NodeHttpHandler {
  let appPromise: Promise<express.Express> | null = null;

  const ensureApp = () => {
    if (!appPromise) {
      appPromise = (async () => {
        const cfg = loadConfig({
          ...env,
          TRUST_PROXY: env.TRUST_PROXY ?? '1',
          NODE_ENV: env.NODE_ENV ?? 'production',
        });
        const store = await openStore();
        const verifier = cfg.socialLogin ? await firebaseVerifier() : undefined;
        return createPortalApp(cfg, store, verifier);
      })().catch((err) => {
        appPromise = null;
        throw err;
      });
    }
    return appPromise;
  };

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const app = await ensureApp();
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app(req as unknown as express.Request, res as unknown as express.Response);
    });
  };
}

/**
 * Create a lazily initialized serverless handler for the Try2AT Multi-Lab Hub.
 * Runs all VPS-less labs with pure `:memory:` per-tenant SQLite isolation.
 */
export function createLabHubHandler(): ServerlessLabHandler {
  return createServerlessLabHandler({
    solveReportUrl: process.env.PORTAL_INTERNAL_URL ?? process.env.WEB_ORIGIN,
    dataDir: ':memory:',
    tenantOptions: {
      memory: true,
    },
  });
}
