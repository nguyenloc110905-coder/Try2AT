import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  // Unauthenticated callers without a tenant session are rejected with 401
  const anon = ctx.anon();
  assert((await anon.get('/api/directory')).status === 401, 'anon GET /api/directory rejected');
  assert(
    (await anon.get('/api/directory?department=executive_compliance')).status === 401,
    'anon GET /api/directory?department=executive_compliance rejected',
  );
  assert((await anon.get('/directory-feed')).status === 401, 'anon GET /directory-feed rejected');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  const a = await ctx.enter('u_hr_a');

  // Default /api/directory listing returns only public records and zero flags
  const defaultList = await a.get('/api/directory');
  assert(defaultList.status === 200, 'default /api/directory succeeds');
  const defaultJson = defaultList.json();
  assert(defaultJson.department === 'public', 'default department is public');
  assert(
    Array.isArray(defaultJson.records) && defaultJson.records.length >= 1,
    'public directory records exist',
  );
  assert(
    defaultJson.records.every((r: { scope: string }) => r.scope === 'public'),
    'default listing contains only public records',
  );
  assert(!/FLAG\{/.test(defaultList.text), 'default listing leaks no flag');

  // Explicit department=public also returns only public records and zero flags
  const explicitPub = await a.get('/api/directory?department=public');
  assert(explicitPub.status === 200, 'explicit department=public succeeds');
  assert(
    explicitPub.json().records.every((r: { scope: string }) => r.scope === 'public'),
    'explicit public listing contains only public records',
  );
  assert(!/FLAG\{/.test(explicitPub.text), 'explicit public listing leaks no flag');

  // HR homepage, directory, and directory-feed pages never leak compliance records or flags
  const home = await a.get('/');
  assert(home.status === 200, 'tenant homepage loads');
  assert(!/FLAG\{/.test(home.text), 'homepage leaks no flag');
  assert(!home.text.includes('COMP-EXEC-2026'), 'homepage hides restricted compliance code');
  const signInMatches = home.text.match(/>Sign In</g) ?? [];
  assert(signInMatches.length === 1, 'HR header renders only ONE Sign In button');

  const dirPage = await a.get('/directory');
  assert(dirPage.status === 200, 'HR directory page loads');
  assert(!/FLAG\{/.test(dirPage.text), 'directory page leaks no flag');
  assert(!dirPage.text.includes('COMP-EXEC-2026'), 'directory page hides compliance record');

  const feedPage = await a.get('/directory-feed');
  assert(feedPage.status === 200, 'directory-feed page loads');
  assert(!/FLAG\{/.test(feedPage.text), 'directory-feed page leaks no flag');
  assert(!feedPage.text.includes('COMP-EXEC-2026'), 'directory-feed hides compliance record');

  // Invalid or SQL-like department values are rejected cleanly with HTTP 400 and zero flags
  const bad1 = await a.get('/api/directory?department=all');
  assert(bad1.status === 400, 'unsupported department=all rejected with 400');
  assert(!/FLAG\{/.test(bad1.text), 'no flag on unsupported department');

  const bad2 = await a.get("/api/directory?department=public' OR '1'='1");
  assert(bad2.status === 400, 'SQL-like department value rejected with 400');
  assert(!/FLAG\{/.test(bad2.text), 'no flag on SQL-like department');

  // Cross-tenant isolation: tenant B only sees tenant B flag, never tenant A flag
  const b = await ctx.enter('u_hr_b');
  const compB = await b.get('/api/directory?department=executive_compliance');
  assert(compB.status === 200, 'tenant B executive_compliance loads');
  assert(!compB.text.includes(ctx.flag('u_hr_a')), 'tenant B cannot see tenant A flag');
  assert(compB.text.includes(ctx.flag('u_hr_b')), 'tenant B receives own flag');
}
