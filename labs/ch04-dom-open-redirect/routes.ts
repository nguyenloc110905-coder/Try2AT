import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Sign-in return',
    intro:
      'Links of the form /sso/return?next=/dashboard finish a sign-in. The victim opens your links.',
    topic: 'DOM-based Vulnerabilities',
    init: () => ({}),
    victimCookies: ({ flag }) => [cookie('ticket', flag, { httpOnly: false })],
    learnerCookies: () => [cookie('ticket', 'your-own-ticket', { httpOnly: false })],
    victimOpens: 'link',
    site: (req) => {
      if (req.url.pathname !== '/sso/return')
        return html('<a href="/sso/return?next=/dashboard">Continue</a>');
      // VULN(ch04-dom-open-redirect): "starts with /" also accepts //other-host.
      return html(
        '<script>var next = new URLSearchParams(location.search).get("next") || "/";if (next.charAt(0) === "/") location.href = next + (next.indexOf("?") < 0 ? "?" : "&") + document.cookie;</script>',
      );
    },
    examples: [{ label: 'Return page', method: 'GET', path: '/site/sso/return?next=/dashboard' }],
  });
}
