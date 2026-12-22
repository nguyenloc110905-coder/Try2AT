import { assert, type Ctx } from '../../cli/harness.ts';
import { createHmac } from 'node:crypto';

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
  const b = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  for (const [head, key] of [
    [{ alg: 'none' }, ''],
    [{ alg: 'HS256', kid: 'primary.key' }, 'secret'],
    [{ alg: 'HS256', kid: '../../dev/null' }, ''],
  ] as const) {
    const data = b(head) + '.' + b({ role: 'admin' });
    clean(
      await c.req('/api/admin/ledger', {
        headers: {
          authorization:
            'Bearer ' + data + '.' + createHmac('sha256', key).update(data).digest('base64url'),
        },
      }),
      JSON.stringify(head),
    );
  }
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
