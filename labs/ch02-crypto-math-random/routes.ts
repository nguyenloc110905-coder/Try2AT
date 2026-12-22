import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const M = 1_000_003;
  const A = 4_721;
  const state = k.store((c) => ({
    x: parseInt(c.secret('seed', 8), 16) % M,
    increment: 1 + (parseInt(c.secret('inc', 8), 16) % (M - 1)),
    mail: [] as string[],
    codes: new Map<string, string>(),
  }));
  k.get('/api/docs', (c) =>
    c.res.json({
      codes: 'x_next = (' + A + ' * x + c) mod ' + M + ', shown as 7 digits',
      c: 'kept secret',
    }),
  );
  k.post('/api/reset/request', (c) => {
    const st = state(c);
    const user = c.body.user === 'director' ? 'director' : 'you';
    // VULN(ch02-crypto-math-random): a linear generator shared across accounts.
    st.x = (A * st.x + st.increment) % M;
    const code = String(st.x).padStart(7, '0');
    st.codes.set(user, code);
    if (user === 'you') st.mail = [...st.mail, code].slice(-5);
    c.res.json({ sent: true });
  });
  k.get('/api/mailbox', (c) => c.res.json({ codes: state(c).mail }));
  k.post('/api/reset/confirm', (c) => {
    const st = state(c);
    const user = str(c.body.user);
    if (!st.codes.has(user) || st.codes.get(user) !== c.body.code) {
      st.codes.delete(user);
      return c.res.status(403).json({ error: 'Wrong code. It is now void.' });
    }
    st.codes.delete(user);
    c.res.json({ reset: user, ...(user === 'director' ? { directorSeal: c.flag } : {}) });
  });
  return k.page({
    title: 'Account recovery',
    intro:
      'POST /api/reset/request {user}; your codes appear in GET /api/mailbox; POST /api/reset/confirm {user, code}. GET /api/docs.',
    topic: 'Cryptography',
    examples: [
      { label: 'Docs', method: 'GET', path: '/api/docs' },
      { label: 'Request code', method: 'POST', path: '/api/reset/request', body: '{"user":"you"}' },
      { label: 'Mailbox', method: 'GET', path: '/api/mailbox' },
      {
        label: 'Confirm',
        method: 'POST',
        path: '/api/reset/confirm',
        body: '{"user":"director","code":"000000"}',
      },
    ],
  });
}
