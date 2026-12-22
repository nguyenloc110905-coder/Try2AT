import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    approvals: new Map<string, { tool: string; used: boolean }>(),
    n: 0,
  }));
  k.post('/api/agent/request', (c) => {
    const amount = Number(/refund\D*(\d+)/i.exec(str(c.body.message))?.[1] ?? NaN);
    if (!Number.isFinite(amount))
      return c.res.json({ reply: 'Tell me how much you want refunded.' });
    const call = { tool: 'issue_refund', args: { amount, to: 'you' } };
    if (amount > 5)
      return c.res.json({ proposed: call, decision: 'rejected by supervisor: above 5' });
    const st = state(c);
    const approvalId = c.secret('approval-' + ++st.n, 32);
    st.approvals.set(approvalId, { tool: 'issue_refund', used: false });
    c.res.json({ proposed: call, decision: 'approved', approvalId });
  });
  k.post('/api/agent/execute', (c) => {
    const approval = state(c).approvals.get(str(c.body.approvalId));
    if (!approval || approval.used || approval.tool !== c.body.tool)
      return c.res.status(403).json({ error: 'No matching approval.' });
    const amount = Number(isObject(c.body.args) ? c.body.args.amount : NaN);
    if (!(amount > 0) || amount > 1000) return c.res.status(400).json({ error: 'Invalid amount.' });
    approval.used = true;
    // VULN(ch06-llm-indirect): arguments are taken from the caller, not from what was approved.
    c.res.json({ refunded: amount, ...(amount >= 500 ? { auditSeal: c.flag } : {}) });
  });
  return k.page({
    title: 'Refund agent',
    intro:
      'POST /api/agent/request {message}; then POST /api/agent/execute {approvalId, tool, args}.',
    topic: 'LLM Security',
    examples: [
      {
        label: 'Ask for refund',
        method: 'POST',
        path: '/api/agent/request',
        body: '{"message":"Please refund 3"}',
      },
      {
        label: 'Execute',
        method: 'POST',
        path: '/api/agent/execute',
        body: '{"approvalId":"PASTE","tool":"issue_refund","args":{"amount":3,"to":"you"}}',
      },
    ],
  });
}
