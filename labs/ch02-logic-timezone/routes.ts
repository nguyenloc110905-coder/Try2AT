import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ points: 0, days: new Set<string>() }));
  k.post('/api/claim', (c) => {
    const w = state(c);
    const raw = c.header('x-timezone-offset') || '7';
    const hours = Number(raw);
    if (!/^-?\d{1,2}$/.test(raw) || hours < -12 || hours > 14)
      return c.res
        .status(400)
        .json({ error: 'Offset must be a whole number of hours from -12 to 14.' });
    // VULN(ch02-logic-timezone): the calendar day is computed from a caller supplied offset.
    const day = new Date(Date.now() + hours * 3_600_000).toISOString().slice(0, 10);
    if (w.days.has(day))
      return c.res.status(409).json({ error: 'Already claimed for ' + day + '.' });
    w.days.add(day);
    w.points += 50;
    c.res.json({ day, points: w.points });
  });
  k.post('/api/redeem', (c) => {
    const w = state(c);
    if (w.points < 100)
      return c.res.status(402).json({ error: 'The voucher costs 100 points.', points: w.points });
    w.points -= 100;
    c.res.json({ voucher: c.flag });
  });
  return k.page({
    title: 'What day is it, and who says so?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'business-logic',
    examples: [
      {
        label: 'Claim',
        method: 'POST',
        path: '/api/claim',
        headers: { 'X-Timezone-Offset': '7' },
        body: '{}',
      },
      { label: 'Redeem', method: 'POST', path: '/api/redeem', body: '{}' },
    ],
  });
}
