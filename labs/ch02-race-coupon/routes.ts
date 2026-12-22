import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const wallets = new WeakMap<Db, { credit: number; used: boolean }>();
  const wallet = (t: Db) => {
    let w = wallets.get(t);
    if (!w) wallets.set(t, (w = { credit: 0, used: false }));
    return w;
  };
  const view = (w: { credit: number; used: boolean }) => ({ credit: w.credit, couponUsed: w.used });

  router.get('/api/wallet', ctx.needTenant, (req, res) => {
    res.json(view(wallet((req as LabReq).db)));
  });
  router.post('/api/wallet/reset', ctx.needTenant, (req, res) => {
    wallets.delete((req as LabReq).db);
    res.json({ ok: true });
  });
  router.post('/api/coupon/redeem', ctx.needTenant, async (req, res) => {
    const w = wallet((req as LabReq).db);
    if (req.body?.code !== 'WELCOME10') return res.status(404).json({ error: 'Unknown coupon.' });
    // VULN(ch02-race-coupon): check and update are separated by asynchronous work.
    if (w.used) return res.status(409).json({ error: 'Coupon already redeemed.' });
    await new Promise((r) => setTimeout(r, 150));
    w.used = true;
    w.credit += 10;
    res.json(view(w));
  });
  router.post('/api/gift-card/buy', ctx.needTenant, (req, res) => {
    const { s, db } = req as LabReq;
    const w = wallet(db);
    if (w.credit < 30) return res.status(402).json({ error: 'A gift card costs 30 credit.' });
    w.credit -= 30;
    res.json({ giftCardCode: flagFor(ctx.secret, s.tenant) });
  });

  return registerWorkbench(router, ctx, {
    title: 'Loyalty wallet',
    intro: 'WELCOME10 adds 10 credit once. A gift card costs 30. Reset the wallet to retry.',
    topicLabel: 'Race Conditions',
    examples: [
      {
        label: 'Redeem coupon',
        method: 'POST',
        path: '/api/coupon/redeem',
        body: '{"code":"WELCOME10"}',
      },
      { label: 'Check wallet', method: 'GET', path: '/api/wallet' },
      { label: 'Buy gift card', method: 'POST', path: '/api/gift-card/buy', body: '{}' },
      { label: 'Reset wallet', method: 'POST', path: '/api/wallet/reset', body: '{}' },
    ],
  });
}
