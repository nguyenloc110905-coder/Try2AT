import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/api/logs', (c) => {
    const term = str(c.query.term, 100);
    if (!term || /[;&|`$<>(){}\n\\'"*?]/.test(term))
      return c.res.status(400).json({ error: 'Forbidden characters.' });
    const files: Record<string, string> = {
      '/srv/logs/app.log': 'boot ok\nerror: disk slow\n',
      '/srv/logs/ops.key': 'ops key: ' + c.flag + '\n',
    };
    // VULN(ch03-cmdi-argument-flag): a leading dash turns the search term into an option.
    const { out } = runShell('logsearch ' + term + ' app.log', {
      files,
      cwd: '/srv/logs',
      commands: {
        logsearch: (args, io) => {
          const operands = args.filter((a) => !a.startsWith('--'));
          const options = args.filter((a) => a.startsWith('--'));
          const bad = options.find((o) => !/^--(ignore-case|count|all-files)$/.test(o));
          if (bad)
            return {
              out:
                'logsearch: unknown option ' +
                bad +
                '\noptions: --ignore-case --count --all-files\n',
              code: 2,
            };
          const file = operands.pop()!;
          const needle = operands[0] ?? '';
          const targets = options.includes('--all-files')
            ? Object.keys(io.files)
            : [io.resolve(file)];
          const hits = targets.flatMap((t) =>
            io.files[t]!.split('\n').filter((l) => l && l.includes(needle)),
          );
          return {
            out: (options.includes('--count') ? String(hits.length) : hits.join('\n')) + '\n',
            code: hits.length ? 0 : 1,
          };
        },
      },
    });
    c.res.type('text/plain').send(out);
  });
  return k.page({
    title: 'Log search',
    intro: 'GET /api/logs?term=error runs: logsearch TERM app.log',
    topic: 'OS Command Injection',
    examples: [{ label: 'Search', method: 'GET', path: '/api/logs?term=error' }],
  });
}
