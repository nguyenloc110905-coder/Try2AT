import type { Router } from 'express';
import { flagFor, derive } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const failures = new WeakMap<Db, Map<string, number>>();
  const pinFor = (t: string) =>
    String(parseInt(derive(ctx.secret, 'pin', t).slice(0, 6), 16) % 100).padStart(2, '0');

  router.post('/api/vault/unlock', ctx.needTenant, (req, res) => {
    const { s, db } = req as LabReq;
    const seen = failures.get(db) ?? new Map<string, number>();
    failures.set(db, seen);
    // VULN(ch02-rate-limit-header): the throttle key trusts a client-supplied forwarding header.
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '')
      .split(',')[0]!
      .trim();
    const key = ip.slice(0, 64);
    const count = seen.get(key) ?? 0;
    if (count >= 5) return res.status(429).json({ error: 'Too many attempts from your address.' });
    if (String(req.body?.pin ?? '') !== pinFor(s.tenant)) {
      if (seen.size > 500) seen.clear();
      seen.set(key, count + 1);
      return res.status(401).json({ error: 'Wrong PIN.', attemptsLeft: 4 - count });
    }
    res.json({ unlocked: true, contents: flagFor(ctx.secret, s.tenant) });
  });

  return registerWorkbench(router, ctx, {
    title: 'PIN vault',
    intro: 'The vault has a two-digit PIN and locks an address after five wrong attempts.',
    topicLabel: 'Authentication',
    examples: [
      { label: 'Try a PIN', method: 'POST', path: '/api/vault/unlock', body: '{"pin":"00"}' },
    ],
  });
}
