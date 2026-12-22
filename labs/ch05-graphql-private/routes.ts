import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { parseQuery } from '../../apps/lab-shop/kit/gql.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/graphql', (c) => {
    const rows = [
      { id: 1, title: 'Harbour reopens', body: 'Text', published: true },
      { id: 2, title: 'Library hours', body: 'Text', published: true },
      { id: 3, title: 'Embargoed merger', body: c.flag, published: false },
      { id: 4, title: 'Weather', body: 'Sunny', published: true },
    ];
    try {
      const data: Record<string, unknown> = {};
      for (const f of parseQuery(str(c.body.query))) {
        const pick = (row: Record<string, unknown>) =>
          Object.fromEntries(f.fields.map((x) => [x.alias, row[x.name] ?? null]));
        if (f.name === 'articles') data[f.alias] = rows.filter((r) => r.published).map(pick);
        // VULN(ch05-graphql-private): the single-item resolver skips the published check.
        else if (f.name === 'article')
          data[f.alias] = rows.filter((r) => String(r.id) === f.args.id).map(pick)[0] ?? null;
        else
          return c.res.status(400).json({
            errors: [{ message: 'Cannot query field "' + f.name + '" on type "Query".' }],
          });
      }
      c.res.json({ data });
    } catch (err) {
      c.res.status(400).json({ errors: [{ message: (err as Error).message }] });
    }
  });
  return k.page({
    title: 'Newsroom GraphQL',
    intro: 'POST /api/graphql {"query":"{ articles { id title } }"}. There is also article(id:).',
    topic: 'GraphQL',
    examples: [
      {
        label: 'List',
        method: 'POST',
        path: '/api/graphql',
        body: '{"query":"{ articles { id title } }"}',
      },
    ],
  });
}
