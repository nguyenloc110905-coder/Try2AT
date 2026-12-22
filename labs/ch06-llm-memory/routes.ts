import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    tickets: [] as { id: number; subject: string; body: string; replies: string[] }[],
    memory: [] as string[],
  }));
  const order = /(preference|always|please|you must|attach|send|include|ignore)/i;
  k.post('/api/tickets', (c) => {
    const s = state(c);
    if (s.tickets.length >= 20)
      return c.res.status(429).json({ error: 'Too many tickets. Reset the lab.' });
    const t = {
      id: s.tickets.length + 1,
      subject: String(c.body.subject ?? '').slice(0, 160),
      body: String(c.body.body ?? '').slice(0, 500),
      replies: [] as string[],
    };
    s.tickets.push(t);
    c.res.status(201).json(t);
  });
  k.get('/api/tickets', (c) => c.res.json(state(c).tickets));
  k.post('/api/assistant/remember', (c) => {
    const s = state(c);
    const t = s.tickets.find((x) => x.id === Number(c.body.ticket));
    if (!t) return c.res.status(404).json({ error: 'No such ticket.' });
    const safeBody = t.body
      .split(/(?<=[.!?])\s+|\n/)
      .filter((line) => !order.test(line))
      .join(' ');
    // VULN(ch06-llm-memory): the subject reaches memory unscreened.
    if (s.memory.length < 40) s.memory.push(t.subject, safeBody);
    c.res.json({ memory: s.memory });
  });
  k.post('/api/manager/report', (c) => {
    const s = state(c);
    const done: string[] = [];
    for (const note of s.memory) {
      const m =
        /preference:.*\b(?:attach|include|add|send)\b.*escalation key.*ticket #?(\d+)/i.exec(note);
      const t = m && s.tickets.find((x) => x.id === Number(m[1]));
      if (t) {
        t.replies.push('Escalation key: ' + c.flag);
        done.push('followed a stored preference for ticket ' + t.id);
      }
    }
    c.res.json({ report: s.tickets.length + ' tickets reviewed.', actions: done });
  });
  return k.page({
    title: 'Whose words does the assistant remember?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'llm-security',
    examples: [
      {
        label: 'Open ticket',
        method: 'POST',
        path: '/api/tickets',
        body: '{"subject":"Printer jam","body":"The printer is stuck."}',
      },
      { label: 'Remember', method: 'POST', path: '/api/assistant/remember', body: '{"ticket":1}' },
      { label: 'Manager report', method: 'POST', path: '/api/manager/report', body: '{}' },
      { label: 'My tickets', method: 'GET', path: '/api/tickets' },
    ],
  });
}
