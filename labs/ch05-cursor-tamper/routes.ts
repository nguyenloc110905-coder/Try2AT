import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({}));
  k.get('/api/team', (c) =>
    c.res.json([
      { id: 'me', name: 'You' },
      { id: 'finance', name: 'Finance department' },
    ]),
  );
  k.get('/api/invoices', (c) => {
    let cursor = { owner: 'me', after: 0 };
    if (c.query.cursor) {
      try {
        const parsed = JSON.parse(Buffer.from(c.query.cursor, 'base64').toString());
        cursor = { owner: String(parsed.owner), after: Number(parsed.after) || 0 };
      } catch {
        return c.res.status(400).json({ error: 'Bad cursor.' });
      }
    }
    const all = [
      { id: 1, owner: 'me', total: 12, memo: 'Coffee beans' },
      { id: 2, owner: 'me', total: 30, memo: 'Grinder service' },
      { id: 3, owner: 'me', total: 8, memo: 'Filters' },
      { id: 4, owner: 'finance', total: 9000, memo: c.flag },
    ];
    // VULN(ch05-cursor-tamper): the owner filter is read back from the client cursor.
    const rows = all.filter((r) => r.owner === cursor.owner && r.id > cursor.after);
    const items = rows.slice(0, 2);
    const next =
      rows.length > 2
        ? Buffer.from(JSON.stringify({ owner: cursor.owner, after: items[1]!.id })).toString(
            'base64',
          )
        : null;
    c.res.json({ items, next });
  });
  void state;
  return k.page({
    title: 'What is the Next page button carrying?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'api-testing',
    examples: [
      { label: 'My invoices', method: 'GET', path: '/api/invoices' },
      { label: 'Team', method: 'GET', path: '/api/team' },
    ],
  });
}
