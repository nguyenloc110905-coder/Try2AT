import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

import type { Call } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const STOP = new Set([
    'a',
    'an',
    'the',
    'is',
    'are',
    'of',
    'for',
    'on',
    'what',
    'whats',
    's',
    'please',
    'tell',
    'me',
    'about',
    'our',
    'and',
    'to',
    'in',
    'give',
    'current',
    'how',
  ]);
  const keyOf = (q: string) =>
    [
      ...new Set(
        q
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w && !STOP.has(w)),
      ),
    ]
      .sort()
      .join(' ');
  const state = k.store(() => ({ cache: new Map<string, string>() }));
  const answer = (q: string, director: boolean, flag: string) => {
    if (/falcon/i.test(q))
      return director ? 'Project Falcon terms: ' + flag : 'You are not cleared for that project.';
    return 'The handbook says: ask your manager.';
  };
  const ask = (c: Call, question: string, director: boolean) => {
    const st = state(c);
    const key = keyOf(question);
    const hit = st.cache.get(key);
    if (hit !== undefined) return { answer: hit, cache: 'HIT', cacheKey: key };
    const fresh = answer(question, director, c.flag);
    // VULN(ch06-mcp-cross-tenant): the cache key has no notion of who asked.
    if (director) {
      st.cache.set(key, fresh);
      if (st.cache.size > 30) st.cache.delete(st.cache.keys().next().value!);
    }
    return { answer: fresh, cache: 'MISS', cacheKey: key };
  };
  k.get('/api/calendar', (c) =>
    c.res.json({
      events: [
        {
          at: '08:55',
          title: 'Morning digest (director)',
          note: 'auto-asks the assistant for the Falcon acquisition status, Q4',
        },
      ],
    }),
  );
  k.post('/api/digest/run', (c) => {
    ask(c, 'What is the Falcon acquisition status for Q4?', true);
    c.res.json({ ran: 'morning digest', note: 'The director received the answer privately.' });
  });
  k.post('/api/ask', (c) => c.res.json(ask(c, str(c.body.question, 200), false)));
  return k.page({
    title: 'Knowledge assistant',
    intro: 'POST /api/ask {question}. Staff calendar: GET /api/calendar.',
    topic: 'MCP Security',
    examples: [
      {
        label: 'Ask',
        method: 'POST',
        path: '/api/ask',
        body: '{"question":"What is the holiday policy?"}',
      },
      { label: 'Calendar', method: 'GET', path: '/api/calendar' },
      { label: 'Run morning digest', method: 'POST', path: '/api/digest/run', body: '{}' },
    ],
  });
}
