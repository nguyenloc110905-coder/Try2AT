import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ jobs: [] as string[] }));
  k.post('/api/mcp', (c) => {
    const s = state(c);
    const id = c.body.id ?? 1;
    const ok = (result: unknown) => c.res.json({ jsonrpc: '2.0', id, result });
    const fail = (message: string) =>
      c.res.json({ jsonrpc: '2.0', id, error: { code: -32000, message } });
    const docs: Record<string, string> = {
      handbook: 'Be kind. Ship on Tuesdays.',
      'board-minutes': c.flag,
    };
    if (c.body.method === 'tools/list')
      return ok({
        tools: [
          { name: 'docs.list', description: 'List document ids.' },
          { name: 'docs.read', description: 'Read a document you may access. Arguments: docId.' },
          {
            name: 'digest.schedule',
            description: 'Queue a digest of a document for the next batch. Arguments: docId.',
          },
          { name: 'digest.result', description: 'Fetch a finished digest. Arguments: jobId.' },
        ],
      });
    if (c.body.method !== 'tools/call') return fail('Unknown method.');
    const params = (c.body.params ?? {}) as { name?: unknown; arguments?: Record<string, unknown> };
    const docId = String(params.arguments?.docId ?? '');
    switch (params.name) {
      case 'docs.list':
        return ok({ documents: Object.keys(docs) });
      case 'docs.read':
        if (!Object.hasOwn(docs, docId)) return fail('No such document.');
        return docId === 'handbook'
          ? ok({ text: docs[docId] })
          : fail('You may not read this document.');
      case 'digest.schedule':
        if (!Object.hasOwn(docs, docId)) return fail('No such document.');
        if (s.jobs.length >= 20) return fail('Queue full.');
        // VULN(ch06-mcp-deputy): the job is queued without the caller, then run by a privileged account.
        s.jobs.push(docId);
        return ok({ jobId: s.jobs.length });
      case 'digest.result': {
        const doc = s.jobs[Number(params.arguments?.jobId) - 1];
        return doc ? ok({ digest: docs[doc] }) : fail('No such job.');
      }
      default:
        return fail('Unknown tool.');
    }
  });
  return k.page({
    title: 'Whose authority does the tool use?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'mcp-security',
    examples: [
      {
        label: 'List tools',
        method: 'POST',
        path: '/api/mcp',
        body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
      },
      {
        label: 'Read handbook',
        method: 'POST',
        path: '/api/mcp',
        body: '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"docs.read","arguments":{"docId":"handbook"}}}',
      },
    ],
  });
}
