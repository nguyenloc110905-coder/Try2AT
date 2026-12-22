import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ vnd: 240, cents: 0 }));
  const view = (w: { vnd: number; cents: number }) => ({
    vnd: w.vnd,
    usd: (w.cents / 100).toFixed(2),
  });
  k.get('/api/wallet', (c) => c.res.json(view(state(c))));
  k.post('/api/exchange', (c) => {
    const w = state(c);
    const amount = Number(c.body.amount);
    if (c.body.from === 'VND') {
      if (!Number.isInteger(amount) || amount <= 0 || amount > w.vnd)
        return c.res.status(400).json({ error: 'Invalid amount.' });
      // VULN(ch02-currency-rounding): half-up rounding with no minimum creates money.
      const cents = Math.round(amount / 240);
      if (cents < 1) return c.res.status(400).json({ error: 'Too small to convert.' });
      w.vnd -= amount;
      w.cents += cents;
    } else if (c.body.from === 'USD') {
      const cents = Math.round(amount * 100);
      if (!(cents > 0) || Math.abs(cents - amount * 100) > 1e-9 || cents > w.cents)
        return c.res.status(400).json({ error: 'Invalid amount.' });
      w.cents -= cents;
      w.vnd += cents * 240;
    } else return c.res.status(400).json({ error: 'from must be VND or USD.' });
    c.res.json(view(w));
  });
  k.post('/api/pass', (c) => {
    const w = state(c);
    if (w.vnd < 960)
      return c.res.status(402).json({ error: 'The pass costs 960 VND.', ...view(w) });
    w.vnd -= 960;
    c.res.json({ passCode: c.flag });
  });
  return k.page({
    title: 'Travel wallet',
    intro: 'POST /api/exchange {from, amount}. POST /api/pass to buy the lounge pass.',
    topic: 'Business Logic',
    examples: [
      { label: 'Wallet', method: 'GET', path: '/api/wallet' },
      {
        label: 'VND to USD',
        method: 'POST',
        path: '/api/exchange',
        body: '{"from":"VND","amount":240}',
      },
      {
        label: 'USD to VND',
        method: 'POST',
        path: '/api/exchange',
        body: '{"from":"USD","amount":0.01}',
      },
      { label: 'Buy pass', method: 'POST', path: '/api/pass', body: '{}' },
    ],
  });
}
