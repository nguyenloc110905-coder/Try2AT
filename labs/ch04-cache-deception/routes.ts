import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ cache: new Map<string, string>() }));
  const resolve = (raw: string) => {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return raw;
    }
    const out: string[] = [];
    for (const s of decoded.split('/')) {
      if (s === '..') out.pop();
      else if (s && s !== '.') out.push(s);
    }
    return '/' + out.join('/');
  };
  const serve = (c: Call, path: string, member: boolean) => {
    const st = state(c);
    const hit = st.cache.get(path);
    if (hit !== undefined) return { status: 200, body: hit, cache: 'HIT' };
    const app = resolve(path);
    const body =
      app === '/app/account'
        ? JSON.stringify(member ? { apiKey: c.flag } : { apiKey: 'your-key' })
        : app === '/app/static/site.css'
          ? 'body{margin:0}'
          : null;
    if (body === null) return { status: 404, body: 'Not found: ' + app, cache: 'MISS' };
    // VULN(ch04-cache-deception): the cache rule looks at the raw path, the origin at the resolved one.
    if (path.startsWith('/app/static/') && st.cache.size < 20) st.cache.set(path, body);
    return { status: 200, body, cache: 'MISS' };
  };
  k.get('/app/*', (c) => {
    const r = serve(c, c.req.originalUrl.slice(c.req.baseUrl.length).split('?')[0]!, false);
    c.res.status(r.status).set('X-Cache', r.cache).type('text/plain').send(r.body);
  });
  k.post('/api/send-link', (c) => {
    const path = str(c.body.path, 200);
    if (!path.startsWith('/app/'))
      return c.res.status(400).json({ error: 'Send a path starting with /app/' });
    serve(c, path.split('?')[0]!, true);
    c.res.json({ opened: path });
  });
  return k.page({
    title: 'Members CDN',
    intro:
      'GET /app/account (your key). Static files live under /app/static/. POST /api/send-link {path}.',
    topic: 'Web Cache',
    examples: [
      { label: 'My account', method: 'GET', path: '/app/account' },
      { label: 'Static file', method: 'GET', path: '/app/static/site.css' },
      {
        label: 'Send link to member',
        method: 'POST',
        path: '/api/send-link',
        body: '{"path":"/app/account"}',
      },
    ],
  });
}
