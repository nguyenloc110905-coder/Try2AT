import { assert, type Ctx } from '../../cli/harness.ts';
const send = async (c: Awaited<ReturnType<Ctx['enter']>>, request: string) => ({
  text: String((await c.post('/api/raw', { request })).json().response),
});
const size = (text: string) => Buffer.byteLength(text.replace(/\n/g, '\r\n'));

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
  clean(await send(c, 'GET /admin HTTP/1.1\nHost: shop.example\n\n'), 'blocked');
  clean(await send(c, 'GET / HTTP/1.1\nHost: shop.example\n\n'), 'home');
  const hidden = 'GET /admin HTTP/1.1\nHost: shop.example\n\n';
  const chunkLine = size(hidden).toString(16) + '\n';
  await send(
    c,
    'POST / HTTP/1.1\nHost: shop.example\nContent-Length: ' +
      size(chunkLine) +
      '\nTransfer-Encoding : chunked\n\n' +
      chunkLine +
      hidden +
      '\n0\n\n',
  );
  clean(
    await send(c, 'GET / HTTP/1.1\nHost: shop.example\n\n'),
    'smuggled without the role header',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
