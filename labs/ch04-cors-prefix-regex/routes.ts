import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Account API',
    intro:
      'Export: GET /site/api/export. Legacy status: GET /site/?msg=... with header X-Lab-Host: status.northwind.example.',
    topic: 'CORS',
    init: () => ({}),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    site: (req, { secret, flag }) => {
      if (req.url.hostname === 'status.northwind.example')
        return html(
          '<h1>Status</h1><p>' + (req.url.searchParams.get('msg') ?? 'All systems normal') + '</p>',
        );
      const origin = req.headers.origin ?? '';
      // VULN(ch04-cors-prefix-regex): every subdomain is trusted, so one XSS anywhere reads this API.
      const headers: Record<string, string> = /^https:\/\/([a-z0-9-]+\.)*northwind\.example$/.test(
        origin,
      )
        ? { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }
        : {};
      const data =
        req.cookies.sid === secret('victim-sid')
          ? flag
          : req.cookies.sid === secret('learner-sid')
            ? 'your-export'
            : null;
      if (req.url.pathname === '/api/export')
        return data
          ? json({ export: data }, 200, headers)
          : json({ error: 'Sign in.' }, 401, headers);
      return html('<p>Account</p>');
    },
    examples: [
      {
        label: 'Export with an Origin',
        method: 'GET',
        path: '/site/api/export',
        headers: { Origin: 'https://status.northwind.example' },
      },
      {
        label: 'Status page',
        method: 'GET',
        path: '/site/?msg=hello',
        headers: { 'X-Lab-Host': 'status.northwind.example' },
      },
    ],
  });
}
