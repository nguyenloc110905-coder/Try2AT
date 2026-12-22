import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ answers: ['93.184.216.34'], lookups: 0 }));
  const isPublic = (ip: string) => {
    const p = ip.split('.').map(Number);
    if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
    return !(
      p[0] === 10 ||
      p[0] === 127 ||
      p[0] === 0 ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 172 && p[1]! >= 16 && p[1]! <= 31) ||
      (p[0] === 169 && p[1] === 254) ||
      p[0]! >= 224
    );
  };
  k.put('/api/dns', (c) => {
    const answers = Array.isArray(c.body.answers)
      ? c.body.answers
          .map((a) => str(a, 20))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    if (!answers.length) return c.res.status(400).json({ error: 'answers required' });
    Object.assign(state(c), { answers, lookups: 0 });
    c.res.json({ zone: 'hook.attacker.example', answers });
  });
  k.post('/api/test', (c) => {
    let url: URL;
    try {
      url = new URL(str(c.body.url, 200));
    } catch {
      return c.res.status(400).json({ error: 'Invalid URL.' });
    }
    if (url.protocol !== 'http:' || url.hostname !== 'hook.attacker.example')
      return c.res.status(400).json({ error: 'Test hooks must use http://hook.attacker.example/' });
    const st = state(c);
    const lookup = () => st.answers[st.lookups++ % st.answers.length]!;
    const checked = lookup();
    if (!isPublic(checked))
      return c.res.status(403).json({ error: 'Resolves to a non-public address: ' + checked });
    // VULN(ch03-ssrf-dns-rebinding): the name is resolved a second time for the connection.
    const connected = lookup();
    const body =
      connected === '10.0.0.5' && url.pathname === '/console'
        ? 'console token: ' + c.flag
        : 'delivered';
    c.res.json({ log: { checked, connected }, body });
  });
  return k.page({
    title: 'Webhook tester',
    intro:
      'PUT /api/dns {answers:["1.2.3.4"]} sets records for hook.attacker.example; POST /api/test {url}.',
    topic: 'SSRF',
    examples: [
      {
        label: 'Set DNS answers',
        method: 'PUT',
        path: '/api/dns',
        body: '{"answers":["93.184.216.34"]}',
      },
      {
        label: 'Send test',
        method: 'POST',
        path: '/api/test',
        body: '{"url":"http://hook.attacker.example/console"}',
      },
    ],
  });
}
