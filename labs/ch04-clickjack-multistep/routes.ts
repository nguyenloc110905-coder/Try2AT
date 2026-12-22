import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Workspace settings',
    intro: 'Start at /site/transfer?to=you. The victim clicks at (200,320) and then (200,420).',
    topic: 'Clickjacking',
    init: () => ({ pending: false, owner: 'victim' }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    victimClicks: [
      { x: 200, y: 320 },
      { x: 200, y: 420 },
    ],
    solved: ({ state }) => state.owner === 'you',
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      const token = secret('csrf-' + who);
      // VULN(ch04-clickjack-multistep): both steps of a critical action can be framed.
      if (req.method === 'POST') {
        const data = form(req);
        if (data.csrf !== token) return { status: 403, body: 'Invalid token.' };
        if (req.url.pathname === '/transfer/start') {
          if (who === 'victim') state.pending = data.to === 'you';
          return html(
            '<p>Are you sure? This cannot be undone.</p><form method="post" action="/transfer/confirm"><input type="hidden" name="csrf" value="' +
              token +
              '"><button style="position:absolute;left:300px;top:640px;width:160px;height:40px">Yes, transfer</button></form>',
          );
        }
        if (req.url.pathname === '/transfer/confirm' && who === 'victim' && state.pending)
          state.owner = 'you';
        return html('<p>Done.</p>');
      }
      const to = req.url.searchParams.get('to') === 'you' ? 'you' : 'nobody';
      return html(
        '<h1>Transfer workspace</h1><form method="post" action="/transfer/start"><input type="hidden" name="csrf" value="' +
          token +
          '"><input type="hidden" name="to" value="' +
          to +
          '"><button style="position:absolute;left:40px;top:420px;width:160px;height:40px">Transfer to ' +
          to +
          '</button></form>',
      );
    },
    examples: [{ label: 'Transfer page', method: 'GET', path: '/site/transfer?to=you' }],
  });
}
