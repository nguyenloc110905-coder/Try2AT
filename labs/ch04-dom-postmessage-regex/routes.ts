import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Dashboard navigation',
    intro: 'The dashboard is /site/dashboard. The victim visits your exploit page.',
    topic: 'DOM-based Vulnerabilities',
    init: () => ({}),
    victimCookies: ({ flag }) => [cookie('dash_key', flag, { httpOnly: false, sameSite: 'none' })],
    victimOpens: 'exploit',
    site: () =>
      // VULN(ch04-dom-postmessage-regex): the origin pattern has no "$", and the URL is used unchecked.
      html(
        '<script>window.addEventListener("message", function (e) { if (!/^https:\\/\\/([a-z0-9-]+\\.)?northwind\\.example/.test(e.origin)) return; if (e.data && e.data.goto) location.href = e.data.goto; });</script>',
      ),
    examples: [{ label: 'Dashboard source', method: 'GET', path: '/site/dashboard' }],
  });
}
