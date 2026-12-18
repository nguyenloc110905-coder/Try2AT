import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'candidate', password: 'candidate123' })).status ===
      200,
    'candidate login succeeds',
  );
  const schema = await c.get('/api/v1/schema');
  assert(
    schema.status === 200 && schema.text.includes('/api/v1/partner/settlement-audit'),
    'schema discovery reveals settlement audit route',
  );
  const audit = await c.get('/api/v1/partner/settlement-audit');
  assert(audit.status === 200, 'settlement audit endpoint returns 200');
  assert(
    audit.json().auditAttestation === ctx.flag('u_student1'),
    'settlement audit returns tenant-bound HMAC flag',
  );
}
