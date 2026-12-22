import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import { createCipheriv } from 'node:crypto';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const crypt = (c: Call, data: Buffer) => {
    // VULN(ch02-crypto-nonce-reuse): fixed counter block for every message.
    const cipher = createCipheriv(
      'aes-128-ctr',
      Buffer.from(c.secret('ctr', 32), 'hex'),
      Buffer.alloc(16, 7),
    );
    return Buffer.concat([cipher.update(data), cipher.final()]);
  };
  k.post('/api/notes', (c) => {
    const text = str(c.body.text, 200);
    // Notes are prose: the service will not encrypt something shaped like a pass for you.
    if (/["{}]/.test(text))
      return c.res
        .status(400)
        .json({ error: 'Notes are plain text: quotes and braces are not stored.' });
    c.res.json({ cipher: crypt(c, Buffer.from(text, 'utf8')).toString('hex') });
  });
  k.get('/api/pass', (c) =>
    c.res.json({
      pass: crypt(c, Buffer.from(JSON.stringify({ user: 'you', area: 'lobby' }))).toString('hex'),
    }),
  );
  k.post('/api/gate', (c) => {
    try {
      const pass = JSON.parse(
        crypt(c, Buffer.from(str(c.body.pass, 400), 'hex')).toString('utf8'),
      ) as { user?: unknown; area?: unknown };
      if (pass.user === 'admin' && pass.area === 'vault')
        return c.res.json({ opened: 'vault', seal: c.flag });
      c.res.status(403).json({
        error:
          'Pass is for ' +
          String(pass.user) +
          ' / ' +
          String(pass.area) +
          '. The vault needs admin / vault.',
      });
    } catch {
      c.res.status(400).json({ error: 'Unreadable pass.' });
    }
  });
  return k.page({
    title: 'Vault',
    intro:
      'POST /api/notes {text} returns hex ciphertext; GET /api/pass gives your gate pass; POST /api/gate {pass}. A pass is JSON.',
    topic: 'Cryptography',
    examples: [
      {
        label: 'Encrypt a note',
        method: 'POST',
        path: '/api/notes',
        body: '{"text":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}',
      },
      { label: 'My pass', method: 'GET', path: '/api/pass' },
      { label: 'Use a pass', method: 'POST', path: '/api/gate', body: '{"pass":"PASTE"}' },
    ],
  });
}
