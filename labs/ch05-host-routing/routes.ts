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

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.post('/api/raw', (c) => {
    const taken = takeRequest(toWire(str(c.body.request, 6000)), (h) => ({
      length: contentLength(headerValue(h, 'content-length')),
    }));
    if (!taken) return c.res.json({ response: rawResponse(400, 'Incomplete request.') });
    const req = taken.request;
    const hostName = headerValue(req.headers, 'host').toLowerCase();
    let checked = hostName;
    let path = req.target;
    const absolute = /^https?:\/\/([^/?#]+)(.*)$/i.exec(req.target);
    if (absolute) {
      checked = absolute[1]!.toLowerCase();
      path = absolute[2] || '/';
    }
    if (checked !== 'www.northwind.example')
      return c.res.json({ response: rawResponse(403, 'Gateway: unknown destination ' + checked) });
    // VULN(ch05-host-routing): validation used the request line, routing uses the Host header.
    const via = { Via: '1.1 gateway (upstreams: web, config.internal)' };
    if (hostName === 'config.internal')
      return c.res.json({
        response: rawResponse(
          200,
          path === '/config' ? 'signing_key=' + c.flag : 'Configuration service. Try /config',
          via,
        ),
      });
    if (hostName !== 'www.northwind.example')
      return c.res.json({ response: rawResponse(404, 'No upstream named ' + hostName, via) });
    c.res.json({ response: rawResponse(200, 'All systems normal.', via) });
  });
  k.get('/api/about', (c) =>
    c.res.json({ tip: 'Use the Raw HTTP tab to control the request line and the Host header.' }),
  );
  const console_ = rawConsole(router, ctx, {
    title: 'Gateway',
    intro: 'GET /status HTTP/1.1 with Host: www.northwind.example',
    topic: 'Host Header Attacks',
    examples: [
      { label: 'Status', request: 'GET /status HTTP/1.1\nHost: www.northwind.example\n\n' },
    ],
  });
  const bench = k.page({
    title: 'Gateway',
    intro: 'GET /status HTTP/1.1 with Host: www.northwind.example',
    topic: 'Host Header Attacks',
    examples: [{ label: 'Status (plain)', method: 'GET', path: '/api/about' }],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
