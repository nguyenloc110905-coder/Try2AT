import { createHmac } from 'node:crypto';
import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    files: new Map<string, { owner: string; content: string }>([
      ['vault7', { owner: 'admin', content: '' }],
    ]),
  }));
  const sign = (c: { secret: (l: string) => string }, name: string, expires: string) =>
    // VULN(ch02-share-signature): no separator, so (name, expires) pairs are interchangeable.
    createHmac('sha256', c.secret('share-key'))
      .update(name + expires)
      .digest('hex');
  k.get('/api/files', (c) =>
    c.res.json([...state(c).files].map(([name, f]) => ({ name, owner: f.owner }))),
  );
  k.post('/api/files', (c) => {
    const s = state(c);
    const name = String(c.body.name ?? '');
    if (!/^[a-z0-9]{1,20}$/.test(name))
      return c.res.status(400).json({ error: 'Names are 1 to 20 lower case letters or digits.' });
    if (s.files.has(name)) return c.res.status(409).json({ error: 'That name is taken.' });
    if (s.files.size > 50) return c.res.status(429).json({ error: 'Drive full.' });
    s.files.set(name, { owner: 'you', content: String(c.body.content ?? '').slice(0, 200) });
    c.res.status(201).json({ name });
  });
  k.post('/api/share', (c) => {
    const name = String(c.body.name ?? '');
    const expires = String(c.body.expires ?? '');
    if (state(c).files.get(name)?.owner !== 'you')
      return c.res.status(403).json({ error: 'You can share only your own files.' });
    if (!/^[1-9]\d{9,13}$/.test(expires) || Number(expires) <= Date.now() / 1000)
      return c.res.status(400).json({ error: 'expires is a future Unix time in seconds.' });
    c.res.json({ name, expires, sig: sign(c, name, expires) });
  });
  k.get('/api/download', (c) => {
    const { name = '', expires = '', sig = '' } = c.query;
    if (!/^\d+$/.test(expires) || sig !== sign(c, name, expires))
      return c.res.status(403).json({ error: 'Bad signature.' });
    if (Number(expires) <= Date.now() / 1000)
      return c.res.status(410).json({ error: 'Link expired.' });
    const file = state(c).files.get(name);
    if (!file) return c.res.status(404).json({ error: 'No such file.' });
    c.res.json({ name, content: name === 'vault7' ? c.flag : file.content });
  });
  return k.page({
    title: 'Once signed, where does one field end?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'cryptography',
    examples: [
      { label: 'Files', method: 'GET', path: '/api/files' },
      {
        label: 'Upload',
        method: 'POST',
        path: '/api/files',
        body: '{"name":"notes","content":"hello"}',
      },
      {
        label: 'Share',
        method: 'POST',
        path: '/api/share',
        body: '{"name":"notes","expires":"2000000000"}',
      },
      {
        label: 'Download',
        method: 'GET',
        path: '/api/download?name=notes&expires=2000000000&sig=',
      },
    ],
  });
}
