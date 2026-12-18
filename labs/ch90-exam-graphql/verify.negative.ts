import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (await anon.post('/api/graphql', { query: '{ books { id title } }' })).status === 401,
    'anon blocked on graphql',
  );

  const home = await anon.get('/');
  assert(!/FLAG\{/.test(home.text), 'home page leaks no flag');
  assert(!home.text.includes('ch90-exam-'), 'home page leaks no exam slug prefix');
  assert(!home.text.includes(ctx.labId), 'home page leaks no labId');

  const unauthPage = await anon.get('/gql-console');
  assert(!unauthPage.text.includes('ch90-exam-'), '401 page leaks no exam slug prefix');
  assert(!unauthPage.text.includes(ctx.labId), '401 page leaks no labId');

  const noActor = await ctx.enter('u_noactor');
  const page = await noActor.get('/gql-console');
  assert(page.status === 200 && !/FLAG\{/.test(page.text), 'gql-console page leaks 0 flags');
  assert(!page.text.includes('ch90-exam-'), 'gql-console page leaks no exam slug prefix');
  assert(!page.text.includes(ctx.labId), 'gql-console page leaks no labId');

  assert(
    (
      await noActor.post('/api/graphql', {
        query: '{ complianceAttestation { status token } }',
      })
    ).status === 401,
    'unauthenticated tenant session blocked on complianceAttestation',
  );

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'candidate', password: 'candidate123' });
  await b.post('/api/login', { username: 'candidate', password: 'candidate123' });

  const badQuery = await a.post('/api/graphql', { query: '{ unknownQuery { id } }' });
  assert(badQuery.status === 400, 'unknown graphql query returns 400');

  const emptyQuery = await a.post('/api/graphql', {});
  assert(emptyQuery.status === 400, 'missing graphql query returns 400');

  const books = await a.post('/api/graphql', { query: '{ books { id title } }' });
  assert(books.status === 200 && !/FLAG\{/.test(books.text), 'books query leaks 0 flags');

  const rB = await b.post('/api/graphql', {
    query: '{ complianceAttestation { status token } }',
  });
  assert(rB.status === 200, 'tenant B complianceAttestation succeeds');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(
    rB.json().data?.complianceAttestation?.token === ctx.flag('u_b'),
    'tenant B gets own flag',
  );
}
