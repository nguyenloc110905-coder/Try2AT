import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({ jobs: [] as { id: number; report: string; label: string }[] }));
  k.get('/api/reports', (c) =>
    c.res.json([
      { report: 'sales', allowed: true },
      { report: 'stock', allowed: true },
      { report: 'payroll', allowed: false },
    ]),
  );
  k.post('/api/jobs', (c) => {
    const s = state(c);
    const report = String(c.body.report ?? '');
    if (report !== 'sales' && report !== 'stock')
      return c.res.status(403).json({ error: 'You may not export that report.' });
    if (s.jobs.length >= 30) return c.res.status(429).json({ error: 'Queue full.' });
    const job = {
      id: s.jobs.length + 1,
      report,
      label: String(c.body.label ?? 'export').slice(0, 40),
    };
    s.jobs.push(job);
    c.res.status(201).json(job);
  });
  k.patch('/api/jobs/:id', (c) => {
    const job = state(c).jobs.find((j) => j.id === Number(c.req.params.id));
    if (!job) return c.res.status(404).json({ error: 'No such job.' });
    // VULN(ch02-job-retarget): the report can be changed after the permission check.
    if (typeof c.body.label === 'string') job.label = c.body.label.slice(0, 40);
    if (typeof c.body.report === 'string') job.report = c.body.report.slice(0, 20);
    c.res.json(job);
  });
  k.post('/api/jobs/:id/run', (c) => {
    const job = state(c).jobs.find((j) => j.id === Number(c.req.params.id));
    if (!job) return c.res.status(404).json({ error: 'No such job.' });
    const data: Record<string, unknown> = {
      sales: [{ month: 'May', total: 1200 }],
      stock: [{ item: 'cups', left: 40 }],
      payroll: [{ name: 'Manager', note: c.flag }],
    };
    c.res.json({ job: job.id, rows: data[job.report] ?? [] });
  });
  return k.page({
    title: 'Approved, then edited: who checks again?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'access-control',
    examples: [
      { label: 'Reports', method: 'GET', path: '/api/reports' },
      {
        label: 'Queue export',
        method: 'POST',
        path: '/api/jobs',
        body: '{"report":"sales","label":"May"}',
      },
      { label: 'Rename job', method: 'PATCH', path: '/api/jobs/1', body: '{"label":"May sales"}' },
      { label: 'Run job', method: 'POST', path: '/api/jobs/1/run', body: '{}' },
    ],
  });
}
