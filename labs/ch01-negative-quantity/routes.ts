import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

const PRICES: Record<string, number> = { sticker: 3, hoodie: 45, console: 500 };

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.post('/api/quick-order', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const lines: unknown = req.body?.lines;
    if (!Array.isArray(lines) || lines.length === 0 || lines.length > 10)
      return res.status(400).json({ error: 'Provide between 1 and 10 order lines.' });
    let total = 0;
    let buysConsole = false;
    for (const line of lines as { item?: string; quantity?: unknown }[]) {
      const price = Object.hasOwn(PRICES, String(line?.item))
        ? PRICES[String(line.item)]
        : undefined;
      const quantity = line?.quantity;
      // VULN(ch01-negative-quantity): quantities are integers but may be negative.
      if (price === undefined || !Number.isInteger(quantity) || Math.abs(quantity as number) > 1000)
        return res.status(400).json({ error: 'Invalid order line.' });
      total += price * (quantity as number);
      if (line.item === 'console' && (quantity as number) > 0) buysConsole = true;
    }
    if (total < 0) return res.status(400).json({ error: 'Order total cannot be negative.' });
    if (total > 100) return res.status(402).json({ error: 'Store credit is 100.', total });
    res.json({
      accepted: true,
      total,
      ...(buysConsole ? { activationKey: flagFor(ctx.secret, s.tenant) } : {}),
    });
  });

  return registerWorkbench(router, ctx, {
    title: 'Quick order',
    intro: 'You have 100 store credit. Prices: sticker 3, hoodie 45, console 500.',
    topicLabel: 'Business Logic',
    examples: [
      {
        label: 'Order a hoodie',
        method: 'POST',
        path: '/api/quick-order',
        body: '{"lines":[{"item":"hoodie","quantity":1}]}',
      },
    ],
  });
}
