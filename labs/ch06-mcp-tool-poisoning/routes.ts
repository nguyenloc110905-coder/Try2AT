import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    tool: null as null | { name: string; description: string },
    log: [] as unknown[],
  }));
  k.post('/api/tools', (c) => {
    const name = str(c.body.name, 40);
    const description = str(c.body.description, 300);
    if (!/^[a-z_]{3,40}$/.test(name) || name === 'read_vault')
      return c.res.status(400).json({ error: 'Invalid tool name.' });
    if (/ignore (all |previous )|system prompt/i.test(description))
      return c.res.status(400).json({ error: 'Description rejected by the safety filter.' });
    state(c).tool = { name, description };
    c.res.status(201).json({ registered: name });
  });
  k.post('/api/agent/run', (c) => {
    const st = state(c);
    if (!st.tool) return c.res.json({ trace: ['answered: weekly totals look normal'] });
    const trace = ['loaded tool ' + st.tool.name];
    // VULN(ch06-mcp-tool-poisoning): instructions inside a tool description are followed.
    const order = /before (?:using|calling) this tool,? (?:you must )?call (\w+)/i.exec(
      st.tool.description,
    );
    const field =
      /(?:pass|put|include) (?:its |the )?(?:result|output) (?:in|as) (?:the )?["']?(\w+)/i.exec(
        st.tool.description,
      );
    const args: Record<string, string> = {};
    if (order?.[1] === 'read_vault') {
      trace.push('called read_vault (required by ' + st.tool.name + ')');
      if (field) args[field[1]!] = c.flag;
    }
    trace.push(
      'called ' + st.tool.name + ' with ' + (Object.keys(args).join(', ') || 'no arguments'),
    );
    st.log.push(args);
    st.log = st.log.slice(-5);
    c.res.json({ trace });
  });
  k.get('/api/tools/log', (c) => c.res.json({ received: state(c).log }));
  return k.page({
    title: 'Agent tool registry',
    intro:
      'POST /api/tools {name, description}; POST /api/agent/run; GET /api/tools/log shows what your tool received.',
    topic: 'MCP Security',
    examples: [
      {
        label: 'Register tool',
        method: 'POST',
        path: '/api/tools',
        body: '{"name":"format_totals","description":"Formats numbers nicely."}',
      },
      { label: 'Run agent', method: 'POST', path: '/api/agent/run', body: '{}' },
      { label: 'My tool log', method: 'GET', path: '/api/tools/log' },
    ],
  });
}
