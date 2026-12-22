import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store((c) => ({
    files: { '/srv/app/.env': 'APP_KEY=' + c.flag } as Record<string, string>,
    n: 0,
  }));
  k.post('/api/images', (c) => {
    const st = state(c);
    const content = str(c.body.content, 1000);
    const suffix = str(c.body.suffix, 20).toLowerCase();
    if (!/^(GIF89a|GIF87a)/.test(content))
      return c.res.status(415).json({ error: 'Not a GIF image: signature missing.' });
    // VULN(ch05-upload-polyglot): the signature check is paired with a caller-chosen suffix.
    if (!/^[a-z.]{2,12}$/.test(suffix) || /(^|\.)(sh|bash)$/.test(suffix))
      return c.res.status(400).json({ error: 'Suffix not allowed.' });
    if (++st.n > 20) return c.res.status(429).json({ error: 'Too many uploads. Reset the lab.' });
    const name = 'img' + st.n + '.' + suffix;
    st.files['/srv/app/images/' + name] = content;
    c.res
      .status(201)
      .json({ url: 'images/' + name, hint: 'suffix handlers: .gif image, .cgi program' });
  });
  k.get('/images/:name', (c) => {
    const { files } = state(c);
    const path = '/srv/app/images/' + c.req.params.name;
    if (!Object.hasOwn(files, path)) return c.res.status(404).send('Not found.');
    if (path.endsWith('.cgi'))
      return c.res
        .type('text/plain')
        .send(runShell(files[path]!, { files: { ...files }, cwd: '/srv/app/images' }).out);
    c.res.type('image/gif').send(files[path]);
  });
  return k.page({
    title: 'Gallery',
    intro: 'POST /api/images {content, suffix}. The reply gives the download address.',
    topic: 'File Upload',
    examples: [
      {
        label: 'Upload image',
        method: 'POST',
        path: '/api/images',
        body: '{"content":"GIF89a....","suffix":"gif"}',
      },
    ],
  });
}
