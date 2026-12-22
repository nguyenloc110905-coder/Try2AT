import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64');
  k.post('/api/remember', (c) =>
    c.res.json({ data: encode({ user: 'you', token: c.secret('token-you', 32) }) }),
  );
  k.post('/api/resume', (c) => {
    let value: unknown;
    try {
      value = JSON.parse(Buffer.from(str(c.body.data, 500), 'base64').toString('utf8'));
    } catch {
      return c.res.status(400).json({ error: 'Unreadable data.' });
    }
    if (!isObject(value) || (value.user !== 'you' && value.user !== 'admin'))
      return c.res.status(401).json({ error: 'Unknown user.' });
    const stored = c.secret('token-' + value.user, 32);
    // VULN(ch03-deser-type-juggle): loose equality, so true equals any non-empty string.
    const same =
      typeof value.token === 'boolean' ? value.token === Boolean(stored) : value.token === stored;
    if (!same) return c.res.status(401).json({ error: 'Token mismatch.' });
    c.res.json({
      signedInAs: value.user,
      ...(value.user === 'admin' ? { adminSeal: c.flag } : {}),
    });
  });
  return k.page({
    title: 'Remember me',
    intro: 'POST /api/remember returns your object; POST /api/resume {data} signs you in.',
    topic: 'Insecure Deserialization',
    examples: [
      { label: 'Get mine', method: 'POST', path: '/api/remember', body: '{}' },
      { label: 'Resume', method: 'POST', path: '/api/resume', body: '{"data":"PASTE"}' },
    ],
  });
}
