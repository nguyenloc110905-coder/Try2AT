import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { createHmac } from 'node:crypto';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const sign = (c: Call, text: string) =>
    createHmac('sha256', c.secret('webhook', 64)).update(text).digest('hex');
  k.post('/api/sandbox/sign', (c) => {
    const payload = str(c.body.payload, 500);
    try {
      JSON.parse(payload);
    } catch {
      return c.res.status(400).json({ error: 'payload must be JSON text.' });
    }
    // The signer's streaming reader takes the first "amount" it meets.
    const first = /"amount"\s*:\s*(-?\d+)\s*[,}]/.exec(payload);
    if (!first || Number(first[1]) < 1 || Number(first[1]) > 5)
      return c.res.status(400).json({ error: 'Sandbox amounts are 1 to 5.' });
    c.res.json({ payload, signature: sign(c, payload) });
  });
  k.post('/api/webhooks/paid', (c) => {
    const payload = str(c.body.payload, 500);
    if (str(c.body.signature) !== sign(c, payload))
      return c.res.status(401).json({ error: 'Bad signature.' });
    // VULN(ch05-api-webhook-replay): the consumer keeps the last duplicate key.
    const event = JSON.parse(payload) as { amount?: unknown };
    const amount = Number(event.amount);
    c.res.json({ received: amount, ...(amount >= 500 ? { licence: c.flag } : {}) });
  });
  return k.page({
    title: 'Payments sandbox',
    intro:
      'POST /api/sandbox/sign {payload: "<json text>"}; POST /api/webhooks/paid {payload, signature}.',
    topic: 'API Testing',
    examples: [
      {
        label: 'Sign test event',
        method: 'POST',
        path: '/api/sandbox/sign',
        body: '{"payload":"{\\"event\\":\\"paid\\",\\"amount\\":1}"}',
      },
      {
        label: 'Deliver',
        method: 'POST',
        path: '/api/webhooks/paid',
        body: '{"payload":"PASTE","signature":"PASTE"}',
      },
    ],
  });
}
