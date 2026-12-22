import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  assert(
    (await c.post('/api/notes', { text: '{"user":"admin","area":"vault"}' })).status === 400,
    'a pass cannot be encrypted directly',
  );
  const known = Buffer.alloc(64, 'A');
  const cipher = Buffer.from(
    (await c.post('/api/notes', { text: known.toString() })).json().cipher,
    'hex',
  );
  const wanted = Buffer.from(JSON.stringify({ user: 'admin', area: 'vault' }));
  const forged = Buffer.from(wanted.map((byte, i) => byte ^ cipher[i]! ^ known[i]!));
  const r = await c.post('/api/gate', { pass: forged.toString('hex') });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
