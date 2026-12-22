import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, redirect, notFound, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const IDP = 'https://id.sso.example';
  return clientLab(router, ctx, {
    title: 'Single sign-on linking',
    intro:
      'Linking: GET the provider /authorize, then the app /oauth/callback?code=. Signing in: /authorize, then /oauth/login?code=.',
    topic: 'OAuth Authentication',
    init: () => ({
      codes: new Map<string, string>(),
      linked: new Map<string, string>(),
      issued: 0,
    }),
    victimCookies: ({ secret }) => [
      cookie('sid', secret('victim-sid')),
      cookie('idp', secret('victim-idp'), {}, 'id.sso.example'),
    ],
    learnerCookies: ({ secret }) => [
      cookie('sid', secret('learner-sid')),
      cookie('idp', secret('learner-idp'), {}, 'id.sso.example'),
    ],
    victimOpens: 'exploit',
    site: (req, { state, secret, flag }) => {
      if (req.url.origin === IDP) {
        const identity =
          req.cookies.idp === secret('victim-idp')
            ? 'victim-identity'
            : req.cookies.idp === secret('learner-idp')
              ? 'your-identity'
              : null;
        if (!identity || req.url.pathname !== '/authorize') return notFound();
        const code = secret('code-' + ++state.issued, 20);
        state.codes.set(code, identity);
        return redirect('https://app.northwind.example/oauth/callback?code=' + code);
      }
      const account =
        req.cookies.sid === secret('victim-sid')
          ? 'victim'
          : req.cookies.sid === secret('learner-sid')
            ? 'you'
            : null;
      const code = req.url.searchParams.get('code') ?? '';
      const identity = state.codes.get(code);
      if (req.url.pathname === '/oauth/callback') {
        if (!account || !identity) return { status: 400, body: 'Linking failed.' };
        // VULN(ch02-oauth-state): nothing proves this browser started the flow that produced the code.
        state.codes.delete(code);
        state.linked.set(identity, account);
        return html('<p>Identity linked to ' + account + '.</p>');
      }
      if (req.url.pathname === '/oauth/login') {
        if (!identity) return { status: 400, body: 'Sign-in failed.' };
        state.codes.delete(code);
        const target = state.linked.get(identity);
        if (!target) return { status: 403, body: 'This identity is not linked to any account.' };
        return html(
          '<h1>Signed in as ' +
            target +
            '</h1>' +
            (target === 'victim' ? '<p>Private note: ' + flag + '</p>' : ''),
        );
      }
      return html('<p>' + (account ? 'Account: ' + account : 'Not signed in') + '</p>');
    },
    examples: [
      {
        label: '1. Authorize at provider',
        method: 'GET',
        path: '/site/authorize',
        headers: { 'X-Lab-Host': 'id.sso.example' },
      },
      { label: '2. Sign in with a code', method: 'GET', path: '/site/oauth/login?code=PASTE_CODE' },
    ],
  });
}
