import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Member profiles',
    intro: 'POST /site/profile with a bio. The moderator visits /members/you.',
    topic: 'Cross-site Scripting',
    init: () => ({ bio: 'Hello!', views: 0 }),
    victimCookies: ({ flag }) => [cookie('mod_key', flag, { httpOnly: false })],
    victimOpens: '/members/you',
    site: (req, { state, secret }) => {
      if (req.url.pathname === '/profile' && req.method === 'POST') {
        state.bio = String(form(req).bio ?? '').slice(0, 1000);
        return json({ saved: true });
      }
      if (req.url.pathname === '/members/static/app.js')
        return {
          status: 200,
          headers: { 'content-type': 'application/javascript' },
          body: 'document.title = "Profile";',
        };
      if (req.url.pathname !== '/members/you')
        return html('<a href="/members/you">Your public profile</a>');
      const nonce = secret('nonce-' + ++state.views, 16);
      // VULN(ch04-xss-csp-bypass): user markup precedes a relative nonce script and base-uri is unrestricted.
      return html(
        '<h1>you</h1><section>' +
          state.bio +
          '</section><script nonce="' +
          nonce +
          '" src="static/app.js"></script>',
        {
          'content-security-policy': "default-src 'self'; script-src 'nonce-" + nonce + "'",
        },
      );
    },
    examples: [
      { label: 'Save bio', method: 'POST', path: '/site/profile', body: '{"bio":"<b>Hi</b>"}' },
      { label: 'View profile', method: 'GET', path: '/site/members/you' },
    ],
  });
}
