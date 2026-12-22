import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const purged = new WeakSet<Db>();

  router.all('/api/audit-log', ctx.needTenant, (req, res) => {
    const { s, db } = req as LabReq;
    const override = String(req.headers['x-http-method-override'] ?? '').toUpperCase();
    const effective = req.method === 'POST' && override ? override : req.method;
    // VULN(ch01-method-override-authz): the role check looks at req.method, the handler at the override.
    if (req.method === 'DELETE')
      return res.status(403).json({ error: 'Only administrators may delete.' });
    if (effective === 'GET')
      return res.json({ entries: purged.has(db) ? [] : ['login alice', 'export stock'] });
    if (effective === 'POST') return res.status(201).json({ noted: true });
    if (effective === 'DELETE') {
      purged.add(db);
      return res.json({ purged: 2, receipt: flagFor(ctx.secret, s.tenant) });
    }
    res.status(405).json({ error: 'Method not allowed.' });
  });

  return registerWorkbench(router, ctx, {
    title: 'Audit log API',
    intro: 'As a member you may read and append. Only administrators may delete the log.',
    topicLabel: 'Access Control',
    examples: [
      { label: 'Read log', method: 'GET', path: '/api/audit-log' },
      { label: 'Add note', method: 'POST', path: '/api/audit-log', body: '{"note":"checked"}' },
      { label: 'Delete log', method: 'DELETE', path: '/api/audit-log' },
    ],
  });
}
