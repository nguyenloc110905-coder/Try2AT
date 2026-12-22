import { xpathUsers } from '../../apps/lab-shop/kit/xpath.ts';
import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({}));
  k.post('/api/login', (c) => {
    const users = [
      { name: 'guest', pin: 'guest', role: 'visitor' },
      { name: 'boss', pin: c.secret('boss-pin'), role: 'owner' },
    ];
    // VULN(ch03-xpath-login): quotes in the input change the query.
    const predicate =
      "name='" +
      String(c.body.username ?? '').slice(0, 100) +
      "' and pin='" +
      String(c.body.password ?? '').slice(0, 100) +
      "'";
    const found = xpathUsers(users, predicate);
    if (!found)
      return c.res
        .status(400)
        .json({ error: 'XPath syntax error', query: '//user[' + predicate + ']' });
    if (found.length === 0) return c.res.status(401).json({ error: 'No user matched.' });
    const who = found[0]!;
    c.res.json({
      signedInAs: who.name,
      role: who.role,
      ...(who.name === 'boss' ? { vault: c.flag } : {}),
    });
  });
  void state;
  return k.page({
    title: 'Can XML queries be injected like SQL?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'sql-injection',
    examples: [
      {
        label: 'Sign in',
        method: 'POST',
        path: '/api/login',
        body: '{"username":"guest","password":"guest"}',
      },
    ],
  });
}
