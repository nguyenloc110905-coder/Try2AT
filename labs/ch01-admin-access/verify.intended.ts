import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  const robots = await c.get('/robots.txt');
  assert(
    robots.status === 200 && robots.text.includes('/admin-console'),
    'robots.txt discloses path',
  );
  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(login.status === 200, 'alice login');
  const admin = await c.get('/admin-console');
  assert(admin.status === 200, 'admin console accessible');
  assert(admin.text.includes(ctx.flag('u_student1')), 'contains tenant flag');
}
