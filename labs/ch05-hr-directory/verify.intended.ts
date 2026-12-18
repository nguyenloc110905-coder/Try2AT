import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');

  // Sign in as a standard employee first
  assert(
    (await c.post('/api/login', { username: 'employee', password: 'employee123' })).status === 200,
    'standard employee login succeeds',
  );

  // Request restricted compliance records via unchecked department scope filter
  const res = await c.get('/api/directory?department=executive_compliance');
  assert(res.status === 200, 'executive_compliance department filter succeeds without admin role');

  const data = res.json();
  assert(
    data.department === 'executive_compliance',
    'response department reflects executive_compliance',
  );
  assert(
    Array.isArray(data.records) && data.records.length >= 1,
    'at least one compliance record returned',
  );
  assert(
    res.text.includes(ctx.flag('u_student1')),
    'restricted compliance record exposes tenant flag',
  );
}
