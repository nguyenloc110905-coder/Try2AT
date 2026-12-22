import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.post('/api/diagnostics/ping', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const host = String(req.body?.host ?? '').slice(0, 200);
    const files: Record<string, string> = {
      '/srv/diagnostics/notes.txt': 'Rotate the router token monthly.',
      '/srv/diagnostics/router.token': flagFor(ctx.secret, s.tenant),
    };
    // VULN(ch03-cmdi-simple): the host is interpolated into a shell command line.
    // The shell is simulated in memory: no process is ever started.
    const { out } = runShell('ping -c 1 ' + host, {
      files,
      cwd: '/srv/diagnostics',
      commands: {
        ping: (args) => {
          const target = args.at(-1) ?? '';
          return /^[a-z0-9.-]+$/i.test(target)
            ? { out: '64 bytes from ' + target + ': time=0.4 ms\n', code: 0 }
            : { out: 'ping: unknown host\n', code: 2 };
        },
      },
    });
    res.json({ output: out });
  });

  return registerWorkbench(router, ctx, {
    title: 'Network diagnostics',
    intro: 'Check that a branch router answers.',
    topicLabel: 'OS Command Injection',
    examples: [
      {
        label: 'Ping router',
        method: 'POST',
        path: '/api/diagnostics/ping',
        body: '{"host":"router.branch.local"}',
      },
    ],
  });
}
