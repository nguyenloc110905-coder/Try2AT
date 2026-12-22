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
  const state = k.store(() => ({
    passwords: new Map<string, string>(),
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
    const hostValue = headerValue(req.headers, 'host').slice(0, 200);
    if (hostValue.split(':')[0] !== 'www.northwind.example')
      return c.res.json({ response: rawResponse(400, 'Unknown host.') });
    const form = new URLSearchParams(req.body);
    const user = form.get('username') === 'admin' ? 'admin' : 'you';
    if (req.method === 'POST' && req.target === '/forgot') {
      const password = c.secret('temp-' + ++st.n, 16);
      st.passwords.set(user, password);
      // VULN(ch05-host-dangling-link): the port part of Host is written into HTML unescaped.
      const email =
        '<p>Hello ' +
        user +
        ".</p><p><a href='https://" +
        hostValue +
        "/login'>Sign in</a> with this temporary password: " +
        password +
        '</p><p class="footer">Northwind</p>';
      if (user === 'you') st.mail = [...st.mail, email].slice(-3);
      // The mail scanner visits every link it finds.
      for (const link of email.matchAll(/href=(["'])([\s\S]*?)\1/g))
        if (/^(https?:)?\/\/attacker\.example/.test(link[2]!))
          st.log = [...st.log, 'GET ' + link[2]!.slice(0, 300)].slice(-5);
      return c.res.json({
        response: rawResponse(200, 'If the account exists, an email was sent.'),
      });
    }
    if (req.method === 'POST' && req.target === '/login') {
      if (st.passwords.get(user) !== form.get('password'))
        return c.res.json({ response: rawResponse(401, 'Wrong password.') });
      return c.res.json({
        response: rawResponse(
          200,
          user === 'admin' ? 'Signed in as admin. Seal: ' + c.flag : 'Signed in.',
        ),
      });
    }
    c.res.json({ response: rawResponse(404, 'Not found.') });
  });
  k.get('/api/mailbox', (c) => c.res.json({ mail: state(c).mail }));
  k.get('/api/attacker-log', (c) => c.res.json({ requests: state(c).log }));
  const console_ = rawConsole(router, ctx, {
    title: 'Temporary passwords',
    intro: 'POST /forgot (username=you or admin); POST /login. Your server is attacker.example.',
    topic: 'Host Header Attacks',
    examples: [
      {
        label: 'Forgot password',
        request:
          'POST /forgot HTTP/1.1\nHost: www.northwind.example\nContent-Length: 12\n\nusername=you',
      },
      {
        label: 'Sign in',
        request:
          'POST /login HTTP/1.1\nHost: www.northwind.example\nContent-Length: 32\n\nusername=admin&password=PASTE',
      },
    ],
  });
  const bench = k.page({
    title: 'Temporary passwords',
    intro: 'POST /forgot (username=you or admin); POST /login. Your server is attacker.example.',
    topic: 'Host Header Attacks',
    examples: [
      { label: 'My mailbox', method: 'GET', path: '/api/mailbox' },
      { label: 'attacker.example access log', method: 'GET', path: '/api/attacker-log' },
    ],
  });
  return { ...console_, extraNav: [...console_.extraNav, ...bench.extraNav] };
}
