import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ credit: 70, orders: [] as { id: number; items: Set<string> }[] }));
  const list: Record<string, number> = { camera: 60, lens: 40 };
  k.get('/api/account', (c) => {
    const w = state(c);
    c.res.json({
      credit: w.credit,
      orders: w.orders.map((o) => ({ id: o.id, items: [...o.items] })),
    });
  });
  k.post('/api/bundle', (c) => {
    const w = state(c);
    if (w.credit < 70)
      return c.res.status(402).json({ error: 'The bundle costs 70.', credit: w.credit });
    if (w.orders.length >= 50)
      return c.res.status(429).json({ error: 'Too many orders. Reset the lab.' });
    w.credit -= 70;
    const order = { id: w.orders.length + 1, items: new Set(['camera', 'lens']) };
    w.orders.push(order);
    c.res.json({ order: order.id, credit: w.credit });
  });
  k.post('/api/return', (c) => {
    const w = state(c);
    const order = w.orders.find((o) => o.id === Number(c.body.order));
    const item = String(c.body.item);
    if (!order || !order.items.has(item))
      return c.res.status(400).json({ error: 'Nothing to return.' });
    order.items.delete(item);
    // VULN(ch02-bundle-refund): the list price is refunded although a discounted price was paid.
    w.credit += list[item]!;
    c.res.json({ refunded: list[item], credit: w.credit });
  });
  k.post('/api/ticket', (c) => {
    const w = state(c);
    if (w.credit < 150)
      return c.res.status(402).json({ error: 'The ticket costs 150.', credit: w.credit });
    w.credit -= 150;
    c.res.json({ ticket: c.flag });
  });
  return k.page({
    title: 'Buy a bundle, return the parts: how much comes back?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'business-logic',
    examples: [
      { label: 'Account', method: 'GET', path: '/api/account' },
      { label: 'Buy bundle', method: 'POST', path: '/api/bundle', body: '{}' },
      {
        label: 'Return item',
        method: 'POST',
        path: '/api/return',
        body: '{"order":1,"item":"lens"}',
      },
      { label: 'Buy ticket', method: 'POST', path: '/api/ticket', body: '{}' },
    ],
  });
}
