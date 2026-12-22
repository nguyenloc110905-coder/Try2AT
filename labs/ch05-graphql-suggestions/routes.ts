import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { parseQuery } from '../../apps/lab-shop/kit/gql.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const ROOT: Record<string, string[]> = {
    invoices: ['id', 'total'],
    partners: ['name', 'contractRef'],
    partnerSettlement: ['status', 'sealCode'],
  };
  const distance = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next[j] = Math.min(
          next[j - 1]! + 1,
          row[j]! + 1,
          row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
      row = next;
    }
    return row[b.length]!;
  };
  const suggest = (word: string, names: string[]) => {
    const w = word.toLowerCase();
    const hit = names.find(
      (n) => distance(w, n.toLowerCase()) <= 3 || (w.length >= 5 && n.toLowerCase().includes(w)),
    );
    return hit ? ' Did you mean "' + hit + '"?' : '';
  };
  k.post('/api/graphql', (c) => {
    const error = (message: string) => c.res.status(400).json({ errors: [{ message }] });
    const ref = 'CTR-' + c.secret('contract', 8);
    try {
      const data: Record<string, unknown> = {};
      for (const f of parseQuery(str(c.body.query))) {
        if (f.name.startsWith('__')) return error('Introspection is disabled.');
        // VULN(ch05-graphql-suggestions): error messages reveal field and argument names.
        if (!Object.hasOwn(ROOT, f.name))
          return error(
            'Cannot query field "' +
              f.name +
              '" on type "Query".' +
              suggest(f.name, Object.keys(ROOT)),
          );
        if (!f.fields.length)
          return error('Field "' + f.name + '" must have a selection of subfields.');
        for (const sub of f.fields)
          if (!ROOT[f.name]!.includes(sub.name))
            return error(
              'Cannot query field "' +
                sub.name +
                '" on type "' +
                f.name +
                '".' +
                suggest(sub.name, ROOT[f.name]!),
            );
        let rows: Record<string, unknown>[] | Record<string, unknown>;
        if (f.name === 'invoices') rows = [{ id: 1, total: 120 }];
        else if (f.name === 'partners') rows = [{ name: 'Northwind Freight', contractRef: ref }];
        else {
          if (!f.args.contractRef)
            return error(
              'Field "partnerSettlement" argument "contractRef" of type "String!" is required.',
            );
          if (f.args.contractRef !== ref) return error('No settlement for that contract.');
          rows = { status: 'closed', sealCode: c.flag };
        }
        const pick = (row: Record<string, unknown>) =>
          Object.fromEntries(f.fields.map((x) => [x.alias, row[x.name]]));
        data[f.alias] = Array.isArray(rows) ? rows.map(pick) : pick(rows);
      }
      c.res.json({ data });
    } catch (err) {
      error((err as Error).message);
    }
  });
  return k.page({
    title: 'Billing GraphQL',
    intro: 'POST /api/graphql. Try { invoices { id total } }.',
    topic: 'GraphQL',
    examples: [
      {
        label: 'Invoices',
        method: 'POST',
        path: '/api/graphql',
        body: '{"query":"{ invoices { id total } }"}',
      },
    ],
  });
}
