import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Gift credit',
    intro: 'Your account and transfer form are at /site/wallet. You are the member "you".',
    topic: 'Cross-site Request Forgery',
    init: () => ({
      balance: { victim: 100, you: 10 } as Record<string, number>,
      tokens: new Set<string>(),
      issued: 0,
    }),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    solved: ({ state }) => state.balance.victim! < 100 && state.balance.you! > 10,
    site: (req, { state, secret }) => {
      const who =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      if (!who) return { status: 401, body: 'Sign in first.' };
      if (req.url.pathname === '/transfer' && req.method === 'POST') {
        const data = form(req);
        // VULN(ch04-csrf-token-scope): any unspent token is accepted, whoever it was issued to.
        if (!state.tokens.delete(String(data.csrf))) return { status: 403, body: 'Invalid token.' };
        const amount = Number(data.amount);
        const to = String(data.to);
        if (
          !Number.isInteger(amount) ||
          amount < 1 ||
          amount > state.balance[who]! ||
          !Object.hasOwn(state.balance, to) ||
          to === who
        )
          return { status: 400, body: 'Invalid transfer.' };
        state.balance[who]! -= amount;
        state.balance[to]! += amount;
        return html('<p>Sent.</p>');
      }
      const token = secret('csrf-' + ++state.issued, 32);
      state.tokens.add(token);
      if (state.tokens.size > 50) state.tokens.delete(state.tokens.values().next().value!);
      return html(
        '<p>Balance ' +
          state.balance[who] +
          '</p><form method="post" action="/transfer"><input type="hidden" name="csrf" value="' +
          token +
          '"><input name="to"><input name="amount"><button>Send</button></form>',
      );
    },
    examples: [{ label: 'My wallet', method: 'GET', path: '/site/wallet' }],
  });
}
