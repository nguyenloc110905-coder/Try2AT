import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/login', (c) =>
    c.res.json({
      session: Buffer.from(
        JSON.stringify({ __class: 'Session', user: 'you', role: 'clerk' }),
      ).toString('base64'),
    }),
  );
  k.get('/api/ledger', (c) => {
    let session: unknown;
    try {
      // VULN(ch03-deser-cookie): the client's object is deserialised and believed.
      session = JSON.parse(Buffer.from(c.header('x-session'), 'base64').toString('utf8'));
    } catch {
      return c.res.status(400).json({ error: 'Unreadable session.' });
    }
    if (!isObject(session) || session.__class !== 'Session')
      return c.res.status(401).json({ error: 'Not a session.' });
    if (session.role !== 'auditor') return c.res.status(403).json({ error: 'Auditors only.' });
    c.res.json({ ledgerSeal: c.flag });
  });
  return k.page({
    title: 'Ledger',
    intro: 'POST /api/login, then GET /api/ledger with header X-Session.',
    topic: 'Insecure Deserialization',
    examples: [
      { label: 'Sign in', method: 'POST', path: '/api/login', body: '{}' },
      { label: 'Ledger', method: 'GET', path: '/api/ledger', headers: { 'X-Session': 'PASTE' } },
    ],
  });
}
