import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, json, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Payout settings API',
    intro: 'POST /site/api/payouts with a JSON body. GET it to list yours.',
    topic: 'Cross-site Request Forgery',
    init: () => ({ victim: [] as string[], you: [] as string[] }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    solved: ({ state }) => state.victim.includes('ATTACKER-IBAN'),
    site: (req, { state, secret }) => {
      if (req.method === 'OPTIONS') return { status: 204, headers: {} };
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return json({ error: 'Sign in first.' }, 401);
      if (req.url.pathname === '/api/payouts' && req.method === 'POST') {
        // VULN(ch04-csrf-content-type): the body is parsed as JSON regardless of Content-Type.
        let data: { iban?: unknown };
        try {
          data = JSON.parse(req.body) as { iban?: unknown };
        } catch {
          return json({ error: 'Body must be JSON.' }, 400);
        }
        if (typeof data.iban !== 'string' || !data.iban)
          return json({ error: 'iban required.' }, 400);
        state[who].push(data.iban.slice(0, 60));
        return json({ added: true }, 201);
      }
      return json({ payouts: state[who] });
    },
    examples: [
      {
        label: 'Add my payout',
        method: 'POST',
        path: '/site/api/payouts',
        body: '{"iban":"MY-IBAN"}',
      },
    ],
  });
}
