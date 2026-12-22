import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/import', (c) => {
    let url: URL;
    try {
      url = new URL(str(c.body.url, 300));
    } catch {
      return c.res.status(400).json({ error: 'Invalid URL.' });
    }
    if (url.protocol !== 'https:' || url.hostname !== 'cdn.partner.example')
      return c.res.status(403).json({ error: 'Host not allowed.' });
    const hops: string[] = [];
    // VULN(ch03-ssrf-redirect): redirects are followed without re-checking the allowlist.
    for (let i = 0; i < 4; i++) {
      hops.push(url.href);
      if (url.hostname === 'cdn.partner.example') {
        if (url.pathname === '/r') {
          url = new URL(url.searchParams.get('to') ?? '/', url);
          continue;
        }
        if (url.pathname === '/logo.png') return c.res.json({ hops, body: 'PNG' });
        return c.res.json({ hops, body: 'Not found. Moved assets are reached through /r?to=' });
      }
      if (url.hostname === 'metadata.internal')
        return c.res.json({
          hops,
          body: url.pathname === '/v1/secret' ? c.flag : 'paths: /v1/secret',
        });
      return c.res.json({ hops, body: 'Unreachable.' });
    }
    c.res.status(508).json({ error: 'Too many redirects.' });
  });
  return k.page({
    title: 'Image importer',
    intro: 'POST /api/import {url}. Only https://cdn.partner.example is accepted.',
    topic: 'SSRF',
    examples: [
      {
        label: 'Import',
        method: 'POST',
        path: '/api/import',
        body: '{"url":"https://cdn.partner.example/logo.png"}',
      },
    ],
  });
}
