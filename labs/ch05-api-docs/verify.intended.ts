import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login',
  );
  const spec = await c.get('/api/openapi.json');
  assert(
    spec.status === 200 && spec.text.includes('/api/v2/internal/settlement-key'),
    'openapi lists internal path',
  );
  const r = await c.get('/api/v2/internal/settlement-key');
  assert(r.status === 200, 'internal route returns 200');
  assert(r.json().exportToken === ctx.flag('u_student1'), 'returns tenant flag');
}
