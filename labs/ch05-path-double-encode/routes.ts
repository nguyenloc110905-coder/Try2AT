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
  k.get('/api/invoice', (c) => {
    const files: Record<string, string> = {
      '/srv/invoices/2026-01.txt': 'Total 120',
      '/srv/private/bank.txt': c.flag,
    };
    const name = str(c.query.name, 300);
    if (name.includes('..') || name.includes('/') || name.includes('\\'))
      return c.res.status(400).send('Invalid name.');
    let decoded = name;
    try {
      // VULN(ch05-path-double-encode): the storage layer decodes again after validation.
      decoded = decodeURIComponent(name);
    } catch {
      return c.res.status(400).send('Bad encoding.');
    }
    const path = normalize('/srv/invoices/' + decoded);
    if (!Object.hasOwn(files, path)) return c.res.status(404).send('No invoice at ' + path);
    c.res.type('text/plain').send(files[path]);
  });
  return k.page({
    title: 'Invoice storage',
    intro: 'GET /api/invoice?name=2026-01.txt. Invoices live in /srv/invoices.',
    topic: 'Path Traversal',
    examples: [{ label: 'Open invoice', method: 'GET', path: '/api/invoice?name=2026-01.txt' }],
  });
}
