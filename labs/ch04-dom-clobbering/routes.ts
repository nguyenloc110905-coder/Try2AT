import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const sanitize = (raw: string) =>
    raw.replace(
      /<(\/?)([a-zA-Z][\w-]*)([^>]*)>|<|>/g,
      (all, close: string | undefined, tag: string | undefined, attrs: string | undefined) => {
        if (!tag) return all === '<' ? '&lt;' : '&gt;';
        const name = tag.toLowerCase();
        if (!['a', 'b', 'i', 'em', 'p'].includes(name)) return '';
        if (close) return '</' + name + '>';
        const kept = [
          ...(attrs ?? '').matchAll(/\b(id|name|class|href)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/gi),
        ]
          .map((m) => [m[1]!.toLowerCase(), m[2]!.replace(/^["']|["']$/g, '')] as const)
          .filter(([key, value]) => key !== 'href' || /^https?:\/\//i.test(value))
          .map(([key, value]) => ' ' + key + '="' + escHtml(value) + '"');
        return '<' + name + kept.join('') + '>';
      },
    );
  return clientLab(router, ctx, {
    title: 'Comment wall',
    intro: 'POST /site/comments with text. The moderator reads /comments.',
    topic: 'DOM-based Vulnerabilities',
    init: () => ({ comments: ['<b>Welcome!</b>'] }),
    victimCookies: ({ flag }) => [cookie('mod_key', flag, { httpOnly: false })],
    victimOpens: '/comments',
    site: (req, { state }) => {
      if (req.url.pathname === '/comments' && req.method === 'POST') {
        state.comments.push(sanitize(String(form(req).text ?? '').slice(0, 800)));
        if (state.comments.length > 8) state.comments.shift();
        return json({ saved: true }, 201);
      }
      if (req.url.pathname === '/static/stats.js')
        return {
          status: 200,
          headers: { 'content-type': 'application/javascript' },
          body: 'window.visits = 1;',
        };
      // VULN(ch04-dom-clobbering): the script trusts window.siteConfig, which markup can define.
      return html(
        '<section>' +
          state.comments.join('<hr>') +
          '</section><script>var cfg = window.siteConfig || { stats: "/static/stats.js" }; var s = document.createElement("script"); s.src = String(cfg.stats); document.body.appendChild(s);</script>',
      );
    },
    examples: [
      {
        label: 'Post a comment',
        method: 'POST',
        path: '/site/comments',
        body: '{"text":"<b>nice</b>"}',
      },
    ],
  });
}
