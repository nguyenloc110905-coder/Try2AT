import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import { render } from '../../apps/lab-shop/kit/expr.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.post('/api/newsletter/preview', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const greeting = String(req.body?.greeting ?? '').slice(0, 300);
    const scope: Record<string, unknown> = {
      customer: { name: 'Alice' },
      shop: { name: 'Paper & Pine' },
      settings: { smtpHost: 'mail.internal', signingKey: flagFor(ctx.secret, s.tenant) },
    };
    // VULN(ch03-ssti-basic): learner text becomes template source with the full settings in scope.
    const source = greeting + '\n\nThanks for shopping with {{ shop.name }}.';
    try {
      res.json({ preview: render(source, scope) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  return registerWorkbench(router, ctx, {
    title: 'Newsletter preview',
    intro: 'Personalise the greeting. Placeholders such as {{ customer.name }} are supported.',
    topicLabel: 'Template Injection',
    examples: [
      {
        label: 'Preview',
        method: 'POST',
        path: '/api/newsletter/preview',
        body: '{"greeting":"Hello {{ customer.name }}!"}',
      },
    ],
  });
}
