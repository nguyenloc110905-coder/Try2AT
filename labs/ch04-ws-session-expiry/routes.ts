import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { socketLab } from '../../apps/lab-shop/kit/socket.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  type Member = { subs: Set<string>; inbox: unknown[] };
  const team = k.store(() => ({ offboarded: false, members: [] as Member[] }));
  k.post('/api/offboard', (c) => {
    const t = team(c);
    t.offboarded = true;
    // VULN(ch04-ws-session-expiry): cleanup matches the exact name and delivery never re-checks.
    for (const m of t.members) m.subs.delete('ops');
    c.res.json({ offboarded: true, removedSubscriptions: ['ops'] });
  });
  k.post('/api/rotate', (c) => {
    const t = team(c);
    if (!t.offboarded)
      return c.res
        .status(409)
        .json({ error: 'The team rotates the token only after you have left.' });
    for (const m of t.members)
      if ([...m.subs].some((s) => s.toLowerCase() === 'ops'))
        m.inbox.push({
          type: 'announcement',
          channel: 'ops',
          text: 'New deployment token: ' + c.flag,
        });
    c.res.json({ announced: true });
  });
  const sock = socketLab(k, router, ctx, {
    title: 'Team events',
    intro:
      'Frames: subscribe {channel}, unsubscribe {channel}, poll. Workbench: offboard yourself, then let the team rotate the token.',
    topic: 'WebSockets',
    examples: [
      { label: 'Subscribe ops', frame: { type: 'subscribe', channel: 'ops' } },
      { label: 'Poll', frame: { type: 'poll' } },
    ],
    open: (c) => {
      const t = team(c);
      if (t.offboarded) return null;
      const member: Member = { subs: new Set(), inbox: [] };
      t.members = [...t.members, member].slice(-10);
      return { session: member, hello: [{ type: 'welcome', channels: ['ops', 'social'] }] };
    },
    message: (c, session, f) => {
      const channel = str(f.channel, 20);
      if (f.type === 'subscribe') {
        if (team(c).offboarded) return [{ type: 'error', text: 'You no longer have access.' }];
        if (!['ops', 'social'].includes(channel.toLowerCase()))
          return [{ type: 'error', text: 'Unknown channel.' }];
        if (session.subs.size < 5) session.subs.add(channel);
        return [{ type: 'subscribed', channel }];
      }
      if (f.type === 'unsubscribe') {
        session.subs.delete(channel);
        return [{ type: 'unsubscribed', channel }];
      }
      return session.inbox.splice(0).concat({ type: 'pong' });
    },
  });
  const bench = k.page({
    title: 'Team events',
    intro:
      'Frames: subscribe {channel}, unsubscribe {channel}, poll. Workbench: offboard yourself, then let the team rotate the token.',
    topic: 'WebSockets',
    examples: [
      { label: '1. Offboard me', method: 'POST', path: '/api/offboard', body: '{}' },
      { label: '2. Team rotates the token', method: 'POST', path: '/api/rotate', body: '{}' },
    ],
  });
  return { ...sock, extraNav: [...sock.extraNav, ...bench.extraNav] };
}
