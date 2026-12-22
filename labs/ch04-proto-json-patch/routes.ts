import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const realm = k.store(() => {
    const proto = Object.create(null) as Record<string, unknown>;
    const Card = { prototype: proto };
    (proto as Record<string, unknown>)['constructor' as string] = Card;
    return { proto, card: Object.create(proto) as Record<string, unknown> };
  });
  k.patch('/api/card', (c) => {
    const st = realm(c);
    const ops = Array.isArray(c.req.body) ? (c.req.body as unknown[]).slice(0, 10) : [];
    for (const op of ops) {
      if (!isObject(op) || op.op !== 'add') continue;
      const path = str(op.path, 100).split('/').slice(1, 5);
      if (path.includes('__proto__'))
        return c.res.status(400).json({ error: '__proto__ is not allowed in paths.' });
      let node: Record<string, unknown> = st.card;
      // VULN(ch04-proto-json-patch): inherited members such as constructor.prototype are followed.
      for (const part of path.slice(0, -1)) {
        let next = node[part];
        if (next === undefined)
          next = node[part] = Object.create(st.proto) as Record<string, unknown>;
        if (!isObject(next))
          return c.res.status(400).json({ error: 'Cannot descend into ' + part });
        node = next;
      }
      if (path.length && path.at(-1) !== 'constructor') node[path.at(-1)!] = op.value;
    }
    c.res.json({ card: Object.fromEntries(Object.entries(st.card)) });
  });
  k.get('/api/moderation', (c) => {
    const session = Object.create(realm(c).proto) as { moderator?: unknown };
    if (session.moderator !== true) return c.res.status(403).json({ error: 'Moderators only.' });
    c.res.json({ log: ['seal ' + c.flag] });
  });
  return k.page({
    title: 'Board cards',
    intro: 'PATCH /api/card [{op:"add", path:"/title", value:"x"}]; GET /api/moderation.',
    topic: 'Prototype Pollution',
    examples: [
      {
        label: 'Rename card',
        method: 'PATCH',
        path: '/api/card',
        body: '[{"op":"add","path":"/title","value":"Roadmap"}]',
      },
      { label: 'Moderation log', method: 'GET', path: '/api/moderation' },
    ],
  });
}
