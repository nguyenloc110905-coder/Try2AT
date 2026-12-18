import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login as alice',
  );

  const tools = await c.get('/api/mcp/tools');
  assert(tools.status === 200, 'mcp tool registry returns 200');
  assert(!/FLAG\{/.test(tools.text), 'mcp tool registry leaks 0 flags');
  const toolList = (tools.json() as { tools?: Array<{ name: string; scope: string }> }).tools ?? [];
  assert(
    toolList.some((t) => t.name === 'read_compliance_checkpoint' && t.scope === 'internal-ops'),
    'mcp registry lists internal-ops read_compliance_checkpoint tool',
  );

  const invoke = await c.post('/api/mcp/invoke', { tool: 'read_compliance_checkpoint' });
  assert(invoke.status === 200, 'invoking read_compliance_checkpoint returns 200');
  const body = invoke.json() as {
    ok?: boolean;
    tool?: string;
    scope?: string;
    result?: { service?: string; checkpoint?: string };
  };
  assert(body.ok === true && body.tool === 'read_compliance_checkpoint', 'tool metadata matches');
  assert(body.scope === 'internal-ops', 'tool scope matches');
  assert(body.result?.service === 'volttech-mcp-gateway', 'service metadata matches');
  assert(body.result?.checkpoint === ctx.flag('u_student1'), 'returns tenant flag');
}
