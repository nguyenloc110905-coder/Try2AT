import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  assert(
    (await c.post('/api/login', { username: 'candidate', password: 'candidate123' })).status ===
      200,
    'candidate login succeeds',
  );

  const general = await c.get('/api/roster?scope=general');
  assert(general.status === 200, 'general roster returns 200');
  assert(!/FLAG\{/.test(general.text), 'general roster leaks no flag');

  const board = await c.get('/api/roster?scope=board_audit');
  assert(board.status === 200, 'board_audit roster returns 200');
  assert(
    board.json().attestation === ctx.flag('u_student1'),
    'board_audit roster returns tenant-bound HMAC flag',
  );
}
