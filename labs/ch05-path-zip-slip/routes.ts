import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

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
  const state = k.store((c) => ({
    files: {
      '/srv/app/secrets/signing.key': c.flag,
      '/srv/app/hooks/backup.hook': 'echo backup ok',
    } as Record<string, string>,
  }));
  k.post('/api/themes', (c) => {
    const entries = Array.isArray(c.body.entries) ? c.body.entries.slice(0, 10) : [];
    const { files } = state(c);
    const written: string[] = [];
    for (const entry of entries) {
      if (!isObject(entry)) continue;
      const name = str(entry.name, 200);
      if (name.startsWith('/'))
        return c.res.status(400).json({ error: 'Absolute entry names are rejected.' });
      // VULN(ch05-path-zip-slip): entry names may climb out of the theme folder.
      const path = normalize('/srv/app/themes/mine/' + name);
      if (
        !path.startsWith('/srv/app/') ||
        path.startsWith('/srv/app/secrets') ||
        Object.keys(files).length > 40
      )
        return c.res.status(400).json({ error: 'Entry rejected: ' + path });
      files[path] = str(entry.content, 500);
      written.push(path);
    }
    c.res.status(201).json({ written });
  });
  k.post('/api/jobs/run', (c) => {
    const { files } = state(c);
    const ran = Object.keys(files)
      .filter((f) => /^\/srv\/app\/hooks\/[^/]+\.hook$/.test(f))
      .map((hook) => ({
        hook,
        exit: runShell(files[hook]!, { files, cwd: '/srv/app/hooks' }).code,
      }));
    c.res.json({ ran });
  });
  k.get('/api/themes/file', (c) => {
    const { files } = state(c);
    const name = str(c.query.name, 100);
    const path = '/srv/app/themes/mine/' + name;
    if (name.includes('/') || name.includes('..') || !Object.hasOwn(files, path))
      return c.res.status(404).send('Not found.');
    c.res.type('text/plain').send(files[path]);
  });
  return k.page({
    title: 'Theme installer',
    intro:
      'POST /api/themes {entries:[{name,content}]}. POST /api/jobs/run. GET /api/themes/file?name= reads from your theme folder.',
    topic: 'Path Traversal',
    examples: [
      {
        label: 'Install theme',
        method: 'POST',
        path: '/api/themes',
        body: '{"entries":[{"name":"style.css","content":"body{}"}]}',
      },
      { label: 'Run nightly job', method: 'POST', path: '/api/jobs/run', body: '{}' },
      { label: 'Read theme file', method: 'GET', path: '/api/themes/file?name=style.css' },
    ],
  });
}
