import { ldapSearch } from '../../apps/lab-shop/kit/ldap.ts';
import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({}));
  k.post('/api/login', (c) => {
    const people = [
      { uid: 'desk', userPassword: 'desk123', title: 'Front desk' },
      { uid: 'admin', userPassword: c.secret('admin-password'), title: 'Administrator' },
    ];
    // VULN(ch03-ldap-login): both values are spliced into the filter unescaped.
    const filter =
      '(&(uid=' +
      String(c.body.username ?? '').slice(0, 100) +
      ')(userPassword=' +
      String(c.body.password ?? '').slice(0, 100) +
      '))';
    const found = ldapSearch(people, filter);
    if (!found) return c.res.status(400).json({ error: 'Invalid search filter.', filter });
    if (found.length === 0)
      return c.res.status(401).json({ error: 'No entry matched the search filter.' });
    const who = found[0]!;
    c.res.json({
      signedInAs: who.uid,
      title: who.title,
      ...(who.uid === 'admin' ? { adminNote: c.flag } : {}),
    });
  });
  void state;
  return k.page({
    title: 'Can an asterisk open a door?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'authentication',
    examples: [
      {
        label: 'Sign in',
        method: 'POST',
        path: '/api/login',
        body: '{"username":"desk","password":"desk123"}',
      },
    ],
  });
}
