import { assert, type Ctx } from '../../cli/harness.ts';

export default async function negative(ctx: Ctx) {
  // Unauthenticated callers must be blocked from vault and verification pages
  const anon = ctx.anon();
  assert((await anon.get('/account/vault')).status === 401, 'anon /account/vault rejected');
  assert((await anon.get('/mfa-verify')).status === 401, 'anon /mfa-verify rejected');
  assert(
    (await anon.post('/mfa-verify', { code: '123456' })).status === 401,
    'anon POST /mfa-verify rejected',
  );
  assert(!/FLAG\{/.test((await anon.get('/')).text), 'no flag on unauthenticated home');

  // Tenant without actor login cannot access vault
  const noActor = await ctx.enter('u_mfa_no_actor');
  const noActorVault = await noActor.get('/account/vault');
  assert(
    noActorVault.status === 302 || noActorVault.status === 401,
    'unauthenticated tenant redirected/blocked from vault',
  );
  assert(!/FLAG\{/.test(noActorVault.text), 'no flag without actor login');

  // Wrong credentials are rejected cleanly
  assert(
    (await noActor.post('/api/login', { username: 'alice', password: 'wrongpassword' })).status ===
      401,
    'wrong password rejected',
  );

  // Wrong MFA codes must be rejected by /mfa-verify and never leak a flag
  const a = await ctx.enter('u_mfa_a');
  assert(
    (await a.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login tenant A succeeds',
  );
  // /mfa-verify page links to live /mail webmail client (not dead /tools/email)
  const mfaPage = await a.get('/mfa-verify');
  assert(mfaPage.status === 200, '/mfa-verify page loads');
  assert(mfaPage.text.includes('/mail"'), '/mfa-verify links to /mail Webmail Client');
  assert(!mfaPage.text.includes('/tools/email'), '/mfa-verify contains no dead /tools/email link');

  const badCode = await a.post('/mfa-verify', { code: '000000' });
  assert(badCode.status === 401, 'wrong 6-digit MFA code rejected with 401');
  assert(!/FLAG\{/.test(badCode.text), 'no flag returned on wrong MFA code');
  const malformedCode = await a.post('/mfa-verify', { code: 'abc' });
  assert(malformedCode.status === 401, 'malformed MFA code rejected with 401');

  // Tenant isolation check
  const b = await ctx.enter('u_mfa_b');
  assert(
    (await b.post('/api/login', { username: 'alice', password: 'alice123' })).status === 200,
    'login tenant B succeeds',
  );
  const vaultB = await b.get('/account/vault');
  assert(vaultB.status === 200, 'tenant B vault loads');
  assert(!vaultB.text.includes(ctx.flag('u_mfa_a')), 'tenant B cannot see tenant A flag');
  assert(vaultB.text.includes(ctx.flag('u_mfa_b')), 'tenant B receives own flag');
}
