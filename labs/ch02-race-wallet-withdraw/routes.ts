import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ balance: 100, paid: 0, locks: new Set<string>() }));
  k.post('/api/withdraw', async (c) => {
    const w = state(c);
    const amount = Number(c.body.amount);
    const device = c.header('x-device-id').slice(0, 40);
    if (!device) return c.res.status(400).json({ error: 'X-Device-Id header required.' });
    if (!Number.isInteger(amount) || amount <= 0)
      return c.res.status(400).json({ error: 'Invalid amount.' });
    // VULN(ch02-race-wallet-withdraw): the lock is per device while the balance is per account.
    if (w.locks.has(device))
      return c.res.status(409).json({ error: 'A withdrawal from this device is in progress.' });
    w.locks.add(device);
    const available = w.balance;
    await new Promise((r) => setTimeout(r, 200));
    w.locks.delete(device);
    if (amount > available)
      return c.res.status(402).json({ error: 'Insufficient balance.', balance: w.balance });
    w.balance -= amount;
    w.paid += amount;
    c.res.json({ paidOut: amount, totalPaidOut: w.paid, balance: w.balance });
  });
  k.post('/api/voucher', (c) => {
    const w = state(c);
    if (w.paid < 200)
      return c.res
        .status(402)
        .json({ error: 'Total paid out must reach 200.', totalPaidOut: w.paid });
    c.res.json({ voucher: c.flag });
  });
  k.post('/api/reset', (c) => {
    Object.assign(state(c), { balance: 100, paid: 0 });
    c.res.json({ ok: true });
  });
  return k.page({
    title: 'Cash-out',
    intro:
      'POST /api/withdraw {amount} with header X-Device-Id. POST /api/voucher when done. Reset with POST /api/reset.',
    topic: 'Race Conditions',
    examples: [
      {
        label: 'Withdraw',
        method: 'POST',
        path: '/api/withdraw',
        headers: { 'X-Device-Id': 'phone' },
        body: '{"amount":100}',
      },
      { label: 'Voucher', method: 'POST', path: '/api/voucher', body: '{}' },
      { label: 'Reset', method: 'POST', path: '/api/reset', body: '{}' },
    ],
  });
}
