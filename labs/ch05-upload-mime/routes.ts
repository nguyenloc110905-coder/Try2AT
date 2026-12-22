import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store((c) => ({
    files: { '/srv/app/.env': 'APP_KEY=' + c.flag } as Record<string, string>,
  }));
  k.post('/api/upload', (c) => {
    const { files } = state(c);
    const filename = str(c.body.filename, 60);
    if (!/^[\w.-]+$/.test(filename) || Object.keys(files).length > 30)
      return c.res.status(400).json({ error: 'Invalid file name.' });
    // VULN(ch05-upload-mime): only the client-declared content type is checked.
    if (!/^image\/(png|jpeg|gif)$/.test(str(c.body.contentType, 60)))
      return c.res.status(415).json({ error: 'Images only.' });
    files['/srv/app/uploads/' + filename] = str(c.body.content, 1000);
    c.res.status(201).json({ url: 'uploads/' + filename });
  });
  k.get('/uploads/:name', (c) => {
    const { files } = state(c);
    const path = '/srv/app/uploads/' + c.req.params.name;
    if (!Object.hasOwn(files, path)) return c.res.status(404).send('Not found.');
    if (path.endsWith('.sh'))
      return c.res
        .type('text/plain')
        .send(runShell(files[path]!, { files: { ...files }, cwd: '/srv/app/uploads' }).out);
    c.res.type(path.endsWith('.png') ? 'image/png' : 'application/octet-stream').send(files[path]);
  });
  return k.page({
    title: 'Avatar upload',
    intro:
      'POST /api/upload {filename, contentType, content}. Files are served from /uploads/<name>.',
    topic: 'File Upload',
    examples: [
      {
        label: 'Upload picture',
        method: 'POST',
        path: '/api/upload',
        body: '{"filename":"me.png","contentType":"image/png","content":"PNG..."}',
      },
      { label: 'Open upload', method: 'GET', path: '/uploads/me.png' },
    ],
  });
}
