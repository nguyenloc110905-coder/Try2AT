import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Partner access',
    intro: 'The approval page is /site/grant. The victim clicks at x=200, y=320 on your page.',
    topic: 'Clickjacking',
    init: () => ({ granted: false }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    victimClicks: [{ x: 200, y: 320 }],
    solved: ({ state }) => state.granted,
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      const token = secret('csrf-' + who);
      if (req.url.pathname === '/grant/approve' && req.method === 'POST') {
        if (form(req).csrf !== token) return { status: 403, body: 'Invalid token.' };
        if (who === 'victim') state.granted = true;
        return html('<p>Access granted.</p>');
      }
      // VULN(ch04-clickjack-framebuster): framing is blocked only by script, which a sandboxed frame can disarm.
      return html(
        '<script>if (top !== self) top.location = self.location.href;</script><h1>Reporting partner asks for access</h1><form id="f" method="post"><input type="hidden" name="csrf" value="' +
          token +
          '"><button style="position:absolute;left:40px;top:560px;width:160px;height:40px">Approve access</button></form><script>document.getElementById("f").setAttribute("action", "/grant/approve");</script>',
      );
    },
    examples: [{ label: 'Approval page', method: 'GET', path: '/site/grant' }],
  });
}
