import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/preview', (c) => {
    let url: URL;
    try {
      url = new URL(str(c.body.url, 300));
    } catch {
      return c.res.status(400).json({ error: 'Invalid URL.' });
    }
    // VULN(ch03-ssrf-localhost): no restriction on where the server connects.
    if (url.protocol !== 'http:' && url.protocol !== 'https:')
      return c.res.status(400).json({ error: 'http(s) only.' });
    if (url.hostname === 'news.example')
      return c.res.json({ status: 200, body: 'Today: nothing happened.' });
    if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.port === '8080') {
      if (url.pathname === '/backup')
        return c.res.json({ status: 200, body: 'backup phrase: ' + c.flag });
      return c.res.json({
        status: 200,
        body: '<h1>Internal admin</h1><a href="/backup">Download backup phrase</a>',
      });
    }
    c.res.json({ status: 0, body: 'Connection refused to ' + url.host });
  });
  return k.page({
    title: 'Link preview',
    intro: 'POST /api/preview {url}',
    topic: 'SSRF',
    examples: [
      {
        label: 'Preview link',
        method: 'POST',
        path: '/api/preview',
        body: '{"url":"http://news.example/today"}',
      },
    ],
  });
}
