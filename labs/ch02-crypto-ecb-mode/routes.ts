import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { createCipheriv, createDecipheriv } from 'node:crypto';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const key = (c: Call) => Buffer.from(c.secret('ecb', 32), 'hex');
  k.post('/api/register', (c) => {
    const email = str(c.body.email, 100).replace(/[&=]/g, '');
    // VULN(ch02-crypto-ecb-mode): ECB with no integrity protection.
    const cipher = createCipheriv('aes-128-ecb', key(c), null);
    c.res.json({
      token: Buffer.concat([
        cipher.update('email=' + email + '&uid=10&role=user', 'utf8'),
        cipher.final(),
      ]).toString('hex'),
    });
  });
  k.post('/api/profile', (c) => {
    let text: string;
    try {
      const decipher = createDecipheriv('aes-128-ecb', key(c), null);
      text = Buffer.concat([
        decipher.update(Buffer.from(str(c.body.token, 1000), 'hex')),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      return c.res.status(400).json({ error: 'Token could not be decrypted.' });
    }
    const fields = new URLSearchParams(text);
    c.res.json({
      email: fields.get('email'),
      role: fields.get('role'),
      ...(fields.get('role') === 'admin' ? { adminSeal: c.flag } : {}),
    });
  });
  return k.page({
    title: 'Profile tokens',
    intro:
      'POST /api/register {email} returns a hex token; POST /api/profile {token}. Blocks are 16 bytes (32 hex characters).',
    topic: 'Cryptography',
    examples: [
      { label: 'Register', method: 'POST', path: '/api/register', body: '{"email":"me@x.io"}' },
      { label: 'Open profile', method: 'POST', path: '/api/profile', body: '{"token":"PASTE"}' },
    ],
  });
}
