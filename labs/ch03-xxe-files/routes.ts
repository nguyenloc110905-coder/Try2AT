import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.post('/api/products/import', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const xml = String(req.body?.xml ?? '');
    if (xml.length > 4000) return res.status(413).json({ error: 'Document too large.' });
    const files: Record<string, string> = {
      'file:///etc/hostname': 'import-worker-1',
      'file:///srv/import/config.ini': 'supplier_key=' + flagFor(ctx.secret, s.tenant),
    };
    // VULN(ch03-xxe-files): external entities declared in the DTD are resolved.
    // The filesystem is virtual and each entity is expanded at most once.
    const entities = new Map<string, string>();
    for (const m of xml.matchAll(/<!ENTITY\s+(\w+)\s+SYSTEM\s+(["'])(.*?)\2\s*>/g))
      entities.set(m[1]!, files[m[3]!] ?? '');
    const names = [...xml.matchAll(/<name>([\s\S]*?)<\/name>/g)]
      .slice(0, 10)
      .map((m) => m[1]!.replace(/&(\w+);/g, (all, n: string) => entities.get(n) ?? all));
    if (names.length === 0) return res.status(400).json({ error: 'No <name> elements found.' });
    res.json({ imported: names.length, names });
  });

  return registerWorkbench(router, ctx, {
    title: 'Supplier product import',
    intro: 'Upload an XML product list. The worker keeps its settings in /srv/import/config.ini.',
    topicLabel: 'XML External Entities',
    examples: [
      {
        label: 'Import products',
        method: 'POST',
        path: '/api/products/import',
        body: '{"xml":"<?xml version=\\"1.0\\"?><products><product><name>Lamp</name></product></products>"}',
      },
    ],
  });
}
