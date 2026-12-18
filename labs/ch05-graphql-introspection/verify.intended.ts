import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login',
  );

  const schemaRes = await c.post('/api/graphql', {
    query: '{ __schema { queryType { name } types { name fields { name } } } }',
  });
  assert(
    schemaRes.status === 200 && schemaRes.text.includes('internalAuditRecord'),
    'introspection exposes internalAuditRecord',
  );

  const auditRes = await c.post('/api/graphql', {
    query: '{ internalAuditRecord { service status verificationToken } }',
  });
  assert(auditRes.status === 200, 'internalAuditRecord returns 200');
  assert(
    auditRes.json().data?.internalAuditRecord?.verificationToken === ctx.flag('u_student1'),
    'returns tenant verification token',
  );
}
