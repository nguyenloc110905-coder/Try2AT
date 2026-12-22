import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  // Pollution is simulated on a per-tenant prototype object; Object.prototype is never touched.
  const protos = new WeakMap<Db, Record<string, unknown>>();
  const protoFor = (t: Db) => {
    let p = protos.get(t);
    if (!p) protos.set(t, (p = Object.create(null) as Record<string, unknown>));
    return p;
  };
  const merge = (
    target: Record<string, unknown>,
    source: Record<string, unknown>,
    proto: Record<string, unknown>,
    depth = 0,
  ) => {
    if (depth > 4) return;
    for (const [key, value] of Object.entries(source).slice(0, 30)) {
      const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
      // VULN(ch04-proto-merge-basic): "__proto__" is merged like any other key.
      if (key === '__proto__') {
        if (isObject) merge(proto, value as Record<string, unknown>, proto, depth + 1);
      } else if (isObject) {
        const child = Object.hasOwn(target, key) ? (target[key] as Record<string, unknown>) : {};
        target[key] = child;
        merge(child, value as Record<string, unknown>, proto, depth + 1);
      } else if (key !== 'constructor' && key !== 'prototype') target[key] = value;
    }
  };

  router.patch('/api/preferences', ctx.needTenant, (req, res) => {
    const proto = protoFor((req as LabReq).db);
    const prefs: Record<string, unknown> = { theme: 'light' };
    if (req.body && typeof req.body === 'object') merge(prefs, req.body, proto);
    res.json({ preferences: prefs });
  });
  router.get('/api/backoffice', ctx.needTenant, (req, res) => {
    const { s, db } = req as LabReq;
    const session = Object.create(protoFor(db)) as { user?: string; isAdmin?: unknown };
    session.user = 'alice';
    if (session.isAdmin !== true)
      return res
        .status(403)
        .json({ error: 'Administrators only.', check: 'session.isAdmin === true' });
    res.json({ backofficeKey: flagFor(ctx.secret, s.tenant) });
  });

  return registerWorkbench(router, ctx, {
    title: 'Preference service',
    intro: 'Save display preferences. The back office is reserved for administrators.',
    topicLabel: 'Prototype Pollution',
    examples: [
      {
        label: 'Save preferences',
        method: 'PATCH',
        path: '/api/preferences',
        body: '{"theme":"dark"}',
      },
      { label: 'Open back office', method: 'GET', path: '/api/backoffice' },
    ],
  });
}
