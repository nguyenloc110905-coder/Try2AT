import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Developer portal',
    intro: 'Your key: GET /site/api/key.',
    topic: 'CORS',
    init: () => ({}),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    site: (req, { secret, flag }) => {
      const key =
        req.cookies.sid === secret('victim-sid')
          ? flag
          : req.cookies.sid === secret('learner-sid')
            ? 'key-of-your-account'
            : null;
      // VULN(ch04-cors-reflect): any Origin is reflected and credentials are allowed.
      const headers = {
        'access-control-allow-origin': req.headers.origin ?? '*',
        'access-control-allow-credentials': 'true',
      };
      if (req.url.pathname === '/api/key')
        return key
          ? json({ apiKey: key }, 200, headers)
          : json({ error: 'Sign in.' }, 401, headers);
      return html('<p>Developer portal</p>');
    },
    examples: [
      {
        label: 'My key, from another origin',
        method: 'GET',
        path: '/site/api/key',
        headers: { Origin: 'https://example.test' },
      },
    ],
  });
}
