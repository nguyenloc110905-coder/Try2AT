import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Account security',
    intro: 'Your page is /site/security. The victim clicks at x=200, y=320 on your page.',
    topic: 'Clickjacking',
    init: () => ({ recovery: 'owner@mail.example' }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    victimClicks: [{ x: 200, y: 320 }],
    solved: ({ state }) => state.recovery.endsWith('@attacker.example'),
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      const token = secret('csrf-' + who);
      if (req.url.pathname === '/security/save' && req.method === 'POST') {
        const data = form(req);
        if (data.csrf !== token) return { status: 403, body: 'Invalid token.' };
        if (who === 'victim') state.recovery = String(data.email ?? '').slice(0, 120);
        return html('<p>Saved.</p>');
      }
      // VULN(ch04-clickjack-prefill): the sensitive field takes its value from the URL and the page is framable.
      const email = req.url.searchParams.get('email') ?? (who === 'victim' ? state.recovery : '');
      return html(
        '<form method="post" action="/security/save"><input type="hidden" name="csrf" value="' +
          token +
          '"><input name="email" value="' +
          escHtml(email) +
          '"><button style="position:absolute;left:40px;top:440px;width:160px;height:40px">Save recovery email</button></form>',
      );
    },
    examples: [{ label: 'Security page', method: 'GET', path: '/site/security' }],
  });
}
