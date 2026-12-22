import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';
import { createHmac } from 'node:crypto';
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const hmac = (data: string, key: string) =>
  createHmac('sha256', key).update(data).digest('base64url');
const decode = (part: string): Record<string, unknown> => {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
};
const bearer = (h: unknown) =>
  String(h ?? '')
    .replace(/^Bearer /, '')
    .split('.');
import { derive } from '../../core/crypto.ts';
// VULN(ch02-jwt-weak-secret): the HS256 key is a common dictionary word.
const WORDS = [
  'password',
  'secret',
  'changeme',
  'sunshine',
  'dragon',
  'letmein',
  'monkey',
  'football',
  'qwerty',
  'welcome',
  'shadow',
  'master',
];

export default function registerRoutes(router: Router, ctx: LabContext) {
  const keyFor = (tenant: string) =>
    WORDS[parseInt(derive(ctx.secret, 'jwt', tenant).slice(0, 6), 16) % WORDS.length]!;

  router.post('/api/token', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const payload = b64({ sub: 'alice', role: 'member', iat: Math.floor(Date.now() / 1000) });
    res.json({ token: head + '.' + payload + '.' + hmac(head + '.' + payload, keyFor(s.tenant)) });
  });

  router.get('/api/admin/report', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const [head = '', payload = '', signature = ''] = bearer(req.headers.authorization);
    const claims = decode(payload);
    if (!claims.sub) return res.status(401).json({ error: 'Bearer token required.' });
    if (decode(head).alg !== 'HS256' || signature !== hmac(head + '.' + payload, keyFor(s.tenant)))
      return res.status(401).json({ error: 'Invalid token signature.' });
    if (claims.role !== 'admin')
      return res.status(403).json({ error: 'Administrator role required.' });
    res.json({ report: 'Quarterly access review', sealKey: flagFor(ctx.secret, s.tenant) });
  });

  router.get('/wordlist.txt', ctx.needTenant, (_req, res) => {
    res.type('text/plain').send(WORDS.join('\n'));
  });

  return registerWorkbench(router, ctx, {
    title: 'Member API with bearer tokens',
    intro: 'Request a token, then call the report endpoint with it.',
    topicLabel: 'JSON Web Tokens',
    examples: [
      { label: 'Common passwords', method: 'GET', path: '/wordlist.txt' },
      { label: '1. Get my token', method: 'POST', path: '/api/token', body: '{}' },
      {
        label: '2. Open admin report',
        method: 'GET',
        path: '/api/admin/report',
        headers: { Authorization: 'Bearer PASTE_TOKEN_HERE' },
      },
    ],
  });
}
