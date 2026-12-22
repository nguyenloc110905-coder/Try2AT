import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    log: ['09:00 REFUND_REQUEST id=900 reason=damaged box', '09:05 APPROVED id=900 by=manager'],
    next: 0,
  }));
  k.get('/api/log', (c) =>
    c.res.json({
      lines: state(c)
        .log.join('\n')
        .split(/\r\n|\r|\n/),
    }),
  );
  k.post('/api/refunds', (c) => {
    const s = state(c);
    if (s.next >= 20) return c.res.status(429).json({ error: 'Too many requests. Reset the lab.' });
    const id = ++s.next;
    // VULN(ch03-log-forging): only "\n" is removed; the reader also splits on "\r".
    s.log.push(
      '10:00 REFUND_REQUEST id=' +
        id +
        ' reason=' +
        String(c.body.reason ?? '')
          .slice(0, 200)
          .replace(/\n/g, ' '),
    );
    c.res.status(201).json({ id, status: 'pending' });
  });
  k.post('/api/run-payments', (c) => {
    const s = state(c);
    const lines = s.log.join('\n').split(/\r\n|\r|\n/);
    const paid = lines
      .map((l) => /^\d\d:\d\d APPROVED id=(\d+) by=manager$/.exec(l)?.[1])
      .filter(Boolean)
      .map(Number);
    const mine = paid.some((id) => id >= 1 && id <= s.next);
    c.res.json({ paid, ...(mine ? { receipt: c.flag } : {}) });
  });
  return k.page({
    title: 'Should software believe its own logs?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'insecure-deserialization',
    examples: [
      {
        label: 'File refund',
        method: 'POST',
        path: '/api/refunds',
        body: '{"reason":"broken cup"}',
      },
      { label: 'Read log', method: 'GET', path: '/api/log' },
      { label: 'Run payments', method: 'POST', path: '/api/run-payments', body: '{}' },
    ],
  });
}
