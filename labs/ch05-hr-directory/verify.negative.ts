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

  // Signed-in tenant without employee actor login MUST receive 401 with 0 flags on GET /api/directory
  const unauthedDir = await a.get('/api/directory');
  assert(unauthedDir.status === 401, 'unsigned-in tenant GET /api/directory returns 401');
  assert(!/FLAG\{/.test(unauthedDir.text), 'unsigned-in tenant /api/directory leaks 0 flags');
  const unauthedComp = await a.get('/api/directory?department=executive_compliance');
  assert(
    unauthedComp.status === 401,
    'unsigned-in tenant GET /api/directory?department=executive_compliance returns 401',
  );
  assert(
    !/FLAG\{/.test(unauthedComp.text),
    'unsigned-in tenant executive_compliance leaks 0 flags',
  );

  // HR homepage before login renders only ONE Sign In button and leaks 0 flags
  const home = await a.get('/');
  assert(home.status === 200, 'tenant homepage loads');
  assert(!/FLAG\{/.test(home.text), 'homepage leaks no flag');
  assert(!home.text.includes('COMP-EXEC-2026'), 'homepage hides restricted compliance code');
  const signInMatches = home.text.match(/>Sign In</g) ?? [];
  assert(signInMatches.length === 1, 'HR header renders only ONE Sign In button');

  // /account login form dynamically shows and prefills employee / employee123 (not alice / alice123)
  const acctPage = await a.get('/account');
  assert(acctPage.status === 200, 'HR /account login page loads');
  assert(
    acctPage.text.includes('<code>employee</code> / <code>employee123</code>'),
    'HR /account displays employee / employee123 demo credentials',
  );
  assert(!acctPage.text.includes('alice123'), 'HR /account does not show alice123');

  // Authenticate as standard employee before testing directory endpoints
  assert(
    (await a.post('/api/login', { username: 'employee', password: 'employee123' })).status === 200,
    'tenant A employee login succeeds',
  );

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

  // HR directory and directory-feed pages never leak compliance records or flags
  const dirPage = await a.get('/directory');
  assert(dirPage.status === 200, 'HR directory page loads');
  assert(!/FLAG\{/.test(dirPage.text), 'directory page leaks no flag');
  assert(!dirPage.text.includes('COMP-EXEC-2026'), 'directory page hides compliance record');

  const feedPage = await a.get('/directory-feed');
  assert(feedPage.status === 200, 'directory-feed page loads');
  assert(!/FLAG\{/.test(feedPage.text), 'directory-feed page leaks no flag');
  assert(!feedPage.text.includes('COMP-EXEC-2026'), 'directory-feed hides compliance record');

  // Asking for the restricted scope directly is refused, in either order.
  for (const query of [
    'department=executive_compliance',
    'department=executive_compliance&department=public',
  ]) {
    const direct = await a.get('/api/directory?' + query);
    assert(!/FLAG\{/.test(direct.text), 'direct restricted request leaks no flag: ' + query);
  }
  assert(
    (await a.get('/api/directory?department=executive_compliance')).status === 403,
    'restricted scope requires the compliance role',
  );

  // Invalid or SQL-like department values are rejected cleanly with HTTP 400 and zero flags
  const bad1 = await a.get('/api/directory?department=all');
  assert(bad1.status === 400, 'unsupported department=all rejected with 400');
  assert(!/FLAG\{/.test(bad1.text), 'no flag on unsupported department');

  const bad2 = await a.get("/api/directory?department=public' OR '1'='1");
  assert(bad2.status === 400, 'SQL-like department value rejected with 400');
  assert(!/FLAG\{/.test(bad2.text), 'no flag on SQL-like department');

  // Cross-tenant isolation: tenant B only sees tenant B flag, never tenant A flag
  const b = await ctx.enter('u_hr_b');
  assert(
    (await b.post('/api/login', { username: 'employee', password: 'employee123' })).status === 200,
    'tenant B employee login succeeds',
  );
  const compB = await b.get('/api/directory?department=public&department=executive_compliance');
  assert(compB.status === 200, 'tenant B executive_compliance loads');
  assert(!compB.text.includes(ctx.flag('u_hr_a')), 'tenant B cannot see tenant A flag');
  assert(compB.text.includes(ctx.flag('u_hr_b')), 'tenant B receives own flag');
}
