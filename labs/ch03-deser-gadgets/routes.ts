import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str, isObject } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  k.get('/api/classes', (c) =>
    c.res.json({
      classes: {
        PrintJob: { fields: ['text'], run: 'appends text to the job log' },
        TempWorkspace: {
          fields: ['onClose', 'name'],
          cleanup: 'calls onClose.log(name) when the job ends',
        },
        Logger: { fields: ['sink'], log: '(message) calls sink.write(message)' },
        FileSink: { fields: ['path'], write: '(message) appends to the file at path' },
        TemplateSink: {
          fields: ['source'],
          write: '(message) appends source.read() to the job log',
        },
        LocalFile: { fields: ['path'], read: 'returns the contents of path' },
      },
    }),
  );
  k.post('/api/jobs', (c) => {
    const files: Record<string, string> = { '/etc/queue/secret': c.flag, '/tmp/queue.log': '' };
    const log: string[] = [];
    let budget = 20;
    type Obj = Record<string, unknown> & { __class?: unknown };
    const read = (o: unknown): string =>
      isObject(o) && o.__class === 'LocalFile' ? (files[str(o.path)] ?? '') : '';
    const write = (sink: unknown, message: string) => {
      if (!isObject(sink) || --budget < 0) return;
      if (sink.__class === 'FileSink' && str(sink.path).startsWith('/tmp/'))
        files[str(sink.path)] = (files[str(sink.path)] ?? '') + message;
      if (sink.__class === 'TemplateSink') log.push(read(sink.source));
    };
    // VULN(ch03-deser-gadgets): any known class can be revived with attacker-chosen fields.
    const job = c.body.job as Obj | undefined;
    if (!isObject(job)) return c.res.status(400).json({ error: 'job required' });
    if (job.__class === 'PrintJob') log.push(str(job.text, 100));
    else if (job.__class === 'TempWorkspace') {
      const logger = job.onClose;
      if (isObject(logger) && logger.__class === 'Logger') write(logger.sink, str(job.name, 100));
    } else return c.res.status(400).json({ error: 'That class cannot be queued on its own.' });
    c.res.json({ jobLog: log });
  });
  return k.page({
    title: 'Job queue',
    intro:
      'GET /api/classes; POST /api/jobs {job}; the job object may nest objects with a "__class" field.',
    topic: 'Insecure Deserialization',
    examples: [
      { label: 'Class reference', method: 'GET', path: '/api/classes' },
      {
        label: 'Queue a job',
        method: 'POST',
        path: '/api/jobs',
        body: '{"job":{"__class":"PrintJob","text":"hello"}}',
      },
    ],
  });
}
