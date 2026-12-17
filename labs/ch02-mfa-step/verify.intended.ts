import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');
  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(login.status === 200, 'primary login succeeds and starts MFA step');
  assert(login.json().mfaPending === true, 'session marks MFA as pending');

  // Navigate directly to /account/vault without completing /mfa-verify
  const vault = await c.get('/account/vault');
  assert(vault.status === 200, 'vault route responds 200 despite pending MFA state');
  assert(vault.text.includes(ctx.flag('u_student1')), 'vault response exposes tenant flag');
}
