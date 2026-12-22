import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store((c) => ({
    files: { '/srv/app/.env': 'APP_KEY=' + c.flag } as Record<string, string>,
  }));
  k.get('/server-info', (c) =>
    c.res
      .type('text/plain')
      .send('handlers:\n  .sh   -> shell\n  .bash -> shell\n  .cgi  -> shell\n'),
  );
  k.post('/api/upload', (c) => {
    const { files } = state(c);
    const filename = str(c.body.filename, 60);
    if (!/^[\w.-]+$/.test(filename) || Object.keys(files).length > 30)
      return c.res.status(400).json({ error: 'Invalid file name.' });
    // VULN(ch05-upload-extension): the blocklist misses .bash and .cgi.
    if (/\.sh$/i.test(filename))
      return c.res.status(415).json({ error: 'Shell scripts are not allowed.' });
    files['/srv/app/uploads/' + filename] = str(c.body.content, 1000);
    c.res.status(201).json({ url: 'uploads/' + filename });
  });
  k.get('/uploads/:name', (c) => {
    const { files } = state(c);
    const path = '/srv/app/uploads/' + c.req.params.name;
    if (!Object.hasOwn(files, path)) return c.res.status(404).send('Not found.');
    const body = /\.(sh|bash|cgi)$/i.test(path)
      ? runShell(files[path]!, { files: { ...files }, cwd: '/srv/app/uploads' }).out
      : files[path]!;
    c.res.type('text/plain').send(body);
  });
  return k.page({
    title: 'Document portal',
    intro: 'POST /api/upload {filename, content}; GET /uploads/<name>; GET /server-info.',
    topic: 'File Upload',
    examples: [
      { label: 'Server info', method: 'GET', path: '/server-info' },
      {
        label: 'Upload document',
        method: 'POST',
        path: '/api/upload',
        body: '{"filename":"note.txt","content":"hello"}',
      },
      { label: 'Open upload', method: 'GET', path: '/uploads/note.txt' },
    ],
  });
}
