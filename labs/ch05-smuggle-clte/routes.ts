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
  const backend = (c: Call, req: RawRequest): string => {
    const st = state(c);
    if (req.method === 'POST' && req.target === '/comments') {
      st.comments = [...st.comments, req.body.replace(/^text=/, '')].slice(-10);
      return rawResponse(201, 'Comment saved.');
    }
    if (req.target === '/comments')
      return rawResponse(200, st.comments.join('\n---\n') || 'No comments.');
    if (req.target === '/account')
      return headerValue(req.headers, 'cookie').includes('session=' + c.secret('staff', 32))
        ? rawResponse(200, 'Staff account. Seal: ' + c.flag)
        : rawResponse(401, 'Guest account.');
    return rawResponse(200, 'Welcome to the shop.');
  };
  const state = k.store(() => ({ buffer: '', comments: [] as string[] }));
  const frontFraming = (headers: [string, string][]) => ({
    length: contentLength(headerValue(headers, 'content-length')),
  });
  const backFraming = (headers: [string, string][]) =>
    headerValue(headers, 'transfer-encoding') === 'chunked'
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
    // VULN(ch05-smuggle-clte): front-end frames by Content-Length, back-end by Transfer-Encoding.
    return upstream(c, req.raw);
  };
  k.post('/api/raw', (c) =>
    c.res.json({ response: frontend(c, toWire(str(c.body.request, 6000))) }),
  );
  k.post('/api/reset-connection', (c) => {
    state(c).buffer = '';
    c.res.json({ closed: true });
  });
  k.post('/api/staff-visit', (c) => {
    const visit =
      'GET /home HTTP/1.1\r\nHost: shop.example\r\nCookie: session=' +
      c.secret('staff', 32) +
      '\r\nUser-Agent: StaffBrowser/1.0 (Windows)\r\nAccept: text/html\r\nAccept-Language: en\r\n\r\n';
    frontend(c, visit);
    c.res.json({ visited: '/home' });
  });
  const console_ = rawConsole(router, ctx, {
    title: 'Comment board',
    intro:
      'POST /comments with text=..., GET /comments, GET /account. Use the Workbench button to let the staff member browse.',
    topic: 'HTTP Request Smuggling',
    examples: [
      {
        label: 'Post comment',
        request: 'POST /comments HTTP/1.1\nHost: shop.example\nContent-Length: 10\n\ntext=hello',
      },
      { label: 'Read comments', request: 'GET /comments HTTP/1.1\nHost: shop.example\n\n' },
      {
        label: 'My account',
        request: 'GET /account HTTP/1.1\nHost: shop.example\nCookie: session=guest\n\n',
      },
    ],
  });
  const bench = k.page({
    title: 'Comment board',
    intro:
      'POST /comments with text=..., GET /comments, GET /account. Use the Workbench button to let the staff member browse.',
    topic: 'HTTP Request Smuggling',
    examples: [
      { label: 'Staff member browses', method: 'POST', path: '/api/staff-visit', body: '{}' },
      { label: 'Close the connection', method: 'POST', path: '/api/reset-connection', body: '{}' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
