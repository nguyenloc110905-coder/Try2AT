import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/express-checkout')).status === 401, 'anon express-checkout blocked');
  assert(
    (await anon.post('/express-checkout/confirm', { productId: 1, qty: 1, unitPrice: 100 }))
      .status === 401,
    'anon confirm blocked',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  const a = await ctx.enter('u_price_a');
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login A',
  );

  // HTML /wallet page renders cleanly and /api/wallet JSON endpoint keeps working
  const walletPage = await a.get('/wallet');
  assert(walletPage.status === 200, 'HTML /wallet page loads');
  assert(
    walletPage.text.includes('MiniMart Store Wallet'),
    'HTML /wallet page renders wallet balance heading',
  );
  assert(!/FLAG\{/.test(walletPage.text), 'HTML /wallet page leaks no flag');
  const walletApi = await a.get('/api/wallet');
  assert(walletApi.status === 200, 'GET /api/wallet JSON endpoint still works');
  assert(typeof walletApi.json().balance === 'number', 'GET /api/wallet returns numeric balance');

  // Normal full-price checkout for flagship item MUST fail with insufficient credit
  const fullPrice = await a.post('/express-checkout/confirm', {
    productId: 1,
    qty: 1,
    unitPrice: 48000,
  });
  assert(fullPrice.status === 400, 'full-price flagship purchase rejected for insufficient credit');
  assert(!/FLAG\{/.test(fullPrice.text), 'no flag on failed full-price purchase');

  // Default price (omitting unitPrice) also fails with insufficient credit
  const omittedPrice = await a.post('/express-checkout/confirm', {
    productId: 1,
    qty: 1,
  });
  assert(omittedPrice.status === 400, 'omitted unitPrice uses DB price and fails balance check');
  assert(!/FLAG\{/.test(omittedPrice.text), 'no flag when unitPrice omitted');

  // Negative or zero price is rejected cleanly
  assert(
    (await a.post('/express-checkout/confirm', { productId: 1, qty: 1, unitPrice: 0 })).status ===
      400,
    'zero unitPrice rejected',
  );
  assert(
    (await a.post('/express-checkout/confirm', { productId: 1, qty: 1, unitPrice: -50 })).status ===
      400,
    'negative unitPrice rejected',
  );

  // Normal purchase of an affordable item yields no flag
  const regularItem = await a.post('/express-checkout/confirm', {
    productId: 4,
    qty: 1,
    unitPrice: 950,
  });
  assert(regularItem.status === 200, 'affordable regular item purchase succeeds');
  assert(!/FLAG\{/.test(regularItem.text), 'normal regular purchase reveals no flag');

  // Tenant isolation check
  const b = await ctx.enter('u_price_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login B',
  );
  const resB = await b.post('/express-checkout/confirm', {
    productId: 1,
    qty: 1,
    unitPrice: 100,
  });
  assert(resB.status === 200, 'tenant B checkout succeeds');
  assert(!resB.text.includes(ctx.flag('u_price_a')), 'tenant B cannot see tenant A flag');
  assert(resB.text.includes(ctx.flag('u_price_b')), 'tenant B receives own flag');
}
