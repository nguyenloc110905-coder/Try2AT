import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Statement API',
    intro: 'Your statement: GET /site/api/statement.',
    topic: 'CORS',
    init: () => ({}),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    site: (req, { secret, flag }) => {
      const origin = req.headers.origin ?? '';
      // VULN(ch04-cors-null): "null" is on the allowlist.
      const headers: Record<string, string> =
        origin === 'https://app.northwind.example' || origin === 'null'
          ? { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }
          : {};
      const reference =
        req.cookies.sid === secret('victim-sid')
          ? flag
          : req.cookies.sid === secret('learner-sid')
            ? 'your-reference'
            : null;
      if (req.url.pathname === '/api/statement')
        return reference
          ? json({ reference }, 200, headers)
          : json({ error: 'Sign in.' }, 401, headers);
      return html('<p>Bank</p>');
    },
    examples: [
      {
        label: 'Statement with an Origin',
        method: 'GET',
        path: '/site/api/statement',
        headers: { Origin: 'https://example.test' },
      },
    ],
  });
}
