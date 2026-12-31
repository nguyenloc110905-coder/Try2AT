import express from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { LabSpec } from '@try2at/lab-contract';
import { examStageAlias, redactFlags } from '../../core/crypto.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { labHostGate } from '../../core/lab-host.ts';
import { createLabRouter } from './lab-router.ts';
import type { Tenants, TenantsOptions } from './tenant.ts';
import { escHtml } from './ui.ts';

export interface ServerlessLabOptions {
  /** Per-lab derived HMAC secrets map (`{ [labId]: labSecret }`). NEVER pass `MASTER_SECRET`. */
  secrets?: Record<string, string>;
  /** Optional explicit list of LabSpec objects to mount (defaults to all labs in `labs/`). */
  specs?: LabSpec[];
  /** Optional subset of lab IDs to load from `labs/`. */
  labIds?: string[];
  /** Storage mode: defaults to `':memory:'` for zero-write serverless execution. */
  dataDir?: string;
  /** Portal origin for Academy "Back to lab description" links. */
  portalOrigin?: string;
  /** Portal address told when a learner solves a lab. */
  solveReportUrl?: string;
  /** LRU / TTL cache configuration for tenant SQLite databases. */
  tenantOptions?: TenantsOptions;
}

/** FLG-021 (Invariant #2): Fail closed if `MASTER_SECRET` is ever injected into the labHub runtime. */
export function assertNoMasterSecretInLabHub(env: NodeJS.ProcessEnv = process.env): void {
  if (env.MASTER_SECRET) {
    throw new Error(
      'SECURITY VIOLATION (FLG-021): labHub serverless runtime must receive only derived LAB_SECRETS_JSON, never MASTER_SECRET.',
    );
  }
}

export interface MountedLabInfo {
  id: string;
  title: string;
  brand: string;
  theme: string;
  template: string;
  class: string;
  difficulty: string;
  path: string;
  examOnly?: boolean;
}

export interface ServerlessLabHandler {
  (req: IncomingMessage, res: ServerResponse): Promise<void>;
  /** Close all open tenant SQLite databases across every mounted lab. */
  close: () => Promise<void>;
  /** Inspect mounted labs (triggers lazy initialization if not yet loaded). */
  getMountedLabs: () => Promise<MountedLabInfo[]>;
}

