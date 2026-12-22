import { createHmac } from 'node:crypto';
import { parseXml, walk } from '../../apps/lab-shop/kit/xmltree.ts';
import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({}));
  const sign = (c: { secret: (l: string) => string }, text: string) =>
    createHmac('sha256', c.secret('idp-key')).update(text).digest('base64');
  k.get('/api/idp/response', (c) => {
    const assertion = '<Assertion ID="a1"><Subject>guest</Subject></Assertion>';
    c.res.json({
      response:
        '<Response>' +
        assertion +
        '<Signature ref="a1">' +
        sign(c, assertion) +
        '</Signature></Response>',
    });
  });
  k.post('/api/acs', (c) => {
    const xml = String(c.body.response ?? '').slice(0, 4000);
    const root = parseXml(xml);
    const reject = (error: string) => c.res.status(400).json({ error });
    if (!root || root.name !== 'Response') return reject('Malformed response.');
    const all = walk(root);
    const ids = all.map((n) => n.attrs.ID).filter(Boolean);
    if (new Set(ids).size !== ids.length) return reject('Duplicate ID.');
    const signature = root.children.find((n) => n.name === 'Signature');
    const signed = all.find((n) => n.name === 'Assertion' && n.attrs.ID === signature?.attrs.ref);
    if (!signature || !signed) return reject('Missing signature.');
    if (signature.text !== sign(c, xml.slice(signed.start, signed.end)))
      return reject('Signature does not match.');
    const direct = root.children.filter((n) => n.name === 'Assertion');
    if (direct.length !== 1) return reject('Exactly one assertion is expected.');
    const subjects = direct[0]!.children.filter((n) => n.name === 'Subject');
    if (subjects.length !== 1) return reject('Exactly one subject is expected.');
    // VULN(ch02-saml-wrapping): the consumed assertion need not be the signed one.
    const user = subjects[0]!.text;
    c.res.json({ signedInAs: user, ...(user === 'admin' ? { adminNote: c.flag } : {}) });
  });
  void state;
  return k.page({
    title: 'A valid signature, but on which part?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'oauth',
    examples: [
      { label: 'Get response', method: 'GET', path: '/api/idp/response' },
      {
        label: 'Submit response',
        method: 'POST',
        path: '/api/acs',
        body: '{"response":"<Response></Response>"}',
      },
    ],
  });
}
