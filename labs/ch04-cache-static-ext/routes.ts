import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ cache: new Map<string, string>() }));
  const serve = (c: Call, path: string, member: boolean) => {
    const st = state(c);
    const hit = st.cache.get(path);
    if (hit !== undefined) return { status: 200, body: hit, cache: 'HIT' };
    // The application router matches the first segment after /app/.
    if (path.split('/')[2] !== 'account') return { status: 404, body: 'Not found', cache: 'MISS' };
    const body = JSON.stringify(
      member ? { name: 'member', apiKey: c.flag } : { name: 'you', apiKey: 'your-key' },
    );
    // VULN(ch04-cache-static-ext): cacheability is decided by the path suffix alone.
    if (/\.(css|js)$/.test(path) && st.cache.size < 20) st.cache.set(path, body);
    return { status: 200, body, cache: 'MISS' };
  };
  k.get('/app/*', (c) => {
    const r = serve(c, c.req.path, false);
    c.res.status(r.status).set('X-Cache', r.cache).type('text/plain').send(r.body);
  });
  k.post('/api/send-link', (c) => {
    const path = str(c.body.path, 200);
    if (!path.startsWith('/app/'))
      return c.res.status(400).json({ error: 'Send a path starting with /app/' });
    serve(c, path, true);
    c.res.json({ opened: path });
  });
  return k.page({
    title: 'Members CDN',
    intro:
      'GET /app/account (your key). POST /api/send-link {path} asks the member to open a path.',
    topic: 'Web Cache',
    examples: [
      { label: 'My account', method: 'GET', path: '/app/account' },
      {
        label: 'Send link to member',
        method: 'POST',
        path: '/api/send-link',
        body: '{"path":"/app/account"}',
      },
    ],
  });
}
