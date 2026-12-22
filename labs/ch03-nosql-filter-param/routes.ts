import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const matches = (doc: Record<string, unknown>, query: Record<string, unknown>): boolean =>
    Object.entries(query).every(([field, expected]) => {
      const actual = doc[field];
      if (!isObject(expected)) return actual === expected;
      return Object.entries(expected).every(([op, value]) => {
        if (op === '$ne') return actual !== value;
        if (op === '$gt') return String(actual) > String(value);
        if (op === '$in') return Array.isArray(value) && value.includes(actual);
        if (op === '$regex') {
          const pattern = String(value);
          // Only simple patterns, so a hostile expression cannot stall the server.
          if (pattern.length > 40 || /[(|{]|[*+?].*[*+?]/.test(pattern)) return false;
          try {
            return new RegExp(pattern).test(String(actual));
          } catch {
            return false;
          }
        }
        return false;
      });
    });
  k.get('/api/products', (c) => {
    const products = [
      { name: 'Lamp', status: 'public' },
      { name: 'Chair', status: 'public' },
      { name: 'Prototype ' + c.flag, status: 'unreleased' },
    ];
    // VULN(ch03-nosql-filter-param): bracket syntax becomes query operators.
    const raw = c.req.url.split('?')[1] ?? '';
    const filter: Record<string, unknown> = {};
    for (const [key, value] of new URLSearchParams(raw)) {
      const m = /^status(?:\[(\$\w+)\])?$/.exec(key);
      if (!m) continue;
      filter.status = m[1]
        ? { ...(isObject(filter.status) ? filter.status : {}), [m[1]]: value }
        : value;
    }
    if (filter.status === undefined) filter.status = 'public';
    if (filter.status === 'unreleased')
      return c.res.status(403).json({ error: 'That status is staff only.' });
    c.res.json({ products: products.filter((p) => matches(p, filter)).map((p) => p.name) });
  });
  return k.page({
    title: 'Catalogue',
    intro: 'GET /api/products?status=public',
    topic: 'NoSQL Injection',
    examples: [{ label: 'Public products', method: 'GET', path: '/api/products?status=public' }],
  });
}
