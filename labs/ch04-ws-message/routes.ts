import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { socketLab } from '../../apps/lab-shop/kit/socket.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/api/about', (c) => c.res.json({ tip: 'The chat lives in the WebSocket tab.' }));
  const sock = socketLab(k, router, ctx, {
    title: 'Support chat',
    intro: 'Open the connection, then send frames.',
    topic: 'WebSockets',
    examples: [{ label: 'Say hello', frame: { type: 'say', text: 'hello' } }],
    open: () => ({
      session: { role: 'customer' },
      hello: [
        { type: 'say', from: 'mai', role: 'staff', text: '/voucher' },
        { type: 'say', from: 'system', text: 'Voucher sent to the customer.' },
      ],
    }),
    message: (c, session, f) => {
      if (f.type !== 'say') return [{ type: 'error', text: 'Unknown frame type.' }];
      // VULN(ch04-ws-message): a role inside the frame overrides the connection's role.
      const role = str(f.role) || session.role;
      if (str(f.text) === '/voucher')
        return role === 'staff'
          ? [{ type: 'say', from: 'system', text: 'Voucher: ' + c.flag }]
          : [{ type: 'error', text: 'Only staff can issue vouchers.' }];
      return [{ type: 'say', from: 'mai', role: 'staff', text: 'We will be right with you.' }];
    },
  });
  const bench = k.page({
    title: 'Support chat',
    intro: 'Open the connection, then send frames.',
    topic: 'WebSockets',
    examples: [{ label: 'About', method: 'GET', path: '/api/about' }],
  });
  return { ...sock, extraNav: [...sock.extraNav, ...bench.extraNav] };
}
