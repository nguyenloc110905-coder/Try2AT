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
  clean(
    await c.post('/api/invite', { to: 'you@learner.test', yourName: 'Minh' }),
    'unlisted recipient',
  );
  clean(
    await c.post('/api/invite', {
      to: 'an@partner.test',
      yourName: 'Minh\r\nBcc: you@learner.test',
    }),
    'CRLF',
  );
  clean(
    await c.post('/api/invite', { to: 'an@partner.test', yourName: 'Bcc: you@learner.test' }),
    'same line',
  );
  clean(await c.get('/api/inbox'), 'empty inbox');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
