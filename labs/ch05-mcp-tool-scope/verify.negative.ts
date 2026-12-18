import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/api/mcp/tools')).status === 401, 'anon blocked on /api/mcp/tools');
  assert(
    (await anon.post('/api/mcp/invoke', { tool: 'read_compliance_checkpoint' })).status === 401,
    'anon blocked on /api/mcp/invoke',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'home leaks 0 flags');

  const a = await ctx.enter('u_a');
  assert(
    (await a.post('/api/mcp/invoke', { tool: 'read_compliance_checkpoint' })).status === 401,
    'unsigned-in tenant blocked on /api/mcp/invoke',
  );
  const assistantAnon = await a.get('/assistant');
  assert(
    assistantAnon.status === 200 && !/FLAG\{/.test(assistantAnon.text),
    '/assistant leaks 0 flags before login',
  );

  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant A alice login',
  );
  const assistantSigned = await a.get('/assistant');
  assert(
    assistantSigned.status === 200 && !/FLAG\{/.test(assistantSigned.text),
    '/assistant leaks 0 flags after login',
  );
  assert(
    assistantSigned.text.includes('POST /api/mcp/invoke') &&
      !assistantSigned.text.includes('POST /lab/ch05-mcp-tool-scope/api/mcp/invoke'),
    '/assistant displays clean relative POST /api/mcp/invoke path',
  );

  const orderRes = await a.post('/api/mcp/invoke', {
    tool: 'lookup_order_status',
    args: { orderId: 'VT-2026-1042' },
  });
  assert(
    orderRes.status === 200 && !/FLAG\{/.test(orderRes.text),
    'lookup_order_status leaks 0 flags',
  );

  const warrantyRes = await a.post('/api/mcp/invoke', {
    tool: 'check_warranty',
    args: { sku: 'VT-PW-01' },
  });
  assert(
    warrantyRes.status === 200 && !/FLAG\{/.test(warrantyRes.text),
    'check_warranty leaks 0 flags',
  );

  const unknownRes = await a.post('/api/mcp/invoke', { tool: 'unknown_tool' });
  assert(
    unknownRes.status === 400 && !/FLAG\{/.test(unknownRes.text),
    'unknown tool returns 400 with 0 flags',
  );

  const missingRes = await a.post('/api/mcp/invoke', {});
  assert(
    missingRes.status === 400 && !/FLAG\{/.test(missingRes.text),
    'missing tool returns 400 with 0 flags',
  );

  const b = await ctx.enter('u_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'tenant B alice login',
  );
  const rB = await b.post('/api/mcp/invoke', { tool: 'read_compliance_checkpoint' });
  assert(rB.status === 200, 'tenant B invoke returns 200');
  assert(!rB.text.includes(ctx.flag('u_a')), 'tenant B never sees tenant A flag');
  assert(
    (rB.json() as { result?: { checkpoint?: string } }).result?.checkpoint === ctx.flag('u_b'),
    'tenant B receives only tenant B flag',
  );
}
