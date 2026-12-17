import { assert, type Ctx } from '../../cli/harness.ts';

export default async function intended(ctx: Ctx) {
  const c = await ctx.enter('u_student1');

  const login = await c.post('/api/login', { username: 'alice', password: 'alice123' });
  assert(login.status === 200, 'alice login succeeds');

  const untrustedOrigin = 'https://partner-preview.example';
  const res = await c.req('/api/account/export-key', {
    method: 'GET',
    headers: { origin: untrustedOrigin },
  });

  assert(res.status === 200, 'credentialed export endpoint returns 200');
  assert(
    res.headers.get('access-control-allow-origin') === untrustedOrigin,
    'untrusted Origin header is reflected in Access-Control-Allow-Origin',
  );
  assert(
    res.headers.get('access-control-allow-credentials') === 'true',
    'Access-Control-Allow-Credentials is true',
  );

  const body = res.json();
  assert(body.auditKey === ctx.flag('u_student1'), 'JSON payload includes tenant audit key flag');
}
