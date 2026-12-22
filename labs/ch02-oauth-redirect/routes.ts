import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import {
  clientLab,
  html,
  json,
  redirect,
  notFound,
  cookie,
} from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const IDP = 'https://id.sso.example';
  return clientLab(router, ctx, {
    title: 'Token sign-in',
    intro:
      'Provider: /authorize?client_id=web&response_type=token&redirect_uri=... (header X-Lab-Host: id.sso.example).',
    topic: 'OAuth Authentication',
    init: () => ({}),
    victimCookies: ({ secret }) => [cookie('idp', secret('victim-idp'), {}, 'id.sso.example')],
    learnerCookies: ({ secret }) => [cookie('idp', secret('learner-idp'), {}, 'id.sso.example')],
    victimOpens: 'exploit',
    site: (req, { secret, flag }) => {
      if (req.url.origin === IDP) {
        const who =
          req.cookies.idp === secret('victim-idp')
            ? 'victim'
            : req.cookies.idp === secret('learner-idp')
              ? 'you'
              : null;
        const target = req.url.searchParams.get('redirect_uri') ?? '';
        if (!who || req.url.pathname !== '/authorize') return notFound();
        // VULN(ch02-oauth-redirect): a string prefix test instead of an exact redirect URI match.
        if (!target.startsWith('https://app.northwind.example/oauth/'))
          return { status: 400, body: 'redirect_uri not allowed.' };
        return redirect(target + '#access_token=' + secret('token-' + who, 40));
      }
      if (req.url.pathname === '/go') return redirect(req.url.searchParams.get('to') ?? '/');
      if (req.url.pathname === '/api/me') {
        if (req.headers.authorization === 'Bearer ' + secret('token-victim', 40))
          return json({ user: 'victim', recoveryCode: flag });
        if (req.headers.authorization === 'Bearer ' + secret('token-you', 40))
          return json({ user: 'you' });
        return json({ error: 'Invalid token.' }, 401);
      }
      return html('<a href="/go?to=/help">Help</a>');
    },
    examples: [
      {
        label: 'Sign in (provider)',
        method: 'GET',
        path: '/site/authorize?client_id=web&response_type=token&redirect_uri=https://app.northwind.example/oauth/done',
        headers: { 'X-Lab-Host': 'id.sso.example' },
      },
      {
        label: 'Who am I',
        method: 'GET',
        path: '/site/api/me',
        headers: { Authorization: 'Bearer PASTE_TOKEN' },
      },
    ],
  });
}
