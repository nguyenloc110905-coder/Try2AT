import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';
import { createHmac } from 'node:crypto';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const PUBLIC: Record<string, string> = {
    '/srv/public/robots.txt': 'User-agent: *\nDisallow: /api/\n',
    '/srv/public/theme.css': 'body{margin:0;font-family:system-ui}',
  };
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const sign = (data: string, key: string) =>
    createHmac('sha256', key).update(data).digest('base64url');
  const parse = (part: string): Record<string, unknown> => {
    try {
      const v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;
      return isObject(v) ? v : {};
    } catch {
      return {};
    }
  };
  const resolve = (kid: string) => {
    const out: string[] = [];
    for (const seg of ('/srv/keys/' + kid).split('/')) {
      if (seg === '..') out.pop();
      else if (seg && seg !== '.') out.push(seg);
    }
    return '/' + out.join('/');
  };
  k.post('/api/token', (c) => {
    const head = b64({ alg: 'HS256', typ: 'JWT', kid: 'primary.key' });
    const payload = b64({ sub: 'alice', role: 'member' });
    c.res.json({
      token: head + '.' + payload + '.' + sign(head + '.' + payload, c.secret('jwt', 64)),
    });
  });
  k.get('/public/:name', (c) => {
    const file = PUBLIC['/srv/public/' + c.req.params.name];
    if (!file) return c.res.status(404).send('Not found');
    c.res.type('text/plain').send(file);
  });
  k.get('/api/admin/ledger', (c) => {
    const [head = '', payload = '', signature = ''] = c
      .header('authorization')
      .replace(/^Bearer /, '')
      .split('.');
    const header = parse(head);
    if (header.alg !== 'HS256') return c.res.status(401).json({ error: 'Only HS256 is accepted.' });
    // VULN(ch02-jwt-kid-lookup): kid is joined into a filesystem path.
    const path = resolve(str(header.kid, 200));
    const key = path === '/srv/keys/primary.key' ? c.secret('jwt', 64) : PUBLIC[path];
    if (!key) return c.res.status(401).json({ error: 'Unknown key: ' + path });
    if (signature !== sign(head + '.' + payload, key))
      return c.res.status(401).json({ error: 'Invalid signature.' });
    if (parse(payload).role !== 'admin')
      return c.res.status(403).json({ error: 'Administrator role required.' });
    c.res.json({ ledgerSeal: c.flag });
  });
  return k.page({
    title: 'Ledger API',
    intro: 'POST /api/token, then GET /api/admin/ledger. Public assets are under /public/.',
    topic: 'JSON Web Tokens',
    examples: [
      { label: 'Get token', method: 'POST', path: '/api/token', body: '{}' },
      { label: 'Public file', method: 'GET', path: '/public/robots.txt' },
      {
        label: 'Admin ledger',
        method: 'GET',
        path: '/api/admin/ledger',
        headers: { Authorization: 'Bearer PASTE' },
      },
    ],
  });
}
