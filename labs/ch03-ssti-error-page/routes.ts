import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { render } from '../../apps/lab-shop/kit/expr.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ template: 'Page not found.' }));
  k.put('/api/error-page', (c) => {
    const template = str(c.body.template, 400);
    if (/secrets/i.test(template))
      return c.res.status(400).json({ error: 'The word "secrets" is not allowed.' });
    state(c).template = template;
    c.res.json({ saved: true });
  });
  k.get('/missing', (c) => {
    try {
      // VULN(ch03-ssti-error-page): a word filter guards a scope that still contains the secrets.
      const page = render(state(c).template, {
        request: { path: '/missing' },
        shop: { name: 'Fern', secrets: { payment: c.flag } },
      });
      c.res.status(404).type('text/plain').send(page);
    } catch (err) {
      c.res.status(400).send((err as Error).message);
    }
  });
  return k.page({
    title: 'Error page designer',
    intro: 'PUT /api/error-page {template}; GET /missing renders it.',
    topic: 'Template Injection',
    examples: [
      {
        label: 'Save template',
        method: 'PUT',
        path: '/api/error-page',
        body: '{"template":"No {{ request.path }} here"}',
      },
      { label: 'Show 404', method: 'GET', path: '/missing' },
    ],
  });
}
