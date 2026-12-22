import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store((c) => ({
    files: {
      '/srv/app/private/backup.key': c.flag,
      '/srv/app/public/readme.txt': 'Public downloads.',
      '/srv/app/backups/monday.tar': 'data',
    } as Record<string, string>,
  }));
  k.post('/api/check', (c) => {
    const { files } = state(c);
    // VULN(ch03-cmdi-blind): the label is pasted into a shell line.
    const { code } = runShell('test -f /srv/app/backups/' + str(c.body.label, 200) + '.tar', {
      files,
      cwd: '/srv/app',
    });
    c.res.json({ ok: code === 0 });
  });
  k.get('/public/:name', (c) => {
    const { files } = state(c);
    const path = '/srv/app/public/' + c.req.params.name;
    if (!Object.hasOwn(files, path)) return c.res.status(404).send('Not found.');
    c.res.type('text/plain').send(files[path]);
  });
  return k.page({
    title: 'Backup checker',
    intro: 'POST /api/check {label}. Public files: GET /public/<name>.',
    topic: 'OS Command Injection',
    examples: [
      { label: 'Check backup', method: 'POST', path: '/api/check', body: '{"label":"monday"}' },
      { label: 'Public file', method: 'GET', path: '/public/readme.txt' },
    ],
  });
}
