import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { clientLab, html, json, cookie } from '../../apps/lab-shop/kit/client-lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  return clientLab(router, ctx, {
    title: 'Chat over WebSocket',
    intro: 'Handshake: GET /site/ws. Frames: POST /site/ws with header X-Socket-Id.',
    topic: 'WebSockets',
    init: () => ({}),
    victimCookies: ({ secret }) => [cookie('sid', secret('victim-sid'), { sameSite: 'none' })],
    learnerCookies: ({ secret }) => [cookie('sid', secret('learner-sid'), { sameSite: 'none' })],
    victimOpens: 'exploit',
    site: (req, { secret, flag }) => {
      if (req.url.pathname !== '/ws') return html('<p>Chat</p>');
      if (req.method === 'GET') {
        const who =
          req.cookies.sid === secret('victim-sid')
            ? 'victim'
            : req.cookies.sid === secret('learner-sid')
              ? 'you'
              : null;
        // VULN(ch04-ws-cswsh): the Origin of the handshake is never checked.
        if (!who) return json({ error: 'Sign in.' }, 401);
        return json({ id: secret('socket-' + who, 16), frames: [{ type: 'welcome' }] });
      }
      const id = req.headers['x-socket-id'];
      const text =
        id === secret('socket-victim', 16)
          ? flag
          : id === secret('socket-you', 16)
            ? 'your earlier messages'
            : null;
      if (!text) return json({ error: 'No such connection.' }, 404);
      return json({
        frames: req.body.includes('history') ? [{ type: 'history', text }] : [{ type: 'ack' }],
      });
    },
    examples: [
      {
        label: 'Handshake',
        method: 'GET',
        path: '/site/ws',
        headers: { Origin: 'https://example.test' },
      },
      {
        label: 'History frame',
        method: 'POST',
        path: '/site/ws',
        headers: { 'X-Socket-Id': 'PASTE' },
        body: '{"type":"history"}',
      },
    ],
  });
}
