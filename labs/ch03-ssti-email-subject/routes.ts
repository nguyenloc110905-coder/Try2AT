import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { render } from '../../apps/lab-shop/kit/expr.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/preview', (c) => {
    try {
      // VULN(ch03-ssti-email-subject): the subject is compiled with the application configuration in scope.
      c.res.json({
        subject: render(str(c.body.subject, 200), {
          user: { name: 'Alice' },
          config: { region: 'ap', apiKey: c.flag },
        }),
      });
    } catch (err) {
      c.res.status(400).json({ error: (err as Error).message });
    }
  });
  return k.page({
    title: 'Campaign editor',
    intro: 'POST /api/preview {subject}. Placeholders such as {{ user.name }} are supported.',
    topic: 'Template Injection',
    examples: [
      {
        label: 'Preview',
        method: 'POST',
        path: '/api/preview',
        body: '{"subject":"Hi {{ user.name }}"}',
      },
    ],
  });
}
