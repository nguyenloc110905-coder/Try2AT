import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { socketLab } from '../../apps/lab-shop/kit/socket.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/api/about', (c) => c.res.json({ tip: 'Rooms live in the WebSocket tab.' }));
  const sock = socketLab(k, router, ctx, {
    title: 'Support rooms',
    intro: 'Frames: join {room}, history {room}, say {text}.',
    topic: 'WebSockets',
    examples: [
      { label: 'My history', frame: { type: 'history', room: 'r-1042' } },
      { label: 'Join a room', frame: { type: 'join', room: 'r-1042' } },
    ],
    open: () => ({
      session: { room: 'r-1042' },
      hello: [
        { type: 'joined', room: 'r-1042' },
        { type: 'presence', text: 'agent moved from room r-1007 (finance) to yours' },
      ],
    }),
    message: (c, session, f) => {
      const room = str(f.room, 20) || session.room;
      if (f.type === 'join')
        return room === session.room
          ? [{ type: 'joined', room }]
          : [{ type: 'error', text: 'You are not a member of ' + room }];
      // VULN(ch04-ws-room-idor): history does not check membership.
      if (f.type === 'history') {
        if (room === 'r-1007')
          return [{ type: 'history', room, messages: ['Payout passphrase for today: ' + c.flag] }];
        return [
          { type: 'history', room, messages: room === session.room ? ['How can we help?'] : [] },
        ];
      }
      return [{ type: 'ack' }];
    },
  });
  const bench = k.page({
    title: 'Support rooms',
    intro: 'Frames: join {room}, history {room}, say {text}.',
    topic: 'WebSockets',
    examples: [{ label: 'About', method: 'GET', path: '/api/about' }],
  });
  return { ...sock, extraNav: [...sock.extraNav, ...bench.extraNav] };
}
