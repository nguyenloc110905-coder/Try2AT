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
  const patch = (ops: unknown) =>
    c.req('/api/card', { method: 'PATCH', body: JSON.stringify(ops) });
  await patch([{ op: 'add', path: '/moderator', value: true }]);
  await patch([{ op: 'add', path: '/__proto__/moderator', value: true }]);
  await patch([{ op: 'add', path: '/meta/moderator', value: true }]);
  clean(await c.get('/api/moderation'), 'own properties only');
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
