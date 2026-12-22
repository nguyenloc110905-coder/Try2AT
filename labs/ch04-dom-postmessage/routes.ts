import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Dashboard widget',
    intro: 'The dashboard is /site/dashboard. The victim visits your exploit page.',
    topic: 'DOM-based Vulnerabilities',
    init: () => ({}),
    victimCookies: ({ flag }) => [cookie('dash_key', flag, { httpOnly: false, sameSite: 'none' })],
    victimOpens: 'exploit',
    site: () =>
      // VULN(ch04-dom-postmessage): no origin check, and message data is written with innerHTML.
      html(
        '<div id="banner"></div><script>window.addEventListener("message", function (e) { if (e.data && e.data.type === "theme") document.getElementById("banner").innerHTML = e.data.banner; });</script>',
      ),
    examples: [{ label: 'Dashboard source', method: 'GET', path: '/site/dashboard' }],
  });
}
