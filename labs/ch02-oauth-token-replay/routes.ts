import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import {
  clientLab,
  html,
  json,
  redirect,
  notFound,
  form,
  cookie,
} from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Shop mobile API',
    intro:
      'Provider: POST /clients {client_id, redirect_uri}; GET /authorize?client_id&redirect_uri&scope. Shop: POST /site/api/mobile/session {access_token}.',
    topic: 'OAuth Authentication',
    init: () => ({
      clients: new Map<string, string>(),
      tokens: new Map<string, { user: string; client: string; scope: string }>(),
      issued: 0,
    }),
    victimCookies: ({ secret }) => [cookie('idp', secret('victim-idp'), {}, 'id.sso.example')],
    learnerCookies: ({ secret }) => [cookie('idp', secret('learner-idp'), {}, 'id.sso.example')],
    victimOpens: 'exploit',
    site: (req, { state, secret, flag }) => {
      if (req.url.origin === 'https://id.sso.example') {
        if (req.url.pathname === '/clients' && req.method === 'POST') {
          const data = form(req);
          const id = String(data.client_id ?? '');
          if (!/^[a-z0-9-]{3,40}$/.test(id) || id === 'northwind-web')
            return json({ error: 'client_id unavailable' }, 400);
          if (state.clients.size > 20) state.clients.clear();
          state.clients.set(id, String(data.redirect_uri ?? ''));
          return json({ client_id: id }, 201);
        }
        const who =
          req.cookies.idp === secret('victim-idp')
            ? 'victim'
            : req.cookies.idp === secret('learner-idp')
              ? 'you'
              : null;
        const client = req.url.searchParams.get('client_id') ?? '';
        const target = req.url.searchParams.get('redirect_uri') ?? '';
        if (req.url.pathname !== '/authorize' || !who) return notFound();
        if (state.clients.get(client) !== target)
          return { status: 400, body: 'redirect_uri does not match the registration.' };
        const token = secret('at-' + ++state.issued, 40);
        state.tokens.set(token, {
          user: who,
          client,
          scope: req.url.searchParams.get('scope') ?? 'openid',
        });
        return redirect(target + '#access_token=' + token);
      }
      if (req.url.pathname === '/api/mobile/session' && req.method === 'POST') {
        const grant = state.tokens.get(String(form(req).access_token));
        if (!grant) return json({ error: 'Unknown token.' }, 401);
        if (!grant.scope.split(' ').includes('profile'))
          return json({ error: 'The profile scope is required.' }, 403);
        // VULN(ch02-oauth-token-replay): the audience is matched with a substring test.
        if (!grant.client.includes('northwind'))
          return json({ error: 'Token was not issued for Northwind.' }, 403);
        return json({ user: grant.user, ...(grant.user === 'victim' ? { walletSeed: flag } : {}) });
      }
      return html('<p>Northwind uses client northwind-web.</p>');
    },
    examples: [
      {
        label: 'Register my app',
        method: 'POST',
        path: '/site/clients',
        headers: { 'X-Lab-Host': 'id.sso.example' },
        body: '{"client_id":"my-app","redirect_uri":"https://exploit.attacker.example/exploit"}',
      },
      {
        label: 'Shop session',
        method: 'POST',
        path: '/site/api/mobile/session',
        body: '{"access_token":"PASTE"}',
      },
    ],
  });
}
