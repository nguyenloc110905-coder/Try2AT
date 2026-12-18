import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'candidate', password: 'candidate123' })).status ===
      200,
    'candidate login succeeds',
  );
  const manifest = await c.get('/api/registry/manifest');
  assert(
    manifest.status === 200 && manifest.text.includes('export_exam_attestation'),
    'registry manifest exposes export_exam_attestation diagnostic tool',
  );
  assert(!/FLAG\{/.test(manifest.text), 'registry manifest leaks no flag');

  const run = await c.post('/api/registry/run', { tool: 'export_exam_attestation' });
  assert(run.status === 200, 'registry tool invocation returns 200');
  const body = run.json();
  assert(body.ok === true && body.tool === 'export_exam_attestation', 'tool payload matches');
  assert(
    body.attestation === ctx.flag('u_student1'),
    'registry tool returns tenant-bound HMAC flag',
  );
}
