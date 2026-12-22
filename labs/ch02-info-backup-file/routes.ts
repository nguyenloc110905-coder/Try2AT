import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/files/:name', (c) => {
    const name = str(c.req.params.name, 80);
    if (name === 'status.json')
      return c.res.json({ status: 'ok', config: 'loaded from config.js' });
    if (name === 'config.js') return c.res.status(403).send('config.js is executed, not served.');
    // VULN(ch02-info-backup-file): backup copies are served as plain text.
    if (name === 'config.js.bak' || name === 'config.js~')
      return c.res
        .type('text/plain')
        .send('module.exports = { maintenanceToken: "' + c.secret('maint', 32) + '" };');
    c.res.status(404).json({ error: 'No file ' + name + ' in /srv/status/public' });
  });
  k.get('/api/maintenance', (c) => {
    if (c.header('x-maintenance-token') !== c.secret('maint', 32))
      return c.res.status(401).json({ error: 'Token required.' });
    c.res.json({ maintenanceSeal: c.flag });
  });
  return k.page({
    title: 'Status site',
    intro:
      'GET /files/status.json. Maintenance: GET /api/maintenance with header X-Maintenance-Token.',
    topic: 'Information Disclosure',
    examples: [
      { label: 'Status', method: 'GET', path: '/files/status.json' },
      {
        label: 'Maintenance',
        method: 'GET',
        path: '/api/maintenance',
        headers: { 'X-Maintenance-Token': 'PASTE' },
      },
    ],
  });
}
