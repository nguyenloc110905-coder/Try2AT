import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ dtd: '', log: [] as string[] }));
  k.put('/api/dtd', (c) => {
    state(c).dtd = str(c.body.dtd, 1500);
    c.res.json({ hostedAt: 'http://attacker.example/x.dtd' });
  });
  k.post('/api/feed', (c) => {
    const st = state(c);
    const xml = str(c.body.xml, 1500);
    const files: Record<string, string> = { 'file:///etc/licence': c.flag };
    const note = (url: string) => {
      if (url.startsWith('http://attacker.example/'))
        st.log = [...st.log, 'GET ' + url.slice(0, 300)].slice(-10);
    };
    // VULN(ch03-xxe-blind-oob): external DTDs and parameter entities are processed.
    const external =
      /<!ENTITY\s+%\s+(\w+)\s+SYSTEM\s+["'](http:\/\/attacker\.example\/x\.dtd)["']\s*>\s*%\1;/.exec(
        xml,
      );
    if (external) {
      note(external[2]!);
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
        const out =
          /<!ENTITY\s+%\s+(\w+)\s+SYSTEM\s+'(http:\/\/attacker\.example\/[^']*)'\s*>/.exec(dtd);
        if (out && new RegExp('%' + out[1] + ';').test(st.dtd)) note(out[2]!);
      }
    }
    c.res.status(202).json({ status: 'queued' });
  });
  k.get('/api/oob', (c) => c.res.json({ requests: state(c).log }));
  return k.page({
    title: 'Feed import',
    intro:
      'PUT /api/dtd {dtd} hosts http://attacker.example/x.dtd; POST /api/feed {xml}; GET /api/oob shows requests received.',
    topic: 'XML External Entities',
    examples: [
      { label: 'Host DTD', method: 'PUT', path: '/api/dtd', body: '{"dtd":"<!-- empty -->"}' },
      { label: 'Import feed', method: 'POST', path: '/api/feed', body: '{"xml":"<feed/>"}' },
      { label: 'Requests received', method: 'GET', path: '/api/oob' },
    ],
  });
}
