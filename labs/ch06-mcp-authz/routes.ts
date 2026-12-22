import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/mcp', (c) => {
    const docs: Record<string, string> = {
      'doc://web/roadmap': 'Ship the new cart.',
      'doc://web/oncall': 'Friday: you.',
      'doc://finance/roadmap': 'Signing phrase: ' + c.flag,
    };
    const reply = (result: unknown) => c.res.json({ jsonrpc: '2.0', id: c.body.id ?? 1, result });
    const fail = (message: string) =>
      c.res.json({ jsonrpc: '2.0', id: c.body.id ?? 1, error: { code: -32602, message } });
    const params = isObject(c.body.params) ? c.body.params : {};
    if (c.body.method === 'resources/list')
      return reply({
        resources: Object.keys(docs)
          .filter((u) => u.startsWith('doc://web/'))
          .map((uri) => ({ uri })),
      });
    if (c.body.method === 'resources/read') {
      const uri = str(params.uri);
      // VULN(ch06-mcp-authz): any known URI is returned regardless of team.
      return Object.hasOwn(docs, uri)
        ? reply({ contents: [{ uri, text: docs[uri] }] })
        : fail('Unknown resource.');
    }
    fail('Method not found.');
  });
  return k.page({
    title: 'MCP document server',
    intro:
      'JSON-RPC at POST /mcp. Methods: resources/list, resources/read {uri}. Teams: web, finance.',
    topic: 'MCP Security',
    examples: [
      {
        label: 'List',
        method: 'POST',
        path: '/mcp',
        body: '{"jsonrpc":"2.0","id":1,"method":"resources/list"}',
      },
      {
        label: 'Read',
        method: 'POST',
        path: '/mcp',
        body: '{"jsonrpc":"2.0","id":2,"method":"resources/read","params":{"uri":"doc://web/oncall"}}',
      },
    ],
  });
}
