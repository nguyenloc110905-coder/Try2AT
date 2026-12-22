import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ name: 'New member', hits: [] as string[] }));
  k.post('/api/profile', (c) => {
    // VULN(ch03-csv-formula): only a leading "=" is neutralised.
    state(c).name = String(c.body.displayName ?? '')
      .slice(0, 120)
      .replace(/^=+/, '');
    c.res.json({ displayName: state(c).name });
  });
  k.post('/api/export', (c) => {
    const s = state(c);
    const formula =
      /^\s*[=+\-@]\s*(?:WEBSERVICE|HYPERLINK)\(\s*"(http:\/\/collector\.lab\/[^"]*)"\s*&\s*B2\s*\)\s*$/i.exec(
        s.name,
      );
    if (formula && s.hits.length < 20) s.hits.push(formula[1] + c.flag);
    const cell = /^\s*[=+\-@]/.test(s.name) ? '(formula result)' : s.name;
    c.res.json({
      opened: true,
      preview: [
        ['member', 'ledger key'],
        ['staff', '********'],
        [cell, ''],
      ],
    });
  });
  k.get('/api/collector', (c) => c.res.json({ requests: state(c).hits }));
  return k.page({
    title: 'What can one spreadsheet cell do on its own?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'file-upload',
    examples: [
      { label: 'Set name', method: 'POST', path: '/api/profile', body: '{"displayName":"Minh"}' },
      { label: 'Clerk exports', method: 'POST', path: '/api/export', body: '{}' },
      { label: 'Collector', method: 'GET', path: '/api/collector' },
    ],
  });
}
