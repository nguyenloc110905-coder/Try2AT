import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  // A per-learner object stands in for Object.prototype so pollution cannot leave this tenant.
  const realm = k.store(() => ({ base: Object.create(null) as Record<string, unknown> }));
  k.get('/api/report', (c) => {
    const { base } = realm(c);
    const make = () => Object.create(base) as Record<string, unknown>;
    const options = make();
    for (const [key, value] of Object.entries(c.query).slice(0, 10)) {
      const parts = key.split('.').slice(0, 4);
      let node = options;
      for (const part of parts.slice(0, -1)) {
        // VULN(ch04-proto-query-parse): "__proto__" walks to the shared prototype.
        if (part === '__proto__') node = base;
        else {
          if (!Object.hasOwn(node, part) || !isObject(node[part])) node[part] = make();
          node = node[part] as Record<string, unknown>;
        }
      }
      const last = parts.at(-1)!;
      if (last !== '__proto__') node[last] = value;
    }
    const view = make();
    if (view.debug === 'true') return c.res.json({ raw: { rows: 1, connectionSecret: c.flag } });
    c.res.json({
      options: Object.fromEntries(Object.entries(options)),
      rows: 1,
      note: 'raw view needs debug',
    });
  });
  return k.page({
    title: 'Reports',
    intro: 'GET /api/report?filter.team=web',
    topic: 'Prototype Pollution',
    examples: [{ label: 'Report', method: 'GET', path: '/api/report?filter.team=web' }],
  });
}
