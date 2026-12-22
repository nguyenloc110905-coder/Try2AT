import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const normalize = (p: string) => {
    const out: string[] = [];
    for (const s of p.split('/')) {
      if (s === '..') out.pop();
      else if (s && s !== '.') out.push(s);
    }
    return '/' + out.join('/');
  };
  k.get('/api/manual', (c) => {
    const files: Record<string, string> = {
      '/srv/docs/setup.txt': 'Plug it in.',
      '/srv/docs/safety.txt': 'Keep dry.',
      '/srv/secrets/licence.key': c.flag,
    };
    // VULN(ch05-path-filter): "../" is removed in one pass, so nested sequences survive.
    const cleaned = str(c.query.file, 200).replace(/\.\.\//g, '');
    if (cleaned.startsWith('/')) return c.res.status(400).send('Absolute paths are not allowed.');
    const path = normalize('/srv/docs/' + cleaned);
    if (!Object.hasOwn(files, path)) return c.res.status(404).send('No document at ' + path);
    c.res.type('text/plain').send(files[path]);
  });
  return k.page({
    title: 'Manual viewer',
    intro: 'GET /api/manual?file=setup.txt',
    topic: 'Path Traversal',
    examples: [{ label: 'Open manual', method: 'GET', path: '/api/manual?file=setup.txt' }],
  });
}
