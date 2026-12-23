import { assert, type Ctx } from '../../cli/harness.ts';

const FLAG = /FLAG\{/;

export default async function negative(ctx: Ctx) {
  // 1. Khách chưa vào từ portal không lấy được gì.
  const anon = ctx.anon();
  for (const p of ['/api/orders', '/api/orders/1000', '/api/orders/1005'])
    assert((await anon.get(p)).status === 401, `ẩn danh phải bị 401 ở ${p}`);
  assert((await anon.get('/enter')).status === 401, '/enter không token');

  // 2. Token giả (sai secret) và token hết hạn bị từ chối.
  assert(
    (await anon.get(`/enter?token=${ctx.forgeToken('sai-secret', 'u_x')}`)).status === 401,
    'token ký sai',
  );
  assert(
    (await anon.get(`/enter?token=${ctx.forgeToken(ctx.secret, 'u_x', -10)}`)).status === 401,
    'token hết hạn',
  );

  // 3. Flag không nằm trong HTML hay bất kỳ response nào ở trạng thái ban đầu.
  const home = await anon.get('/');
  assert(!FLAG.test(home.text), 'trang chủ không chứa flag');
  const a = await ctx.enter('u_alice_t');
  assert(!FLAG.test((await a.get('/')).text), 'trang chủ sau khi vào không chứa flag');
  await a.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(!FLAG.test((await a.get('/api/orders')).text), 'danh sách đơn ban đầu không chứa flag');
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'sai' })).status === 401,
    'sai mật khẩu',
  );

  // 4. Tenant khác không đọc được gì của tenant này: quét toàn dải id có thể, không được thấy flag của A.
  const b = await ctx.enter('u_bob_t');
  await b.post('/api/login', { username: 'alice', password: 'alice123' });
  const flagA = ctx.flag('u_alice_t');
  const ids = Array.from({ length: 9100 }, (_, i) => 1000 + i);
  for (let i = 0; i < ids.length; i += 100) {
    const rs = await Promise.all(ids.slice(i, i + 100).map((id) => b.get(`/api/orders/${id}`)));
    for (const r of rs)
      assert(!r.text.includes(flagA), 'tenant B không được thấy flag của tenant A');
  }
  // Dữ liệu seed phải riêng từng tenant (flag tính từ session nên không bắt được rò dữ liệu; id thì bắt được).
  const idsOf = async (c: typeof a) =>
    (await c.get('/api/orders'))
      .json()
      .map((o: { id: number }) => o.id)
      .join(',');
  assert(
    (await idsOf(a)) !== (await idsOf(b)),
    'dải id đơn hàng hai tenant phải khác nhau (dữ liệu riêng từng tenant)',
  );
  // Và flag mà B thấy (qua IDOR trong tenant của chính B) phải là của B, không phải của A.
  assert(ctx.flag('u_bob_t') !== flagA, 'flag hai người phải khác nhau');
}
