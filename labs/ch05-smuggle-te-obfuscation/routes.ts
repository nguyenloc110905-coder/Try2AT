import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import {
  takeRequest,
  rawResponse,
  rawConsole,
  headerValue,
  contentLength,
  toWire,
} from '../../apps/lab-shop/kit/rawhttp.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';
import type { RawRequest } from '../../apps/lab-shop/kit/rawhttp.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const roleHeader = (c: Call) => 'X-Edge-' + c.secret('header', 6) + '-Role';
  const backend = (c: Call, req: RawRequest): string => {
    if (req.target === '/search')
      return rawResponse(200, 'Results for: ' + req.body.replace(/^q=/, ''));
    if (req.target !== '/admin') return rawResponse(200, 'Welcome to the shop.');
    if (headerValue(req.headers, roleHeader(c).toLowerCase()) !== 'admin')
      return rawResponse(403, 'Administrator role required.');
    return rawResponse(200, 'Admin seal: ' + c.flag);
  };
  const state = k.store(() => ({ buffer: '', comments: [] as string[] }));
  const frontFraming = (headers: [string, string][]) =>
    headers.some(
      ([n, v]) =>
        n.trim().toLowerCase() === 'transfer-encoding' && v.toLowerCase().includes('chunked'),
    )
      ? { chunked: true as const }
      : { length: contentLength(headerValue(headers, 'content-length')) };
  const backFraming = (headers: [string, string][]) =>
    headers.some(([n, v]) => n.toLowerCase() === 'transfer-encoding' && v === 'chunked')
      ? { chunked: true as const }
      : { length: contentLength(headerValue(headers, 'content-length')) };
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
    const plain = req.headers.some(
      ([n, v]) => n.toLowerCase() === 'transfer-encoding' && v === 'chunked',
    );
    // VULN(ch05-smuggle-te-obfuscation): only the tidy spelling is rejected, and tiers parse the rest differently.
    if (plain && headerValue(req.headers, 'content-length'))
      return rawResponse(
        400,
        'Front-end: Content-Length together with Transfer-Encoding: chunked is refused.',
      );
    if (req.target.toLowerCase().startsWith('/admin'))
      return rawResponse(403, 'Front-end: /admin is blocked.');
    const name = roleHeader(c);
    const lines = req.raw
      .split('\r\n\r\n')[0]!
      .split('\r\n')
      .filter((l) => !l.toLowerCase().startsWith(name.toLowerCase() + ':'));
    const head = [lines[0], name + ': visitor', ...lines.slice(1)].join('\r\n');
    return upstream(c, head + req.raw.slice(req.raw.indexOf('\r\n\r\n')));
  };
  k.post('/api/raw', (c) =>
    c.res.json({ response: frontend(c, toWire(str(c.body.request, 6000))) }),
  );
  k.post('/api/reset-connection', (c) => {
    state(c).buffer = '';
    c.res.json({ closed: true });
  });
  const console_ = rawConsole(router, ctx, {
    title: 'Edge and origin',
    intro: 'POST /search with q=... echoes the term. GET /admin needs the right role.',
    topic: 'HTTP Request Smuggling',
    examples: [
      {
        label: 'Search',
        request: 'POST /search HTTP/1.1\nHost: shop.example\nContent-Length: 6\n\nq=lamp',
      },
      { label: 'Admin', request: 'GET /admin HTTP/1.1\nHost: shop.example\n\n' },
      {
        label: 'Both framing headers',
        request:
          'POST / HTTP/1.1\nHost: shop.example\nContent-Length: 5\nTransfer-Encoding: chunked\n\n0\n\n',
      },
    ],
  });
  const bench = k.page({
    title: 'Edge and origin',
    intro: 'POST /search with q=... echoes the term. GET /admin needs the right role.',
    topic: 'HTTP Request Smuggling',
    examples: [
      { label: 'Close the connection', method: 'POST', path: '/api/reset-connection', body: '{}' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
