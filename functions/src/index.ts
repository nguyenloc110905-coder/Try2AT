/**
 * Try2AT Web Security Academy — Firebase Cloud Functions v2 Entrypoints
 *
 * Exports:
 *  - `portalApi`: Zero-VPS serverless Try2AT Portal API (`/api/**`)
 *  - `labHub`:    Zero-VPS serverless Multi-Lab Hub (separate origin, `:memory:` per-tenant SQLite,
 *                 receives ONLY derived `LAB_SECRETS_JSON` — NEVER `MASTER_SECRET`)
 */
import { onRequest } from 'firebase-functions/v2/https';
import { createLabHubHandler, createPortalApiHandler } from './handlers.ts';

const portalApiHandler = createPortalApiHandler();
const labHubHandler = createLabHubHandler();

export const portalApi = onRequest(
  {
    region: process.env.FIREBASE_FUNCTIONS_REGION || 'us-central1',
    memory: '512MiB',
    timeoutSeconds: 60,
    maxInstances: 20,
    concurrency: 80,
    secrets: ['MASTER_SECRET'],
  },
  (req, res) => portalApiHandler(req, res),
);

export const labHub = onRequest(
  {
    region: process.env.FIREBASE_FUNCTIONS_REGION || 'us-central1',
    memory: '1GiB',
    timeoutSeconds: 60,
    maxInstances: 20,
    concurrency: 40,
    secrets: ['LAB_SECRETS_JSON'],
  },
  (req, res) => labHubHandler(req, res),
);
