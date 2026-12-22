import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { evaluate } from '../../apps/lab-shop/kit/expr.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/formula', (c) => {
    const vault = { entries: { phrase: c.flag } };
    const workspace: Record<string, unknown> = {
      title: 'Ops',
      vault,
      describe: () => 'workspace Ops',
      lookup: (name: string) => (vault.entries as Record<string, string>)[name] ?? null,
    };
    const report: Record<string, unknown> = {
      total: 42,
      currency: 'EUR',
      meta: { owner: workspace },
    };
    try {
      // VULN(ch03-ssti-sandbox): the deny rule names "vault" but the owner object exposes a lookup into it.
      const value = evaluate(
        str(c.body.expression, 200),
        { report, help: 'Use report.*' },
        {
          allow: (_o, key) =>
            !key.startsWith('_') && key !== 'vault' && key !== 'constructor' && key !== 'prototype',
        },
      );
      const shown =
        value !== null && typeof value === 'object'
          ? { keys: Object.keys(value) }
          : typeof value === 'function'
            ? '[function]'
            : value;
      c.res.json({ value: shown ?? null });
    } catch (err) {
      c.res.status(400).json({ error: (err as Error).message });
    }
  });
  return k.page({
    title: 'Report formulas',
    intro: 'POST /api/formula {expression}. Start with report.total or this.',
    topic: 'Template Injection',
    examples: [
      {
        label: 'Evaluate',
        method: 'POST',
        path: '/api/formula',
        body: '{"expression":"report.total * 2"}',
      },
    ],
  });
}
