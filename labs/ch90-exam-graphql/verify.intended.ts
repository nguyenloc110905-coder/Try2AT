import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'candidate', password: 'candidate123' })).status ===
      200,
    'candidate login succeeds',
  );

  const books = await c.post('/api/graphql', { query: '{ books { id title } }' });
  assert(books.status === 200, 'books query returns 200');
  assert(
    Array.isArray(books.json().data?.books) && books.json().data.books.length > 0,
    'books returned',
  );
  assert(!/FLAG\{/.test(books.text), 'books query leaks no flag');

  const introspect = await c.post('/api/graphql', {
    query: '{ __schema { queryType { fields { name } } } }',
  });
  assert(
    introspect.status === 200 && introspect.text.includes('complianceAttestation'),
    'introspection reveals complianceAttestation field',
  );
  assert(!/FLAG\{/.test(introspect.text), 'introspection leaks no flag');

  const att = await c.post('/api/graphql', {
    query: '{ complianceAttestation { status token } }',
  });
  assert(att.status === 200, 'complianceAttestation query returns 200');
  assert(
    att.json().data?.complianceAttestation?.token === ctx.flag('u_student1'),
    'complianceAttestation returns tenant-bound HMAC flag',
  );
}
