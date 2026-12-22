import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/resolve', (c) => {
    const host = str(c.body.host, 120);
    // VULN(ch03-cmdi-filter-bypass): a blocklist of characters and words in front of a shell.
    if (/[ \t/]|cat|head|tail|grep|rev|cut|base64|flag|key/i.test(host))
      return c.res.status(400).json({ error: 'Blocked by the input filter.' });
    const files: Record<string, string> = {
      '/srv/dns/zones.txt': 'example.com',
      '/srv/master.key': c.flag,
    };
    const { out } = runShell('resolve ' + host, {
      files,
      cwd: '/srv/dns',
      commands: { resolve: (args) => ({ out: (args[0] ?? '') + ' -> 203.0.113.7\n', code: 0 }) },
    });
    c.res.json({ out });
  });
  return k.page({
    title: 'DNS helper',
    intro: 'POST /api/resolve {host} runs: resolve HOST',
    topic: 'OS Command Injection',
    examples: [
      { label: 'Resolve', method: 'POST', path: '/api/resolve', body: '{"host":"example.com"}' },
    ],
  });
}
