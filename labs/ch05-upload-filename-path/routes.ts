import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { render } from '../../apps/lab-shop/kit/expr.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const normalize = (p: string) => {
    const out: string[] = [];
    for (const s of p.split('/')) {
      if (s === '..') out.pop();
      else if (s && s !== '.') out.push(s);
    }
    return '/' + out.join('/');
  };
  const state = k.store(() => ({
    files: { '/srv/app/mail/invoice.tpl': 'Invoice sent through {{ smtp.host }}' } as Record<
      string,
      string
    >,
  }));
  k.post('/api/upload', (c) => {
    const { files } = state(c);
    const filename = str(c.body.filename, 120);
    // VULN(ch05-upload-filename-path): the client file name may contain directories.
    const path = normalize('/srv/app/files/' + filename);
    if (
      !filename ||
      filename.startsWith('/') ||
      !path.startsWith('/srv/app/') ||
      Object.keys(files).length > 30
    )
      return c.res.status(400).json({ error: 'Invalid file name.' });
    files[path] = str(c.body.content, 1000);
    c.res.status(201).json({ storedAt: path });
  });
  k.get('/api/mail/preview', (c) => {
    try {
      c.res.type('text/plain').send(
        render(state(c).files['/srv/app/mail/invoice.tpl']!, {
          smtp: { host: 'mail.internal', password: c.flag },
        }),
      );
    } catch (err) {
      c.res.status(400).send((err as Error).message);
    }
  });
  return k.page({
    title: 'Attachments',
    intro:
      'POST /api/upload {filename, content}. GET /api/mail/preview renders mail/invoice.tpl with {{ smtp.host }} style placeholders.',
    topic: 'File Upload',
    examples: [
      {
        label: 'Upload attachment',
        method: 'POST',
        path: '/api/upload',
        body: '{"filename":"po.txt","content":"order 1"}',
      },
      { label: 'Preview invoice email', method: 'GET', path: '/api/mail/preview' },
    ],
  });
}
