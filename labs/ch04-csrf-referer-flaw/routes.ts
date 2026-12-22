import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Deploy hooks',
    intro: 'POST /site/hooks with url=... changes where deploy events are sent.',
    topic: 'Cross-site Request Forgery',
    init: () => ({ victim: 'https://ci.northwind.example/hook', you: '' }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    solved: ({ state }) => /^https:\/\/([a-z0-9-]+\.)*attacker\.example(\/|$)/.test(state.victim),
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      if (req.url.pathname === '/hooks' && req.method === 'POST') {
        // VULN(ch04-csrf-referer-flaw): the Referer only has to contain the application host somewhere.
        if (!(req.headers.referer ?? '').includes('app.northwind.example'))
          return { status: 403, body: 'Cross-site request refused.' };
        state[who] = String(form(req).url ?? '').slice(0, 200);
        return html('<p>Saved.</p>');
      }
      return html('<p>Deploy events go to ' + escHtml(state[who]) + '</p>');
    },
    examples: [
      {
        label: 'Change my hook',
        method: 'POST',
        path: '/site/hooks',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Referer: 'https://app.northwind.example/',
        },
        body: 'url=https://ci.example/hook',
      },
    ],
  });
}
