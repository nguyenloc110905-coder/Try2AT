import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';
import { createHash } from 'node:crypto';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const pinOf = (c: Call) => String(parseInt(c.secret('pin', 8), 16) % 10_000).padStart(4, '0');
  const attempts = k.store(() => ({ failed: 0 }));
  k.get('/api/export', (c) =>
    // VULN(ch02-crypto-weak-hash): fast, unsalted hash of a tiny secret space.
    c.res.json({
      algorithm: 'sha256(pin)',
      note: 'Staff passwords are four-digit PINs',
      users: [{ user: 'morgan', hash: createHash('sha256').update(pinOf(c)).digest('hex') }],
    }),
  );
  k.post('/api/login', (c) => {
    const a = attempts(c);
    if (a.failed >= 5)
      return c.res
        .status(429)
        .json({ error: 'Account locked after five wrong PINs. Reset the lab to try again.' });
    if (c.body.user !== 'morgan' || c.body.pin !== pinOf(c)) {
      a.failed++;
      return c.res.status(401).json({ error: 'Wrong PIN.' });
    }
    c.res.json({ vaultWord: c.flag });
  });
  return k.page({
    title: 'Staff portal',
    intro: 'GET /api/export; POST /api/login {user, pin}.',
    topic: 'Cryptography',
    examples: [
      { label: 'Leaked export', method: 'GET', path: '/api/export' },
      {
        label: 'Sign in',
        method: 'POST',
        path: '/api/login',
        body: '{"user":"morgan","pin":"0000"}',
      },
    ],
  });
}
