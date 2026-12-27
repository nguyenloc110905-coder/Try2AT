import express from 'express';
import { join } from 'node:path';
import { examStageAlias, redactSecrets } from '../../core/crypto.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import { labHostGate } from '../../core/lab-host.ts';
import { createLabRouter, solveReportUrl } from './lab-router.ts';
import { escHtml } from './ui.ts';

// FLG-021: Lab runtimes MUST NEVER receive MASTER_SECRET. Fail closed if misconfigured.
if (process.env.MASTER_SECRET) {
  throw new Error(
    'SECURITY VIOLATION (FLG-021): lab-shop runtime must receive only LAB_SECRET / LAB_SECRETS_JSON, never MASTER_SECRET.',
  );
}

const app = express();
app.disable('x-powered-by');
app.use(labHostGate(process.env.LAB_BASE_DOMAIN));
const defaultJson = express.json({ limit: '64kb' });
app.use((req, res, next) => {
  if (req.path.endsWith('/api/uploads')) return next();
  defaultJson(req, res, next);
});

const portalOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:3001';
const port = Number(process.env.PORT ?? 4100);

const isMemoryStorage = process.env.LAB_STORAGE === 'memory';

if (process.env.MULTI_LAB === '1') {
  const secretsRaw = process.env.LAB_SECRETS_JSON;
  if (!secretsRaw) throw new Error('MULTI_LAB=1 requires LAB_SECRETS_JSON');
  const secrets = JSON.parse(secretsRaw) as Record<string, string>;
  const dataRoot = isMemoryStorage ? ':memory:' : (process.env.DATA_ROOT ?? 'data');

  const mounted: {
    id: string;
    title: string;
    brand: string;
    theme: string;
    template: string;
    class: string;
    examOnly: boolean;
  }[] = [];
  for (const id of listLabIds()) {
    const spec = loadLab(id);
    const secret = secrets[id];
    if (!secret) continue;
    const isExamOnly = Boolean(spec.examOnly);
    const mountPath = isExamOnly ? `/stage/${examStageAlias(secret, spec.id)}` : `/lab/${id}`;
    const { router, theme } = await createLabRouter({
      spec,
      secret,
      basePath: mountPath,
      dataDir: dataRoot === ':memory:' ? ':memory:' : join(dataRoot, `lab-${id}`),
      portalOrigin,
      solveReportUrl: solveReportUrl(portalOrigin),
      tenantOptions: dataRoot === ':memory:' ? { memory: true } : undefined,
    });
    app.use(mountPath, router);
    mounted.push({
      id,
      title: spec.title,
      brand: theme.brand,
      theme: spec.theme,
      template: spec.template,
      class: spec.class,
      examOnly: isExamOnly,
    });
  }

  const publicMounted = mounted.filter((m) => !m.examOnly);
  app.get('/healthz', (_req, res) => void res.json({ ok: true, labs: mounted.length }));
  app.get('/', (_req, res) => {
    const items = publicMounted
      .map(
        (m) =>
          `<li><strong>${escHtml(m.brand)}</strong> — <a href="/lab/${escHtml(m.id)}/">${escHtml(m.title)}</a> <code>(${escHtml(m.id)})</code></li>`,
      )
      .join('');
    res
      .type('html')
      .send(
        `<!doctype html><meta charset=utf-8><title>Try2AT Multi-Lab Hub</title><style>body{font-family:system-ui,sans-serif;max-width:780px;margin:2rem auto;padding:0 1.25rem;line-height:1.6}li{margin:.45rem 0}</style><h1>Try2AT Local Multi-Lab Hub</h1><p>${publicMounted.length} public Class A labs mounted. Launch any lab from <a href="${escHtml(portalOrigin)}/labs">Try2AT Academy</a> to receive a signed tenant session.</p><ul>${items}</ul>`,
      );
  });

  app.use(
    (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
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
        '[lab-hub] unhandled error:',
        redactSecrets(err instanceof Error ? err.message : String(err), Object.values(secrets)),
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

  app.listen(port, () => console.log(`lab-hub (${mounted.length} labs) :${port}`));
} else {
  // Single-lab mode (used by cli/harness.ts, npm run verify, and standalone deployment).
  const LAB_ID = process.env.LAB_ID!;
  const SECRET = process.env.LAB_SECRET!;
  if (!LAB_ID || !SECRET) throw new Error('LAB_ID and LAB_SECRET are required');

  const spec = loadLab(LAB_ID);
  const singleDataDir = isMemoryStorage
    ? ':memory:'
    : (process.env.DATA_DIR ?? `data/lab-${LAB_ID}`);
  const { router, theme } = await createLabRouter({
    spec,
    secret: SECRET,
    basePath: '',
    dataDir: singleDataDir,
    portalOrigin,
    tenantOptions: singleDataDir === ':memory:' ? { memory: true } : undefined,
  });
  app.use('/', router);

  app.use(
    (err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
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
        '[lab-shop] unhandled error:',
        redactSecrets(err instanceof Error ? err.message : String(err), [SECRET]),
      );
      if (req.path.startsWith('/api/')) {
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

  app.listen(port, () => console.log(`lab ${LAB_ID} (${theme.brand}) :${port}`));
}
