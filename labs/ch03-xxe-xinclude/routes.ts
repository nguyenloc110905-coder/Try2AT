import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/order', (c) => {
    const item = str(c.body.item, 600);
    if (/<!DOCTYPE|<!ENTITY/i.test(item))
      return c.res.status(400).json({ error: 'DTDs are not allowed.' });
    const files: Record<string, string> = {
      'file:///etc/shop/payment.conf': 'merchant_secret=' + c.flag,
      'file:///etc/hostname': 'orders-1',
    };
    // VULN(ch03-xxe-xinclude): XInclude is processed on the assembled document.
    const namespaced = /xmlns:(\w+)\s*=\s*["']http:\/\/www\.w3\.org\/2001\/XInclude["']/.exec(item);
    let processed = item;
    if (namespaced) {
      const tag = new RegExp('<' + namespaced[1] + ':include\\b([^>]*?)/?>', 'g');
      processed = item.replace(tag, (_m, attrs: string) => {
        const href = /href\s*=\s*["']([^"']*)["']/.exec(attrs)?.[1] ?? '';
        const asText = /parse\s*=\s*["']text["']/.test(attrs);
        if (!Object.hasOwn(files, href)) return '[include failed: no such resource]';
        return asText ? files[href]! : '[include failed: resource is not well-formed XML]';
      });
    }
    c.res.json({ order: '<order><item>' + processed + '</item></order>' });
  });
  return k.page({
    title: 'Order XML',
    intro: 'POST /api/order {item}. The item is inserted into <order><item>…</item></order>.',
    topic: 'XML External Entities',
    examples: [{ label: 'Order', method: 'POST', path: '/api/order', body: '{"item":"Lamp"}' }],
  });
}
