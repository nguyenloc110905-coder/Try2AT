import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, cookie } from '../../apps/lab-shop/kit/client-lab.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Price alerts',
    intro: 'Your alert settings live at /site/account.',
    topic: 'Cross-site Request Forgery',
    init: () => ({ victim: 'linh@mail.example', mine: 'you@mail.example' }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'))],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'))],
    victimOpens: 'exploit',
    solved: ({ state }) => state.victim.endsWith('@attacker.example'),
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'mine'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      const address = req.url.searchParams.get('address');
      if (req.url.pathname === '/account/notify' && address) {
        // VULN(ch04-csrf-get-mutation): a state change is accepted on a plain GET with no anti-CSRF proof.
        state[who] = address.slice(0, 120);
        return html('<p>Alerts will be sent to your new address.</p>');
      }
      return html(
        '<p>Alerts go to ' +
          escHtml(state[who]) +
          '</p><a href="/account/notify?address=' +
          encodeURIComponent(state[who]) +
          '">Keep this address</a>',
      );
    },
    examples: [{ label: 'My account', method: 'GET', path: '/site/account' }],
  });
}
