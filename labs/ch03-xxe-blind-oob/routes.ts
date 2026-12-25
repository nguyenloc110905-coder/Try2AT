import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const echo = k.echo();
  const state = k.store(() => ({ dtd: '' }));
  k.put('/api/dtd', (c) => {
    state(c).dtd = str(c.body.dtd, 1500);
    c.res.json({ hostedAt: 'http://attacker.example/x.dtd' });
  });
  k.post('/api/feed', (c) => {
    const st = state(c);
    const xml = str(c.body.xml, 1500);
    const files: Record<string, string> = { 'file:///etc/licence': c.flag };
    // VULN(ch03-xxe-blind-oob): external DTDs and parameter entities are processed.
    const external =
      /<!ENTITY\s+%\s+(\w+)\s+SYSTEM\s+["'](http:\/\/attacker\.example\/x\.dtd)["']\s*>\s*%\1;/.exec(
        xml,
      );
    if (external) {
      const params = new Map<string, string>();
      let dtd = st.dtd;
      // Parameter entities of the external subset, in declaration order.
      for (const m of dtd.matchAll(/<!ENTITY\s+%\s+(\w+)\s+SYSTEM\s+["']([^"']*)["']\s*>/g))
        params.set(m[1]!, files[m[2]!] ?? '');
      const wrapper = /<!ENTITY\s+%\s+(\w+)\s+"([^"]*)"\s*>/.exec(dtd);
      if (wrapper && new RegExp('%' + wrapper[1] + ';').test(dtd)) {
        dtd = wrapper[2]!
          .replace(/&#(?:x25|37);/g, '%')
          .replace(/%(\w+);/g, (all, n: string) => params.get(n) ?? all);
        const out = /<!ENTITY\s+%\s+(\w+)\s+SYSTEM\s+'(http:\/\/[^']*)'\s*>/.exec(dtd);
        if (out && new RegExp('%' + out[1] + ';').test(st.dtd)) echo(c).request(out[2]!);
      }
    }
    c.res.status(202).json({ status: 'queued' });
  });
  return k.page({
    title: 'Feed import',
    intro:
      'PUT /api/dtd {dtd} hosts http://attacker.example/x.dtd; POST /api/feed {xml}. Your Echo address: GET /__echo.',
    topic: 'XML External Entities',
    examples: [
      { label: 'Host DTD', method: 'PUT', path: '/api/dtd', body: '{"dtd":"<!-- empty -->"}' },
      { label: 'Import feed', method: 'POST', path: '/api/feed', body: '{"xml":"<feed/>"}' },
      { label: 'Echo listener', method: 'GET', path: '/__echo' },
    ],
  });
}
