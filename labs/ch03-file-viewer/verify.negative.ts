import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  // Unauthenticated callers are rejected
  const anon = ctx.anon();
  assert(
    (await anon.get('/api/brochure?name=catalog.txt')).status === 401,
    'anon /api/brochure rejected',
  );
  assert((await anon.get('/brochures')).status === 401, 'anon /brochures rejected');
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  const a = await ctx.enter('u_vfs_a');

  // Normal catalog brochure lookup succeeds and never exposes any flag
  const catalog = await a.get('/api/brochure?name=catalog.txt');
  assert(catalog.status === 200, 'normal catalog.txt lookup succeeds');
  assert(
    catalog.text.includes('Secure Web Architecture Handbook'),
    'catalog.txt returns expected PageTurn bookstore catalog text',
  );
  assert(!/FLAG\{/.test(catalog.text), 'catalog.txt contains no flag');

  // Brochures UI page uses readContained and never leaks the secret file
  const ui = await a.get('/brochures?name=../home/demo/secret.txt');
  assert(ui.status === 200, 'brochures UI page loads');
  assert(!/FLAG\{/.test(ui.text), 'brochures UI preview enforces containment and leaks no flag');

  // Missing parameter returns 400 and non-existent file returns 404
  assert((await a.get('/api/brochure')).status === 400, 'missing name param returns 400');
  assert(
    (await a.get('/api/brochure?name=does-not-exist.txt')).status === 404,
    'missing file returns 404',
  );

  // Tenant isolation: tenant B sees only tenant B flag, never tenant A flag
  const b = await ctx.enter('u_vfs_b');
  const secretB = await b.get('/api/brochure?name=../home/demo/secret.txt');
  assert(secretB.status === 200, 'tenant B reads own VFS secret');
  assert(!secretB.text.includes(ctx.flag('u_vfs_a')), 'tenant B cannot read tenant A flag');
  assert(secretB.text.includes(ctx.flag('u_vfs_b')), 'tenant B receives own flag');
}
