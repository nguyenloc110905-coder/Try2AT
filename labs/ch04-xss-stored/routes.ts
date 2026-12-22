import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, form, cookie } from '../../apps/lab-shop/kit/client-lab.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Product reviews',
    intro: 'POST /site/reviews with name and text. Then ask the moderator to check the queue.',
    topic: 'Cross-site Scripting',
    init: () => ({ reviews: [{ name: 'Mai', text: 'Arrived quickly.' }] }),
    victimCookies: ({ flag }) => [cookie('queue_key', flag, { httpOnly: false })],
    victimOpens: '/moderate',
    site: (req, { state }) => {
      if (req.url.pathname === '/reviews' && req.method === 'POST') {
        const data = form(req);
        state.reviews.push({
          name: String(data.name ?? '').slice(0, 600),
          text: String(data.text ?? '').slice(0, 600),
        });
        if (state.reviews.length > 12) state.reviews.shift();
        return json({ queued: true }, 201);
      }
      if (req.url.pathname === '/moderate') {
        if (!req.cookies.queue_key) return { status: 403, body: 'Moderators only.' };
        // VULN(ch04-xss-stored): the moderation template encodes the review text but not the display name.
        return html(
          state.reviews
            .map((r) => '<article><h3>' + r.name + '</h3><p>' + escHtml(r.text) + '</p></article>')
            .join(''),
        );
      }
      return html(
        state.reviews
          .map(
            (r) =>
              '<article><h3>' + escHtml(r.name) + '</h3><p>' + escHtml(r.text) + '</p></article>',
          )
          .join(''),
      );
    },
    examples: [
      {
        label: 'Post a review',
        method: 'POST',
        path: '/site/reviews',
        body: '{"name":"Alex","text":"Nice mug"}',
      },
    ],
  });
}
