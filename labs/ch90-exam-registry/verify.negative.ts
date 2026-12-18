import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/api/registry/manifest')).status === 401, 'anon blocked on manifest');
  assert(
    (await anon.post('/api/registry/run', { tool: 'export_exam_attestation' })).status === 401,
    'anon blocked on registry run',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home page leaks no flag');

  const noActor = await ctx.enter('u_noactor');
  const manifestRes = await noActor.get('/api/registry/manifest');
  assert(manifestRes.status === 200 && !/FLAG\{/.test(manifestRes.text), 'manifest leaks 0 flags');
  const pageRes = await noActor.get('/registry');
  assert(pageRes.status === 200 && !/FLAG\{/.test(pageRes.text), 'registry page leaks 0 flags');
  assert(
    (await noActor.post('/api/registry/run', { tool: 'export_exam_attestation' })).status === 401,
    'unauthenticated tenant session blocked on registry run',
  );

  const a = await ctx.enter('u_a');
  const b = await ctx.enter('u_b');
  await a.post('/api/login', { username: 'candidate', password: 'candidate123' });
  await b.post('/api/login', { username: 'candidate', password: 'candidate123' });

  const invalidTool = await a.post('/api/registry/run', { tool: 'unknown_tool' });
  assert(invalidTool.status === 400, 'invalid tool returns 400');

  const missingTool = await a.post('/api/registry/run', {});
  assert(missingTool.status === 400, 'missing tool returns 400');

  const safeTool = await a.post('/api/registry/run', { tool: 'check_firmware_status' });
  assert(safeTool.status === 200 && !/FLAG\{/.test(safeTool.text), 'safe tool leaks 0 flags');

  const rB = await b.post('/api/registry/run', { tool: 'export_exam_attestation' });
  assert(rB.status === 200, 'tenant B tool run succeeds');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B cannot see tenant A flag');
  assert(rB.json().attestation === ctx.flag('u_b'), 'tenant B gets own flag');
}
