import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, notFound, form } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Shop sign-in',
    intro:
      'POST /register and /token on the provider (X-Lab-Host: id.sso.example), then POST /site/session with the id token.',
    topic: 'OAuth Authentication',
    init: () => ({ identities: new Map<string, { sub: string; email: string }>(), next: 0 }),
    victimCookies: () => [],
    victimOpens: 'exploit',
    site: (req, { state, secret, flag }) => {
      if (req.url.origin === 'https://id.sso.example') {
        if (req.url.pathname === '/register' && req.method === 'POST') {
          const email = String(form(req).email ?? '')
            .trim()
            .toLowerCase()
            .slice(0, 100);
          if (!email.includes('@')) return json({ error: 'email required' }, 400);
          if (state.identities.size > 20) state.identities.clear();
          const sub = 'user-' + ++state.next;
          const token = secret('idtoken-' + sub, 40);
          state.identities.set(token, { sub, email });
          return json({ id_token: token, claims: { sub, email, email_verified: false } });
        }
        return notFound();
      }
      if (req.url.pathname === '/team')
        return json({
          team: [
            { role: 'owner', email: 'owner@northwind.example' },
            { role: 'support', email: 'help@northwind.example' },
          ],
        });
      if (req.url.pathname === '/session' && req.method === 'POST') {
        const identity = state.identities.get(String(form(req).id_token));
        if (!identity) return json({ error: 'Unknown token.' }, 401);
        // VULN(ch02-oauth-email-link): the unverified email claim selects the local account.
        if (identity.email === 'owner@northwind.example')
          return json({ account: 'owner', payoutKey: flag });
        return json({ account: identity.email });
      }
      return html('<a href="/team">Meet the team</a>');
    },
    examples: [
      {
        label: '1. Register at provider',
        method: 'POST',
        path: '/site/register',
        headers: { 'X-Lab-Host': 'id.sso.example' },
        body: '{"email":"you@mail.example"}',
      },
      {
        label: '2. Sign in to shop',
        method: 'POST',
        path: '/site/session',
        body: '{"id_token":"PASTE_TOKEN"}',
      },
    ],
  });
}
