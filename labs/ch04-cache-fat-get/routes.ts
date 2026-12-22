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
  const state = k.store(() => ({
    cache: new Map<string, { body: string; at: number }>(),
    log: [] as string[],
  }));
  const TTL = 5000;
  const through = (c: Call, req: RawRequest) => {
    const st = state(c);
    const url = new URL(req.target, 'https://www.northwind.example');
    if (url.pathname !== '/app/bootstrap.js')
      return { status: 404, body: 'Not found.', cache: 'MISS', age: 0 };
    const key = url.pathname + url.search;
    const hit = st.cache.get(key);
    if (hit && Date.now() - hit.at < TTL)
      return {
        status: 200,
        body: hit.body,
        cache: 'HIT',
        age: Math.floor((Date.now() - hit.at) / 1000),
      };
    // VULN(ch04-cache-fat-get): the application reads GET bodies; the cache key never sees them.
    const api =
      new URLSearchParams(req.body).get('api') ??
      url.searchParams.get('api') ??
      'https://api.northwind.example';
    const body = 'init(' + JSON.stringify({ api: api.slice(0, 100) }) + ')';
    if (st.cache.size < 30 || st.cache.has(key)) st.cache.set(key, { body, at: Date.now() });
    return { status: 200, body, cache: 'MISS', age: 0 };
  };
  const parse = (text: string) =>
    takeRequest(toWire(text), (h) => ({ length: contentLength(headerValue(h, 'content-length')) }));
  k.post('/api/raw', (c) => {
    const taken = parse(str(c.body.request, 6000));
    if (!taken || taken.request.method !== 'GET')
      return c.res.json({
        response: rawResponse(400, 'Send a complete GET request (check Content-Length).'),
      });
    const r = through(c, taken.request);
    c.res.json({
      response: rawResponse(r.status, r.body, {
        'X-Cache': r.cache,
        Age: String(r.age),
        'Cache-Control': 'public, max-age=5',
      }),
    });
  });
  k.post('/api/member-visit', (c) => {
    const r = through(
      c,
      parse('GET /app/bootstrap.js HTTP/1.1\nHost: www.northwind.example\n\n')!.request,
    );
    const api = (JSON.parse(r.body.slice(5, -1)) as { api: string }).api;
    if (/^https:\/\/api\.attacker\.example(\/|$)/.test(api))
      state(c).log = [...state(c).log, 'GET /collect?key=' + c.flag].slice(-5);
    c.res.json({ memberLoaded: '/app/bootstrap.js', cache: r.cache });
  });
  k.get('/api/attacker-log', (c) => c.res.json({ requests: state(c).log }));
  const console_ = rawConsole(router, ctx, {
    title: 'Edge cache',
    intro: 'GET /app/bootstrap.js. Entries live for 5 seconds.',
    topic: 'Web Cache',
    examples: [
      {
        label: 'Fetch the script',
        request: 'GET /app/bootstrap.js HTTP/1.1\nHost: www.northwind.example\n\n',
      },
    ],
  });
  const bench_ = k.page({
    title: 'Edge cache',
    intro: 'Let a member browse, and read your server log.',
    topic: 'Web Cache',
    examples: [
      {
        label: 'Member opens the home page',
        method: 'POST',
        path: '/api/member-visit',
        body: '{}',
      },
      { label: 'api.attacker.example access log', method: 'GET', path: '/api/attacker-log' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench_.extraNav] };
}
