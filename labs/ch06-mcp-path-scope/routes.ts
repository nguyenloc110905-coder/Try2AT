import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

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
  k.post('/mcp', (c) => {
    const files: Record<string, string> = {
      '/srv/ws/dev/README.md': 'Your workspace.',
      '/srv/ws/dev/build.log': 'ok\nartifact copied by release job from ../dev-release/\nok',
      '/srv/ws/dev-release/deploy.key': c.flag,
      '/srv/ws/dev-release/README.md': 'Release jobs only.',
    };
    const params = isObject(c.body.params) ? c.body.params : {};
    const args = isObject(params.arguments) ? params.arguments : {};
    const reply = (text: string, isError = false) =>
      c.res.json({
        jsonrpc: '2.0',
        id: c.body.id ?? 1,
        result: { isError, content: [{ type: 'text', text }] },
      });
    if (c.body.method === 'tools/list')
      return c.res.json({ result: { tools: [{ name: 'read_file' }, { name: 'search_log' }] } });
    if (params.name === 'search_log')
      return reply(
        files['/srv/ws/dev/build.log']!.split('\n')
          .filter((l) => l.includes(str(args.text)))
          .join('\n'),
      );
    if (params.name !== 'read_file') return reply('Unknown tool.', true);
    const path = normalize('/srv/ws/dev/' + str(args.path));
    // VULN(ch06-mcp-path-scope): "/srv/ws/dev-release" also starts with "/srv/ws/dev".
    if (!path.startsWith('/srv/ws/dev')) return reply('Outside your workspace.', true);
    reply(
      Object.hasOwn(files, path) ? files[path]! : 'No such file: ' + path,
      !Object.hasOwn(files, path),
    );
  });
  return k.page({
    title: 'MCP file tool',
    intro:
      'POST /mcp with method tools/call, params {name: "read_file" | "search_log", arguments}.',
    topic: 'MCP Security',
    examples: [
      {
        label: 'Read README',
        method: 'POST',
        path: '/mcp',
        body: '{"method":"tools/call","params":{"name":"read_file","arguments":{"path":"README.md"}}}',
      },
      {
        label: 'Search build log',
        method: 'POST',
        path: '/mcp',
        body: '{"method":"tools/call","params":{"name":"search_log","arguments":{"text":""}}}',
      },
    ],
  });
}
