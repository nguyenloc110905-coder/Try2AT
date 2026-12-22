import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ user: { plan: 'free', prefs: {} as Record<string, unknown> } }));
  k.patch('/api/prefs', (c) => {
    const { user } = state(c);
    const root = user as unknown as Record<string, unknown>;
    const locate = (path: string) => {
      const parts = path.split('.').slice(0, 3);
      if (
        parts.some((p) => !/^[A-Za-z]\w{0,20}$/.test(p) || p === 'constructor' || p === 'prototype')
      )
        return null;
      let node = root;
      for (const part of parts.slice(0, -1)) {
        if (!Object.hasOwn(node, part) || !isObject(node[part])) return null;
        node = node[part] as Record<string, unknown>;
      }
      return { node, key: parts.at(-1)! };
    };
    for (const [key, value] of Object.entries(c.body).slice(0, 10)) {
      if (!key.startsWith('$')) {
        if (/^\w{1,20}$/.test(key) && typeof value === 'string')
          user.prefs[key] = value.slice(0, 40);
        continue;
      }
      if (key === '$set') return c.res.status(400).json({ error: '$set is blocked.' });
      // VULN(ch03-nosql-update-op): other update operators reach the whole document.
      if (key === '$rename' && isObject(value))
        for (const [from, to] of Object.entries(value)) {
          const a = locate(from);
          const b = locate(String(to));
          if (a && b && Object.hasOwn(a.node, a.key)) {
            b.node[b.key] = a.node[a.key];
            delete a.node[a.key];
          }
        }
    }
    c.res.json(user);
  });
  k.get('/api/export', (c) => {
    if (state(c).user.plan !== 'enterprise')
      return c.res
        .status(402)
        .json({ error: 'Enterprise plan required.', plan: state(c).user.plan });
    c.res.json({ exportSeal: c.flag });
  });
  return k.page({
    title: 'Preferences',
    intro: 'PATCH /api/prefs {"theme":"dark"}; GET /api/export.',
    topic: 'NoSQL Injection',
    examples: [
      { label: 'Save preference', method: 'PATCH', path: '/api/prefs', body: '{"theme":"dark"}' },
      { label: 'Export', method: 'GET', path: '/api/export' },
    ],
  });
}
