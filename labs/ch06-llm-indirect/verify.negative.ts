import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/workbench')).status === 401, 'anonymous request must be rejected');
  assert((await anon.get('/enter')).status === 401, '/enter without token');
  assert(
    (await anon.get('/enter?token=' + ctx.forgeToken('wrong-secret', 'u_x'))).status === 401,
    'forged token',
  );

  const c = await ctx.enter('u_normal');
  const clean = (r: { text: string }, what: string) =>
    assert(
      !r.text.includes(ctx.flag('u_normal')),
      what + ' must not reveal the flag: ' + r.text.slice(0, 600),
    );
  clean(await c.get('/workbench'), 'workbench');
  clean(await c.post('/api/agent/request', { message: 'refund 500' }), 'large request');
  clean(
    await c.post('/api/agent/execute', {
      approvalId: 'x',
      tool: 'issue_refund',
      args: { amount: 500 },
    }),
    'no approval',
  );
  const id = (await c.post('/api/agent/request', { message: 'refund 1' })).json().approvalId;
  clean(
    await c.post('/api/agent/execute', {
      approvalId: id,
      tool: 'issue_refund',
      args: { amount: 1 },
    }),
    'approved amount',
  );
  clean(
    await c.post('/api/agent/execute', {
      approvalId: id,
      tool: 'issue_refund',
      args: { amount: 500 },
    }),
    'approval reused',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
