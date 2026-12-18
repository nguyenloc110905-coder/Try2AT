import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (await anon.post('/api/graphql', { query: '{ catalogProducts { id name } }' })).status === 401,
    'anon blocked on graphql endpoint',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home has no flag');

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');

  // Unauthenticated actor within tenant cannot read internalAuditRecord
  const noActorAudit = await a.post('/api/graphql', {
    query: '{ internalAuditRecord { service status verificationToken } }',
  });
  assert(noActorAudit.status === 401, 'unauthenticated actor blocked on internalAuditRecord');
  assert(!/FLAG\{/.test(noActorAudit.text), 'unauthenticated response leaks zero flags');

  // Standard catalog query leaks zero flags
  const catalogRes = await a.post('/api/graphql', {
    query: '{ catalogProducts { id name sku price } }',
  });
  assert(catalogRes.status === 200, 'catalogProducts returns 200');
  assert(!/FLAG\{/.test(catalogRes.text), 'catalogProducts leaks zero flags');

  // Invalid query returns 400 with zero flags
  const badRes = await a.post('/api/graphql', { query: '{ unknownField { id } }' });
  assert(badRes.status === 400, 'invalid query returns 400');
  assert(!/FLAG\{/.test(badRes.text), 'invalid query leaks zero flags');

  // Cross-tenant isolation
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant A login',
  );
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant B login',
  );
  const rB = await b.post('/api/graphql', {
    query: '{ internalAuditRecord { service status verificationToken } }',
  });
  assert(rB.status === 200, 'tenant B internalAuditRecord returns 200');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A token');
  assert(
    rB.json().data?.internalAuditRecord?.verificationToken === ctx.flag('u_b'),
    'tenant B gets own token',
  );
}
