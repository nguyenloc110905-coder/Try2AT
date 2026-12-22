import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ displayName: 'Alex', limits: { exportRows: 10 } }));
  k.get('/api/me', (c) => c.res.json(state(c)));
  k.patch('/api/me', (c) => {
    const me = state(c);
    if (typeof c.body.displayName === 'string') me.displayName = c.body.displayName.slice(0, 40);
    // VULN(ch05-api-mass-assign): server-managed limits are writable by the client.
    if (isObject(c.body.limits) && typeof c.body.limits.exportRows === 'number')
      me.limits.exportRows = c.body.limits.exportRows;
    c.res.json(me);
  });
  k.get('/api/export', (c) => {
    if (state(c).limits.exportRows < 10000)
      return c.res
        .status(403)
        .json({ error: 'The audit export needs limits.exportRows of 10000.' });
    c.res.json({ exportSeal: c.flag });
  });
  return k.page({
    title: 'Account API',
    intro: 'GET and PATCH /api/me; GET /api/export.',
    topic: 'API Testing',
    examples: [
      { label: 'My profile', method: 'GET', path: '/api/me' },
      { label: 'Rename', method: 'PATCH', path: '/api/me', body: '{"displayName":"Sam"}' },
      { label: 'Export', method: 'GET', path: '/api/export' },
    ],
  });
}
