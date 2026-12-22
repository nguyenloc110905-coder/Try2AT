import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import {
  takeRequest,
  rawResponse,
  rawConsole,
  headerValue,
  headerValues,
  contentLength,
  toWire,
} from '../../apps/lab-shop/kit/rawhttp.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';
import type { RawRequest } from '../../apps/lab-shop/kit/rawhttp.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const backend = (c: Call, req: RawRequest): string =>
    req.target === '/admin'
      ? rawResponse(200, 'Admin panel. Seal: ' + c.flag)
      : req.target === '/'
        ? rawResponse(200, 'Welcome to the shop.')
        : rawResponse(404, 'Not found.');
  const state = k.store(() => ({ buffer: '', comments: [] as string[] }));
  const frontFraming = (headers: [string, string][]) => ({
    length: contentLength(headerValue(headers, 'content-length')),
  });
  const backFraming = (headers: [string, string][]) => ({
    length: contentLength(headerValues(headers, 'content-length').at(-1)),
  });
  const upstream = (c: Call, bytes: string): string => {
    const st = state(c);
    st.buffer = (st.buffer + bytes).slice(0, 8000);
    const taken = takeRequest(st.buffer, backFraming);
    if (!taken) {
      if (st.buffer.includes('\r\n\r\n') && !/^[A-Z]+ \S+ HTTP\//.test(st.buffer)) {
        st.buffer = '';
        return rawResponse(400, 'Back-end: unreadable data on the connection; it was closed.');
      }
      return rawResponse(504, 'Back-end is still waiting for more bytes.');
    }
    st.buffer = taken.rest;
    return backend(c, taken.request);
  };
  const frontend = (c: Call, wire: string): string => {
    const taken = takeRequest(wire, frontFraming);
    if (!taken) return rawResponse(400, 'Front-end: incomplete or malformed request.');
    const req = taken.request;
    // VULN(ch05-smuggle-ambiguous-hdr): duplicate Content-Length is accepted and read differently by each tier.
    if (req.target.toLowerCase().startsWith('/admin'))
      return rawResponse(403, 'Front-end: /admin is blocked.');
    return upstream(c, req.raw);
  };
  k.post('/api/raw', (c) =>
    c.res.json({ response: frontend(c, toWire(str(c.body.request, 6000))) }),
  );
  k.post('/api/reset-connection', (c) => {
    state(c).buffer = '';
    c.res.json({ closed: true });
  });
  const console_ = rawConsole(router, ctx, {
    title: 'Shared connection',
    intro: 'Type raw requests in the Raw HTTP tab. Host is shop.example.',
    topic: 'HTTP Request Smuggling',
    examples: [
      { label: 'Home page', request: 'GET / HTTP/1.1\nHost: shop.example\n\n' },
      { label: 'Try /admin', request: 'GET /admin HTTP/1.1\nHost: shop.example\n\n' },
    ],
  });
  const bench = k.page({
    title: 'Shared connection',
    intro: 'Type raw requests in the Raw HTTP tab. Host is shop.example.',
    topic: 'HTTP Request Smuggling',
    examples: [
      { label: 'Close the connection', method: 'POST', path: '/api/reset-connection', body: '{}' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