function renderIndexHtml(mounted: MountedLabInfo[], portalOrigin: string): string {
  const rows = mounted
    .map(
      (m) =>
        `<tr>
          <td><strong>${escHtml(m.brand)}</strong></td>
          <td><a href="${escHtml(m.path)}/">${escHtml(m.title)}</a> <code>(${escHtml(m.id)})</code></td>
          <td><code>${escHtml(m.template)}</code></td>
          <td><code>Class ${escHtml(m.class)}</code></td>
        </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Try2AT Serverless Lab Hub</title>
  <style>
    body{font-family:Inter,system-ui,sans-serif;max-width:920px;margin:2rem auto;padding:0 1.25rem;line-height:1.6;color:#0f172a;background:#f8fafc}
    h1{margin:0 0 0.35rem}
    table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;margin-top:1.25rem}
    th,td{text-align:left;padding:0.75rem 0.9rem;border-bottom:1px solid #e2e8f0}
    th{font-size:0.78rem;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;background:#f1f5f9}
    code{background:#f1f5f9;padding:0.15rem 0.4rem;border-radius:4px;font-size:0.85em}
    a{color:#ea580c;text-decoration:none;font-weight:600}
    a:hover{text-decoration:underline}
  </style>
</head>
<body>
  <h1>Try2AT Serverless Lab Hub</h1>
  <p>${mounted.length} labs ready with zero-VPS per-tenant isolation. Launch from <a href="${escHtml(portalOrigin)}/labs">Try2AT Academy</a> to receive a signed tenant session.</p>
  <table>
    <thead><tr><th>Brand</th><th>Lab</th><th>Template</th><th>Class</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4">No labs mounted.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

/**
 * Create a VPS-less serverless HTTP handler compatible with Firebase Cloud Functions,
 * Cloud Run, Node `http.createServer`, or any standard `(IncomingMessage, ServerResponse)` runtime.
 * Lazily loads labs on the first request and uses pure `:memory:` per-tenant SQLite by default.
 */
export function createServerlessLabHandler(opts: ServerlessLabOptions = {}): ServerlessLabHandler {
  assertNoMasterSecretInLabHub();
  const dataDir =
    opts.dataDir ??
    (process.env.LAB_STORAGE === 'disk' ? (process.env.DATA_ROOT ?? 'data') : ':memory:');
  const isMemory = dataDir === ':memory:' || opts.tenantOptions?.memory === true;
  const portalOrigin =
    opts.portalOrigin ??
    process.env.PORTAL_URL ??
    process.env.WEB_ORIGIN ??
    'http://localhost:3001';

  let initPromise: Promise<{
    app: express.Express;
    mounted: MountedLabInfo[];
    tenantsList: Tenants[];
  }> | null = null;

  const ensureInitialized = () => {
    assertNoMasterSecretInLabHub();
    if (!initPromise) {
      initPromise = (async () => {
        const explicitSecrets =
          opts.secrets ??
          (process.env.LAB_SECRETS_JSON
            ? (JSON.parse(process.env.LAB_SECRETS_JSON) as Record<string, string>)
            : {});

        const specs: LabSpec[] =
          opts.specs ?? (opts.labIds ?? listLabIds()).map((id) => loadLab(id));

        const app = express();
        app.disable('x-powered-by');
        app.use(labHostGate(process.env.LAB_BASE_DOMAIN));
        const defaultJson = express.json({ limit: '64kb' });
        app.use((req, res, next) => {
          if (req.path.endsWith('/api/uploads')) return next();
          defaultJson(req, res, next);
        });

        const mounted: MountedLabInfo[] = [];
        const tenantsList: Tenants[] = [];

        for (const spec of specs) {
          const secret = explicitSecrets[spec.id];
          if (!secret) {
            throw new Error(
              `Serverless Lab Hub requires derived LAB_SECRETS_JSON or explicit secrets['${spec.id}']`,
            );
          }
          const isExamOnly = Boolean(spec.examOnly);
          const mountPath = isExamOnly
            ? `/stage/${examStageAlias(secret, spec.id)}`
            : `/lab/${spec.id}`;
          const labDataDir = isMemory ? ':memory:' : join(dataDir, `lab-${spec.id}`);
          const { router, theme, tenants } = await createLabRouter({
            spec,
            secret,
            basePath: mountPath,
            dataDir: labDataDir,
            portalOrigin,
            solveReportUrl: opts.solveReportUrl,
            tenantOptions: {
              ...opts.tenantOptions,
              memory: isMemory,
            },
          });
          app.use(mountPath, router);
          tenantsList.push(tenants);
          mounted.push({
            id: spec.id,
            title: spec.title,
            brand: theme.brand,
            theme: spec.theme,
            template: spec.template,
            class: spec.class,
            difficulty: spec.difficulty ?? 'practitioner',
            path: mountPath,
            ...(isExamOnly ? { examOnly: true } : {}),
          });
        }

        const publicMounted = mounted.filter((m) => !m.examOnly);

        app.get('/healthz', (_req, res) => {
          res.json({
            ok: true,
            mode: 'serverless',
            storage: isMemory ? 'memory' : 'disk',
            labs: mounted.length,
          });
        });

        app.get('/labs', (req, res) => {
          const wantsJson =
            req.query.format === 'json' ||
            String(req.headers.accept ?? '').includes('application/json');
          if (wantsJson) {
            return void res.json({ ok: true, count: publicMounted.length, labs: publicMounted });
          }
          res.type('html').send(renderIndexHtml(publicMounted, portalOrigin));
        });

        app.get('/', (_req, res) => {
          res.type('html').send(renderIndexHtml(publicMounted, portalOrigin));
        });

        app.use((req, res) => {
          if (
            req.path.includes('/api/') ||
            String(req.headers.accept ?? '').includes('application/json')
          ) {
            return void res.status(404).json({ error: 'Lab or route not found.' });
          }
          res
            .status(404)
            .type('html')
            .send(
              '<!doctype html><meta charset=utf-8><title>Not Found</title><h1>404 — Lab Not Found</h1><p><a href="/labs">Browse available labs</a></p>',
            );
        });

        app.use(
          (
            err: unknown,
            req: express.Request,
            res: express.Response,
            _next: express.NextFunction,
          ) => {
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
            if (
              errMeta?.type === 'entity.parse.failed' ||
              errMeta?.status === 400 ||
              errMeta?.statusCode === 400
            ) {
              return void res.status(400).json({ error: 'Malformed request payload.' });
            }
            console.error(
              '[lab-serverless] unhandled error:',
              redactFlags(err instanceof Error ? err.message : String(err)),
            );
            if (req.path.includes('/api/')) {
              return void res.status(500).json({ error: 'Internal server error.' });
            }
            res
              .status(500)
              .type('html')
              .send(
                '<!doctype html><meta charset=utf-8><title>Error</title><h1>Internal Server Error</h1><p>Please try again later.</p>',
              );
          },
        );

        return { app, mounted, tenantsList };
      })().catch((err) => {
        initPromise = null;
        throw err;
      });
    }
    return initPromise;
  };

  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const { app } = await ensureInitialized();
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app(req as unknown as express.Request, res as unknown as express.Response);
    });
  };

  handler.close = async () => {
    if (!initPromise) return;
    const state = await initPromise;
    for (const t of state.tenantsList) t.closeAll();
    initPromise = null;
  };

  handler.getMountedLabs = async () => {
    const state = await ensureInitialized();
    return [...state.mounted];
  };

  return handler;
}
