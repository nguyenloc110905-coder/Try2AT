import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Saved cards',
    intro: 'Your card page is /site/cards. The victim clicks at x=200, y=320 on your page.',
    topic: 'Clickjacking',
    init: () => ({ deleted: false, mine: false }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    victimClicks: [{ x: 200, y: 320 }],
    solved: ({ state }) => state.deleted,
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      const token = secret('csrf-' + who);
      if (req.url.pathname === '/cards/delete' && req.method === 'POST') {
        if (form(req).csrf !== token) return { status: 403, body: 'Invalid token.' };
        if (who === 'victim') state.deleted = true;
        else state.mine = true;
        return html('<p>Card removed.</p>');
      }
      // VULN(ch04-clickjack-basic): no X-Frame-Options or frame-ancestors on a one-click destructive action.
      return html(
        '<h1>Saved card ending 4242</h1><form method="post" action="/cards/delete"><input type="hidden" name="csrf" value="' +
          token +
          '"><button style="position:absolute;left:40px;top:500px;width:160px;height:40px">Delete card</button></form>',
      );
    },
    examples: [{ label: 'My card page', method: 'GET', path: '/site/cards' }],
  });
}
