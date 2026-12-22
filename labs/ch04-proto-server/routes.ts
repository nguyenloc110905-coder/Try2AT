import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';
import { runShell } from '../../apps/lab-shop/kit/shell.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const realm = k.store(() => {
    const proto = Object.create(null) as Record<string, unknown>;
    return { proto, settings: Object.create(proto) as Record<string, unknown> };
  });
  k.post('/api/settings', (c) => {
    const st = realm(c);
    const merge = (
      target: Record<string, unknown>,
      source: Record<string, unknown>,
      depth: number,
    ) => {
      for (const key of Object.keys(source).slice(0, 10)) {
        const value = source[key];
        // VULN(ch04-proto-server): recursive merge follows "__proto__".
        const slot = key === '__proto__' ? st.proto : target[key];
        if (isObject(value) && depth < 3) {
          const next = isObject(slot)
            ? slot
            : (target[key] = Object.create(st.proto) as Record<string, unknown>);
          merge(next as Record<string, unknown>, value, depth + 1);
        } else if (key !== '__proto__')
          target[key] = typeof value === 'string' ? value.slice(0, 60) : value;
      }
    };
    merge(st.settings, c.body, 0);
    c.res.json({ saved: true });
  });
  k.post('/api/reports/run', (c) => {
    const name = str(c.body.name, 80);
    const options = Object.create(realm(c).proto) as { cwd?: string; shell?: unknown };
    options.cwd = '/srv/reports';
    const files: Record<string, string> = { '/srv/reports/weekly.txt': 'ok' };
    const env = { REPORT_TOKEN: c.flag };
    const launch = {
      command: 'render',
      args: [name],
      cwd: options.cwd,
      shell: Boolean(options.shell),
    };
    const commands = {
      render: (args: string[]) => ({ out: 'rendered ' + args.join(' ') + '\n', code: 0 }),
    };
    // Without a shell the name stays one literal argument.
    const output = options.shell
      ? runShell('render ' + name, { files, env, cwd: options.cwd, commands }).out
      : commands.render([name]).out;
    c.res.json({ launch, output });
  });
  return k.page({
    title: 'Report worker',
    intro: 'POST /api/settings merges JSON; POST /api/reports/run {name} launches the job.',
    topic: 'Prototype Pollution',
    examples: [
      { label: 'Save settings', method: 'POST', path: '/api/settings', body: '{"locale":"en"}' },
      { label: 'Run report', method: 'POST', path: '/api/reports/run', body: '{"name":"weekly"}' },
    ],
  });
}
