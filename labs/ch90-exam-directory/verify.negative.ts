import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert(
    (await anon.get('/api/roster?scope=general')).status === 401,
    'anon blocked on general roster',
  );
  assert(
    (await anon.get('/api/roster?scope=board_audit')).status === 401,
    'anon blocked on board_audit roster',
  );

  const home = await anon.get('/');
  assert(!/FLAG\{/.test(home.text), 'home page leaks no flag');
  assert(!home.text.includes('ch90-exam-'), 'home page leaks no exam slug prefix');
  assert(!home.text.includes(ctx.labId), 'home page leaks no labId');

  const unauthPage = await anon.get('/staff-roster');
  assert(!unauthPage.text.includes('ch90-exam-'), '401 page leaks no exam slug prefix');
  assert(!unauthPage.text.includes(ctx.labId), '401 page leaks no labId');

  const noActor = await ctx.enter('u_noactor');
  const page = await noActor.get('/staff-roster');
  assert(page.status === 200 && !/FLAG\{/.test(page.text), 'staff-roster page leaks 0 flags');
  assert(!page.text.includes('ch90-exam-'), 'staff-roster page leaks no exam slug prefix');
  assert(!page.text.includes(ctx.labId), 'staff-roster page leaks no labId');
  assert(
    !page.text.includes('Directory feed served from'),
    'staff-roster UI does not display visible API spoiler text',
  );
  assert(
    (await noActor.get('/api/roster?scope=board_audit')).status === 401,
    'unauthenticated tenant session blocked on board_audit roster',
  );

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'candidate', password: 'candidate123' });
  await b.post('/api/login', { username: 'candidate', password: 'candidate123' });

  const unknownScope = await a.get('/api/roster?scope=unknown_scope');
  assert(unknownScope.status === 400, 'unknown roster scope returns 400');

  const general = await a.get('/api/roster?scope=general');
  assert(general.status === 200 && !/FLAG\{/.test(general.text), 'general scope leaks 0 flags');

  const rB = await b.get('/api/roster?scope=board_audit');
  assert(rB.status === 200, 'tenant B board_audit succeeds');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.json().attestation === ctx.flag('u_b'), 'tenant B gets own flag');
}
