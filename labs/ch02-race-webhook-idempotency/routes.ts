import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const PRICES: Record<string, number> = { sticker: 5, workstation: 900 };
  type Order = { item: string; key: string | null; fulfilled: boolean };
  const state = k.store(() => ({
    credit: 5,
    orders: [] as Order[],
    keys: new Map<string, { body: string; receipt: string }>(),
  }));
  const order = (c: Call) => state(c).orders[Number(c.req.params.id) - 1];
  k.post('/api/orders', (c) => {
    const st = state(c);
    const item = str(c.body.item);
    if (!Object.hasOwn(PRICES, item) || st.orders.length >= 20)
      return c.res.status(400).json({ error: 'Cannot create order.' });
    st.orders.push({ item, key: null, fulfilled: false });
    c.res.status(201).json({ orderId: st.orders.length, price: PRICES[item] });
  });
  k.post('/api/orders/:id/pay', (c) => {
    const st = state(c);
    const o = order(c);
    const key = c.header('idempotency-key').slice(0, 60);
    if (!o || !key) return c.res.status(400).json({ error: 'Order and Idempotency-Key required.' });
    const body = JSON.stringify(c.body);
    const seen = st.keys.get(key);
    if (seen) {
      if (seen.body !== body)
        return c.res.status(422).json({ error: 'Key reused with a different body.' });
      // VULN(ch02-race-webhook-idempotency): the stored record ignores which order the key paid for.
      o.key = key;
      return c.res.json({ status: 'paid', receipt: seen.receipt, replayed: true });
    }
    if (st.credit < PRICES[o.item]!)
      return c.res.status(402).json({ error: 'Insufficient credit.' });
    st.credit -= PRICES[o.item]!;
    o.key = key;
    const receipt = c.secret('receipt-' + key, 32);
    st.keys.set(key, { body, receipt });
    c.res.json({ status: 'paid', receipt, replayed: false });
  });
  k.post('/api/orders/:id/fulfil', (c) => {
    const o = order(c);
    const record = o?.key ? state(c).keys.get(o.key) : undefined;
    if (!o || !record || record.receipt !== c.body.receipt || o.fulfilled)
      return c.res.status(402).json({ error: 'Payment not found for this order.' });
    o.fulfilled = true;
    c.res.json({ item: o.item, ...(o.item === 'workstation' ? { licence: c.flag } : {}) });
  });
  return k.page({
    title: 'Licence shop',
    intro:
      'POST /api/orders {item}; POST /api/orders/{id}/pay with Idempotency-Key; POST /api/orders/{id}/fulfil {receipt}.',
    topic: 'Race Conditions',
    examples: [
      { label: 'Order sticker', method: 'POST', path: '/api/orders', body: '{"item":"sticker"}' },
      {
        label: 'Order workstation',
        method: 'POST',
        path: '/api/orders',
        body: '{"item":"workstation"}',
      },
      {
        label: 'Pay',
        method: 'POST',
        path: '/api/orders/1/pay',
        headers: { 'Idempotency-Key': 'key-1' },
        body: '{"method":"credit"}',
      },
      {
        label: 'Fulfil',
        method: 'POST',
        path: '/api/orders/1/fulfil',
        body: '{"receipt":"PASTE"}',
      },
    ],
  });
}
