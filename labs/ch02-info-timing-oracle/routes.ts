import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ used: 0, round: 0 }));
  const codeFor = (c: Call) =>
    String(parseInt(c.secret('door-' + state(c).round, 12), 16) % 1_000_000).padStart(6, '0');
  k.post('/api/door', (c) => {
    const st = state(c);
    if (++st.used > 120) {
      st.used = 1;
      st.round++;
    }
    const code = codeFor(c);
    const guess = str(c.body.code, 12);
    let matched = 0;
    while (matched < 6 && guess[matched] === code[matched]) matched++;
    if (matched === 6 && guess.length === 6) return c.res.json({ open: true, roomCode: c.flag });
    // VULN(ch02-info-timing-oracle): the check stops at the first wrong digit and reports its cost.
    c.res.status(401).json({ ms: 3 + matched * 40, open: false, attemptsLeft: 120 - st.used });
  });
  return k.page({
    title: 'Keypad API',
    intro: 'POST /api/door {code}. Use "Repeat with {{n}}" to vary one digit.',
    topic: 'Information Disclosure',
    examples: [
      { label: 'Try a code', method: 'POST', path: '/api/door', body: '{"code":"000000"}' },
    ],
  });
}
