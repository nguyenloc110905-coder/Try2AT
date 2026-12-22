import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const PRICES: Record<string, number> = { sticker: 5, kit: 300 };
  const state = k.store(() => ({
    cart: [] as string[],
    credit: 20,
    order: null as null | { total: number; settlesAt: number; shipped: string[] | null },
  }));
  // The parcel is packed when the payment settles, whether or not anyone is watching.
  const settle = (st: ReturnType<typeof state>) => {
    // VULN(ch02-race-multi-endpoint): the parcel is packed from the live cart, not the paid snapshot.
    if (st.order && !st.order.shipped && Date.now() >= st.order.settlesAt)
      st.order.shipped = st.cart.splice(0);
  };
  k.post('/api/cart', (c) => {
    const st = state(c);
    settle(st);
    const item = str(c.body.item);
    if (!Object.hasOwn(PRICES, item)) return c.res.status(404).json({ error: 'Unknown item.' });
    if (st.cart.length >= 10) return c.res.status(400).json({ error: 'Cart full.' });
    st.cart.push(item);
    c.res.json({ cart: st.cart });
  });
  k.post('/api/checkout', (c) => {
    const st = state(c);
    settle(st);
    if (st.order && !st.order.shipped)
      return c.res.status(409).json({ error: 'A payment is already processing.' });
    const total = st.cart.reduce((sum, i) => sum + PRICES[i]!, 0);
    if (!total || total > st.credit)
      return c.res.status(402).json({ error: 'Not enough credit for this cart.', total });
    st.credit -= total;
    st.order = { total, settlesAt: Date.now() + 8000, shipped: null };
    c.res.status(202).json({ status: 'processing', total });
  });
  k.get('/api/order', (c) => {
    const st = state(c);
    const order = st.order;
    if (!order) return c.res.status(404).json({ error: 'No order yet.' });
    settle(st);
    if (!order.shipped) return c.res.json({ status: 'processing', total: order.total });
    c.res.json({
      status: 'shipped',
      paid: order.total,
      items: order.shipped,
      ...(order.shipped.includes('kit') ? { kitSerial: c.flag } : {}),
    });
  });
  return k.page({
    title: 'Maker store',
    intro: 'POST /api/cart {item}, POST /api/checkout, then GET /api/order.',
    topic: 'Race Conditions',
    examples: [
      { label: 'Add sticker', method: 'POST', path: '/api/cart', body: '{"item":"sticker"}' },
      { label: 'Add kit', method: 'POST', path: '/api/cart', body: '{"item":"kit"}' },
      { label: 'Check out', method: 'POST', path: '/api/checkout', body: '{}' },
      { label: 'Order status', method: 'GET', path: '/api/order' },
    ],
  });
}
