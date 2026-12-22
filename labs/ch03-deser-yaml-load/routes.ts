import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/pipelines', (c) => {
    const env: Record<string, string> = { REGION: 'ap', DEPLOY_SECRET: c.flag };
    const out: Record<string, string> = {};
    for (const line of str(c.body.document, 1000).split(/\n/).slice(0, 20)) {
      const m = /^\s*(\w+)\s*:\s*(?:(![\w/:]+)\s+)?(.*)$/.exec(line);
      if (!m) continue;
      const [, key, tag, value] = m;
      // VULN(ch03-deser-yaml-load): tags that execute lookups are honoured in untrusted documents.
      if (!tag) out[key!] = value!;
      else if (tag === '!upper') out[key!] = value!.toUpperCase();
      else if (tag === '!env') out[key!] = Object.hasOwn(env, value!) ? env[value!]! : '';
      else
        return c.res
          .status(400)
          .json({ error: 'Unknown tag ' + tag + '. Known tags: !upper, !env' });
    }
    c.res.json({ pipeline: out });
  });
  return k.page({
    title: 'Pipeline import',
    intro: 'POST /api/pipelines {document}. Lines look like "name: value".',
    topic: 'Insecure Deserialization',
    examples: [
      {
        label: 'Import',
        method: 'POST',
        path: '/api/pipelines',
        body: '{"document":"name: build\\\\nregion: ap"}',
      },
    ],
  });
}
