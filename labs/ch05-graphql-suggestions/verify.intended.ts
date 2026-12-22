import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const ref = (await c.post('/api/graphql', { query: '{ partners { contractRef } }' })).json().data
    .partners[0].contractRef;
  const r = await c.post('/api/graphql', {
    query: '{ partnerSettlement(contractRef: "' + ref + '") { sealCode } }',
  });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
