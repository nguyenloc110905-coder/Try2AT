import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Help desk search',
    intro: 'Search the knowledge base. Links you send to support staff are opened.',
    topic: 'Cross-site Scripting',
    init: () => ({}),
    victimCookies: ({ flag }) => [cookie('diag', flag, { httpOnly: false })],
    victimOpens: 'link',
    site: (req) => {
      if (req.url.pathname !== '/search')
        return html('<a href="/search?q=printer">Search the knowledge base</a>');
      // VULN(ch04-xss-reflected): only <script> tags are removed before the term is written into HTML.
      const term = (req.url.searchParams.get('q') ?? '').replace(/<\/?script[^>]*>?/gi, '');
      return html('<h1>Results for ' + term + '</h1><p>No articles found.</p>');
    },
    examples: [{ label: 'Search', method: 'GET', path: '/site/search?q=printer' }],
  });
}
