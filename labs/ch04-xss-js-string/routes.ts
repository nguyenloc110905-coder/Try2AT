import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Flight search',
    intro: 'Search destinations. Links you send to the travel agent are opened.',
    topic: 'Cross-site Scripting',
    init: () => ({}),
    victimCookies: ({ flag }) => [cookie('agent_key', flag, { httpOnly: false })],
    victimOpens: 'link',
    site: (req) => {
      if (req.url.pathname !== '/flights')
        return html('<a href="/flights?to=Hanoi">Find flights</a>');
      // VULN(ch04-xss-js-string): quotes are backslash-escaped but existing backslashes are not.
      const to = (req.url.searchParams.get('to') ?? '')
        .replace(/'/g, "\\'")
        .replace(/</g, '\\x3c')
        .replace(/[\r\n]/g, ' ');
      return html(
        '<div id="out"></div><script>var destination = \'' +
          to +
          '\'; document.getElementById("out").textContent = "Searching " + destination;</script>',
      );
    },
    examples: [{ label: 'Search', method: 'GET', path: '/site/flights?to=Hanoi' }],
  });
}
