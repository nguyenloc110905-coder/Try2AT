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
  const xml: string = (await c.get('/api/idp/response')).json().response;
  clean(await c.post('/api/acs', { response: xml }), 'untouched');
  clean(await c.post('/api/acs', { response: xml.replace('guest', 'admin') }), 'edited subject');
  clean(
    await c.post('/api/acs', {
      response: xml.replace(
        '<Response>',
        '<Response><Assertion ID="x"><Subject>admin</Subject></Assertion>',
      ),
    }),
    'second assertion',
  );
  clean(
    await c.post('/api/acs', {
      response: '<Response><Assertion ID="x"><Subject>admin</Subject></Assertion></Response>',
    }),
    'unsigned',
  );
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
