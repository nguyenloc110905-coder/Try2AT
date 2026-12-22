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
  const backend = (c: Call, req: RawRequest): string => {
    if (req.target !== '/admin/export') return rawResponse(200, 'Welcome to the shop.');
    if (headerValues(req.headers, 'x-forwarded-for').length)
      return rawResponse(403, 'Application: export is refused for forwarded (remote) requests.');
    return rawResponse(200, 'Export key: ' + c.flag);
  };
  const state = k.store(() => ({ buffer: '', comments: [] as string[] }));
  const frontFraming = (headers: [string, string][]) =>
    headerValue(headers, 'transfer-encoding') === 'chunked'
      ? { chunked: true as const }
      : { length: contentLength(headerValue(headers, 'content-length')) };
  const backFraming = (headers: [string, string][]) => ({
    length: contentLength(headerValue(headers, 'content-length')),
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
    // VULN(ch05-smuggle-tecl): front-end frames by chunks, back-end by Content-Length.
    return upstream(c, req.raw.replace('\r\n', '\r\nX-Forwarded-For: 203.0.113.9\r\n'));
  };
  k.post('/api/raw', (c) =>
    c.res.json({ response: frontend(c, toWire(str(c.body.request, 6000))) }),
  );
  k.post('/api/reset-connection', (c) => {
    state(c).buffer = '';
    c.res.json({ closed: true });
  });
  const console_ = rawConsole(router, ctx, {
    title: 'Internal export',
    intro: 'GET /admin/export is for local tools only.',
    topic: 'HTTP Request Smuggling',
    examples: [
      { label: 'Try the export', request: 'GET /admin/export HTTP/1.1\nHost: shop.example\n\n' },
      {
        label: 'Chunked request',
        request:
          'POST / HTTP/1.1\nHost: shop.example\nTransfer-Encoding: chunked\n\n5\nhello\n0\n\n',
      },
    ],
  });
  const bench = k.page({
    title: 'Internal export',
    intro: 'GET /admin/export is for local tools only.',
    topic: 'HTTP Request Smuggling',
    examples: [
      { label: 'Close the connection', method: 'POST', path: '/api/reset-connection', body: '{}' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
