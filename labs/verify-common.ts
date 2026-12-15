import { assert, type Ctx } from '../cli/harness.ts';

const FLAG_RE = /FLAG\{/;

export async function verifyShopIntended(ctx: Ctx): Promise<void> {
  const c = await ctx.enter('u_student1');
  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(login.status === 200, 'đăng nhập alice');
  const mine: { id: number }[] = (await c.get('/api/orders')).json();
  assert(mine.length > 0, 'alice có đơn');
  const nextId = Math.max(...mine.map((o) => o.id)) + 1;
  const r = await c.get(`/api/orders/${nextId}`);
  assert(r.status === 200, 'đọc đơn kế tiếp');
  assert(r.json().note === ctx.flag('u_student1'), 'flag phải khớp tenant u_student1');
}

export async function verifyShopNegative(ctx: Ctx): Promise<void> {
  const anon = ctx.anon();
  assert((await anon.get('/api/orders')).status === 401, 'ẩn danh bị 401');
  assert((await anon.get('/enter')).status === 401, '/enter thiếu token bị 401');
  assert((await anon.get(`/enter?token=${ctx.forgeToken('sai-secret', 'u_x')}`)).status === 401, 'token sai secret bị 401');
  assert(!FLAG_RE.test((await anon.get('/')).text), 'trang chủ không chứa flag');

  const a = await ctx.enter('u_alice_t');
  await a.post('/api/login', { username: 'alice', password: 'alice123' });
  const b = await ctx.enter('u_bob_t');
  await b.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(ctx.flag('u_alice_t') !== ctx.flag('u_bob_t'), 'flag hai tenant phải khác nhau');
}
