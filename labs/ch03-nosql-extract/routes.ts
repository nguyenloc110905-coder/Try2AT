import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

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
  const serialOf = (c: Call) =>
    String(parseInt(c.secret('serial', 12), 16) % 100_000_000).padStart(8, '0');
  k.post('/api/licences/check', (c) => {
    const records = [{ owner: 'master', serial: serialOf(c) }];
    // VULN(ch03-nosql-extract): the serial filter accepts operator objects.
    const query = { owner: str(c.body.owner), serial: c.body.serial };
    const exists = records.some((r) => matches(r, query));
    c.res.status(exists ? 200 : 404).json({ exists });
  });
  k.post('/api/licences/redeem', (c) => {
    if (c.body.serial !== serialOf(c)) return c.res.status(403).json({ error: 'Unknown serial.' });
    c.res.json({ activation: c.flag });
  });
  return k.page({
    title: 'Licence check',
    intro:
      'POST /api/licences/check {"owner":"master","serial":"…"}; POST /api/licences/redeem {"serial":"…"}. Serials use digits 0-9.',
    topic: 'NoSQL Injection',
    examples: [
      {
        label: 'Check',
        method: 'POST',
        path: '/api/licences/check',
        body: '{"owner":"master","serial":"000000"}',
      },
      {
        label: 'Redeem',
        method: 'POST',
        path: '/api/licences/redeem',
        body: '{"serial":"000000"}',
      },
    ],
  });
}
