import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/static/app.min.js', (c) =>
    c.res
      .type('application/javascript')
      .send(
        '!function(){fetch("api/metrics").then(r=>r.json())}();\n//# sourceMappingURL=app.min.js.map',
      ),
  );
  // VULN(ch02-info-sourcemaps): the map with original sources and comments is public.
  k.get('/static/app.min.js.map', (c) =>
    c.res.json({
      version: 3,
      sources: ['src/dashboard.ts', 'src/internal.ts'],
      sourcesContent: [
        'export const load = () => fetch("api/metrics");',
        '// Support only. Call GET /api/internal/cache-dump with header X-Ops-Key: ' +
          c.secret('ops', 24) +
          '\nexport const DUMP = "api/internal/cache-dump";',
      ],
    }),
  );
  k.get('/api/metrics', (c) => c.res.json({ uptime: 99.9 }));
  k.get('/api/internal/cache-dump', (c) => {
    if (c.header('x-ops-key') !== c.secret('ops', 24))
      return c.res.status(404).json({ error: 'Not found.' });
    c.res.json({ entries: [{ key: 'deploy-seal', value: c.flag }] });
  });
  return k.page({
    title: 'Ops dashboard',
    intro: 'The bundle is at GET /static/app.min.js.',
    topic: 'Information Disclosure',
    examples: [
      { label: 'Bundle', method: 'GET', path: '/static/app.min.js' },
      { label: 'Metrics', method: 'GET', path: '/api/metrics' },
    ],
  });
}
