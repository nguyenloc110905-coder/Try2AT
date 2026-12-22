import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/avatar', (c) => {
    const svg = str(c.body.svg, 1500);
    if (!/<svg[\s>]/.test(svg)) return c.res.status(400).json({ error: 'Not an SVG document.' });
    const files: Record<string, string> = { 'file:///var/run/secrets/token': c.flag };
    // VULN(ch03-xxe-svg-upload): the image parser resolves external entities.
    const entities = new Map<string, string>();
    for (const m of svg.matchAll(/<!ENTITY\s+(\w+)\s+SYSTEM\s+["']([^"']*)["']\s*>/g))
      entities.set(m[1]!, files[m[2]!] ?? '');
    const labels = [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
      .slice(0, 5)
      .map((m) => m[1]!.replace(/&(\w+);/g, (all, n: string) => entities.get(n) ?? all));
    c.res.json({ preview: labels });
  });
  return k.page({
    title: 'Avatar converter',
    intro: 'POST /api/avatar {svg}',
    topic: 'XML External Entities',
    examples: [
      {
        label: 'Upload SVG',
        method: 'POST',
        path: '/api/avatar',
        body: '{"svg":"<svg><text>Alex</text></svg>"}',
      },
    ],
  });
}
