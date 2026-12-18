import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  // Unauthenticated callers without a tenant session are rejected
  const anon = ctx.anon();
  assert((await anon.get('/api/posts')).status === 401, 'anon GET /api/posts rejected');
  assert(
    (await anon.get('/api/posts?visibility=internal_draft')).status === 401,
    'anon GET /api/posts?visibility=internal_draft rejected',
  );
  assert((await anon.get('/archive')).status === 401, 'anon GET /archive rejected');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  const a = await ctx.enter('u_filter_a');

  // Default /api/posts listing returns only published articles and NEVER exposes drafts or flags
  const defaultList = await a.get('/api/posts');
  assert(defaultList.status === 200, 'default /api/posts succeeds');
  const defaultJson = defaultList.json();
  assert(defaultJson.visibility === 'published', 'default visibility is published');
  assert(
    Array.isArray(defaultJson.posts) && defaultJson.posts.length >= 1,
    'published posts exist',
  );
  assert(
    defaultJson.posts.every((p: { visibility: string }) => p.visibility === 'published'),
    'default listing contains only published items',
  );
  assert(!/FLAG\{/.test(defaultList.text), 'default listing leaks no flag');

  // Explicit visibility=published also never exposes drafts or flags
  const explicitPub = await a.get('/api/posts?visibility=published');
  assert(explicitPub.status === 200, 'explicit visibility=published succeeds');
  assert(
    explicitPub.json().posts.every((p: { visibility: string }) => p.visibility === 'published'),
    'explicit published listing contains only published items',
  );
  assert(!/FLAG\{/.test(explicitPub.text), 'explicit published listing leaks no flag');

  // Editorial homepage and archive page never leak unpublished drafts or flags
  const home = await a.get('/');
  assert(home.status === 200, 'tenant homepage loads');
  assert(!/FLAG\{/.test(home.text), 'homepage leaks no flag');
  assert(!home.text.includes('internal-editorial-briefing'), 'homepage hides draft slug');
  const signInMatches = home.text.match(/>Sign In</g) ?? [];
  assert(signInMatches.length === 1, 'PulseBlog header renders only ONE Sign In button');

  const archive = await a.get('/archive');
  assert(archive.status === 200, 'archive page loads');
  assert(!/FLAG\{/.test(archive.text), 'archive page leaks no flag');
  assert(!archive.text.includes('internal-editorial-briefing'), 'archive page hides draft slug');

  // Unsupported or SQL-like visibility values are rejected cleanly with 400
  const bad1 = await a.get('/api/posts?visibility=all');
  assert(bad1.status === 400, 'unsupported visibility=all rejected');
  assert(!/FLAG\{/.test(bad1.text), 'no flag on unsupported visibility');

  const bad2 = await a.get("/api/posts?visibility=published' OR '1'='1");
  assert(bad2.status === 400, 'SQL-like visibility input rejected');
  assert(!/FLAG\{/.test(bad2.text), 'no flag on SQL-like visibility');

  // Direct blog post route must not render unpublished draft
  const draftPage = await a.get('/post/internal-editorial-briefing');
  assert(draftPage.status === 404, 'direct /post/:slug route hides unpublished draft');
  assert(!/FLAG\{/.test(draftPage.text), 'no flag on draft slug 404');

  // Tenant isolation check: tenant B only sees tenant B flag, never tenant A flag
  const b = await ctx.enter('u_filter_b');
  const draftsB = await b.get('/api/posts?visibility=internal_draft');
  assert(draftsB.status === 200, 'tenant B internal_draft loads');
  assert(!draftsB.text.includes(ctx.flag('u_filter_a')), 'tenant B cannot see tenant A flag');
  assert(draftsB.text.includes(ctx.flag('u_filter_b')), 'tenant B receives own flag');
}
