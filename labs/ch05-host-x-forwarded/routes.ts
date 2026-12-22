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

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    tokens: new Map<string, string>(),
    mail: [] as string[],
    log: [] as string[],
    n: 0,
  }));
  k.post('/api/raw', (c) => {
    const st = state(c);
    const taken = takeRequest(toWire(str(c.body.request, 6000)), (h) => ({
      length: contentLength(headerValue(h, 'content-length')),
    }));
    if (!taken)
      return c.res.json({
        response: rawResponse(400, 'Incomplete request. Check Content-Length.'),
      });
    const req = taken.request;
    if (headerValues(req.headers, 'host').join() !== 'www.northwind.example')
      return c.res.json({ response: rawResponse(400, 'Unknown host.') });
    const form = new URLSearchParams(req.body);
    if (req.method === 'POST' && req.target === '/forgot') {
      const user = form.get('username') === 'admin' ? 'admin' : 'you';
      const token = c.secret('reset-' + ++st.n, 32);
      st.tokens.set(token, user);
      // VULN(ch05-host-x-forwarded): X-Forwarded-Host from the client wins over the validated Host.
      const origin = headerValue(req.headers, 'x-forwarded-host') || 'www.northwind.example';
      const link = 'https://' + origin + '/reset?token=' + token;
      if (user === 'you') st.mail = [...st.mail, 'Reset your password: ' + link].slice(-5);
      else if (/^https:\/\/attacker\.example[/:]/.test(link))
        st.log = [...st.log, 'GET /reset?token=' + token].slice(-5);
      return c.res.json({
        response: rawResponse(200, 'If the account exists, an email was sent.'),
      });
    }
    if (req.method === 'POST' && req.target === '/reset') {
      const token = form.get('token') ?? '';
      const user = st.tokens.get(token);
      if (!user || (form.get('password') ?? '').length < 6)
        return c.res.json({ response: rawResponse(403, 'Invalid token or password.') });
      st.tokens.delete(token);
      return c.res.json({
        response: rawResponse(
          200,
          user === 'admin'
            ? 'Password changed. Signed in as admin. Seal: ' + c.flag
            : 'Password changed.',
        ),
      });
    }
    c.res.json({ response: rawResponse(404, 'Not found.') });
  });
  k.get('/api/mailbox', (c) => c.res.json({ mail: state(c).mail }));
  k.get('/api/attacker-log', (c) => c.res.json({ requests: state(c).log }));
  const console_ = rawConsole(router, ctx, {
    title: 'Account recovery',
    intro:
      'POST /forgot (username=you or admin), then POST /reset. Your server is attacker.example.',
    topic: 'Host Header Attacks',
    examples: [
      {
        label: 'Forgot password',
        request:
          'POST /forgot HTTP/1.1\nHost: www.northwind.example\nContent-Length: 12\n\nusername=you',
      },
      {
        label: 'Set password',
        request:
          'POST /reset HTTP/1.1\nHost: www.northwind.example\nContent-Length: 30\n\ntoken=PASTE&password=Secret123',
      },
    ],
  });
  const bench = k.page({
    title: 'Account recovery',
    intro:
      'POST /forgot (username=you or admin), then POST /reset. Your server is attacker.example.',
    topic: 'Host Header Attacks',
    examples: [
      { label: 'My mailbox', method: 'GET', path: '/api/mailbox' },
      { label: 'attacker.example access log', method: 'GET', path: '/api/attacker-log' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
