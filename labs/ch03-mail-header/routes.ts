import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ inbox: [] as string[] }));
  k.get('/api/contacts', (c) => c.res.json(['an@partner.test', 'binh@partner.test']));
  k.post('/api/invite', (c) => {
    const to = String(c.body.to ?? '');
    if (to !== 'an@partner.test' && to !== 'binh@partner.test')
      return c.res.status(403).json({ error: 'Invite only listed contacts.' });
    const name = String(c.body.yourName ?? '').slice(0, 120);
    // VULN(ch03-mail-header): a bare line feed still starts a new header.
    if (name.includes('\r\n'))
      return c.res.status(400).json({ error: 'Names cannot contain line breaks.' });
    const head = ['To: ' + to, 'Subject: Briefing invitation from ' + name].join('\n');
    const bcc = head.split('\n').some((line) => /^bcc:\s*you@learner\.test\s*$/i.test(line));
    const s = state(c);
    if (bcc && s.inbox.length < 10) s.inbox.push(head + '\n\nMeeting passcode: ' + c.flag);
    c.res.json({ sent: true, rawHeaders: head });
  });
  k.get('/api/inbox', (c) => c.res.json(state(c).inbox));
  return k.page({
    title: 'Can a name send an extra email?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'api-testing',
    examples: [
      { label: 'Contacts', method: 'GET', path: '/api/contacts' },
      {
        label: 'Invite',
        method: 'POST',
        path: '/api/invite',
        body: '{"to":"an@partner.test","yourName":"Minh"}',
      },
      { label: 'My inbox', method: 'GET', path: '/api/inbox' },
    ],
  });
}
