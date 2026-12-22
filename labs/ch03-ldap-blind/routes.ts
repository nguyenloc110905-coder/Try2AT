import { derive } from '../../core/crypto.ts';
import { ldapSearch } from '../../apps/lab-shop/kit/ldap.ts';
import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ tries: 0 }));
  const code = (c: { secret: (l: string) => string }) =>
    String(parseInt(c.secret('door').slice(0, 10), 16) % 1_000_000).padStart(6, '0');
  k.get('/api/schema', (c) =>
    c.res.json({ objectClass: 'person', attributes: ['cn', 'mail', 'objectClass', 'doorCode'] }),
  );
  k.get('/api/lookup', (c) => {
    const people = [
      { cn: 'lan', mail: 'lan@corp.test', objectClass: 'person', doorCode: '000000' },
      { cn: 'root', mail: 'root@corp.test', objectClass: 'person', doorCode: code(c) },
    ];
    // VULN(ch03-ldap-blind): the name is spliced into the filter unescaped.
    const found = ldapSearch(
      people,
      '(&(objectClass=person)(cn=' + String(c.query.name ?? '').slice(0, 100) + '))',
    );
    if (!found) return c.res.status(400).json({ error: 'Invalid search filter.' });
    c.res.json({ exists: found.length > 0 });
  });
  k.post('/api/unlock', (c) => {
    const s = state(c);
    if (s.tries >= 5) return c.res.status(423).json({ error: 'Door locked. Reset the lab.' });
    if (c.body.code !== code(c))
      return c.res.status(401).json({ error: 'Wrong code.', triesLeft: 5 - ++s.tries });
    c.res.json({ door: 'open', note: c.flag });
  });
  void derive;
  return k.page({
    title: 'Can yes-or-no answers reveal a secret?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'nosql-injection',
    examples: [
      { label: 'Lookup', method: 'GET', path: '/api/lookup?name=lan' },
      { label: 'Schema', method: 'GET', path: '/api/schema' },
      { label: 'Unlock', method: 'POST', path: '/api/unlock', body: '{"code":"000000"}' },
    ],
  });
}
