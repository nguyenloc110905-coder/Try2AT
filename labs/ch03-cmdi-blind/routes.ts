import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { netCommands } from '../../apps/lab-shop/kit/echo.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const echo = k.echo();
  const state = k.store((c) => ({
    files: {
      '/srv/app/private/backup.key': c.flag,
      '/srv/app/backups/monday.tar': 'data',
    } as Record<string, string>,
  }));
  k.post('/api/check', (c) => {
    // VULN(ch03-cmdi-blind): the label is pasted into a shell line. The job runs on a copy of
    // the files and its result is never reported back.
    runShell('test -f /srv/app/backups/' + str(c.body.label, 200) + '.tar', {
      files: { ...state(c).files },
      cwd: '/srv/app',
      commands: netCommands(echo(c)),
    });
    c.res.status(202).json({ status: 'queued' });
  });
  return k.page({
    title: 'Backup checker',
    intro: 'POST /api/check {label} queues a check. Your Echo address: GET /__echo.',
    topic: 'OS Command Injection',
    examples: [
      { label: 'Check backup', method: 'POST', path: '/api/check', body: '{"label":"monday"}' },
      { label: 'Echo listener', method: 'GET', path: '/__echo' },
    ],
  });
}
