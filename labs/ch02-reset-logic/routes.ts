import type { Router } from 'express';
import { flagFor, derive } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  type State = { passwords: Record<string, string>; token: string | null; issued: number };
  const states = new WeakMap<Db, State>();
  const state = (db: Db, t: string) => {
    let st = states.get(db);
    if (!st)
      states.set(
        db,
        (st = {
          passwords: {
            alice: 'alice123',
            manager: derive(ctx.secret, 'pw', t, 'manager').slice(0, 24),
          },
          token: null,
          issued: 0,
        }),
      );
    return st;
  };

  router.post('/api/password/forgot', ctx.needTenant, (req, res) => {
    const { s, db } = req as LabReq;
    const st = state(db, s.tenant);
    if (req.body?.username === 'alice')
      st.token = derive(ctx.secret, 'reset', s.tenant, String(++st.issued)).slice(0, 32);
    res.json({ message: 'If the account exists, a reset link was sent.' });
  });
  router.get('/api/mailbox', ctx.needTenant, (req, res) => {
    const st = state((req as LabReq).db, (req as LabReq).s.tenant);
    res.json({
      owner: 'alice',
      messages: st.token ? [{ subject: 'Password reset', token: st.token }] : [],
    });
  });
  router.post('/api/password/reset', ctx.needTenant, (req, res) => {
    const st = state((req as LabReq).db, (req as LabReq).s.tenant);
    const { token, username, newPassword } = req.body ?? {};
    if (!st.token || token !== st.token)
      return res.status(400).json({ error: 'Invalid reset token.' });
    if (typeof newPassword !== 'string' || newPassword.length < 8)
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    // VULN(ch02-reset-logic): the token is not bound to the account named in the request.
    if (typeof username !== 'string' || !Object.hasOwn(st.passwords, username))
      return res.status(404).json({ error: 'Unknown account.' });
    st.passwords[username] = newPassword;
    st.token = null;
    res.json({ ok: true });
  });
  router.post('/api/account/signin', ctx.needTenant, (req, res) => {
    const { s, db } = req as LabReq;
    const st = state(db, s.tenant);
    const { username, password } = req.body ?? {};
    if (
      typeof username !== 'string' ||
      !Object.hasOwn(st.passwords, username) ||
      st.passwords[username] !== password
    )
      return res.status(401).json({ error: 'Invalid credentials.' });
    res.json({
      signedInAs: username,
      ...(username === 'manager' ? { payrollKey: flagFor(ctx.secret, s.tenant) } : {}),
    });
  });

  return registerWorkbench(router, ctx, {
    title: 'Account recovery',
    intro: 'You own the alice mailbox. The manager account holds the payroll key.',
    topicLabel: 'Authentication',
    examples: [
      {
        label: '1. Forgot password',
        method: 'POST',
        path: '/api/password/forgot',
        body: '{"username":"alice"}',
      },
      { label: '2. Read mailbox', method: 'GET', path: '/api/mailbox' },
      {
        label: '3. Set new password',
        method: 'POST',
        path: '/api/password/reset',
        body: '{"token":"PASTE_TOKEN","username":"alice","newPassword":"newpass123"}',
      },
      {
        label: '4. Sign in',
        method: 'POST',
        path: '/api/account/signin',
        body: '{"username":"alice","password":"newpass123"}',
      },
    ],
  });
}
