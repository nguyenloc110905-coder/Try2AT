import type { Router } from 'express';
import { derive, flagFor, safeEqual } from '../../core/crypto.ts';
import { flagBannerHtml, type LabContext, type LabReq } from '../../apps/lab-shop/context.ts';
import { sendTenantEmail } from '../../apps/lab-shop/tools/email-client.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

function generateSixDigitCode(secret: string, tenant: string, userId: number): string {
  const hex = derive(secret, 'mfa-code', tenant, String(userId)).slice(0, 8);
  const num = parseInt(hex, 16) % 1_000_000;
  return String(num).padStart(6, '0');
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    {
      href: `${ctx.basePath}/account/vault`,
      label: 'Account Vault',
      key: 'vault',
    },
  ];

  const issueMfaChallenge = (req: LabReq, userId: number, username: string) => {
    const code = generateSixDigitCode(ctx.secret, req.s.tenant, userId);
    req.db
      .prepare('UPDATE users SET mfa_code = ?, mfa_verified = 0 WHERE id = ?')
      .run(code, userId);

    sendTenantEmail(req.db, req.s.tenant, {
      sender: 'security@volttech.local',
      subject: 'VoltTech Two-Step Verification Code',
      bodyText: `Hello ${username},\n\nYour VoltTech verification code is: ${code}\n\nEnter this 6-digit code on the /mfa-verify page to finish signing in.`,
      bodyHtml: `<p>Hello <strong>${escHtml(username)}</strong>,</p><p>Your VoltTech two-step verification code is:</p><p style="font-size:1.35rem;font-weight:700;letter-spacing:0.15em"><code>${escHtml(code)}</code></p><p>Enter this code on the verification page to finish signing in.</p>`,
    });
  };

  router.post('/login', ctx.needTenant, (req, res) => {
    const labReq = req as LabReq;
    const { repo, s } = labReq;
    const username = String(req.body?.username ?? '');
    const password = String(req.body?.password ?? '');
    const u = repo.authenticateUser(username, password);
    if (!u) {
      return void res.redirect(`${ctx.basePath}/account?err=Invalid+username+or+password`);
    }
    issueMfaChallenge(labReq, u.id, u.username);
    ctx.setSess(res, { ...s, actor: u.id, mfaPending: 1 });
    res.redirect(`${ctx.basePath}/mfa-verify`);
  });

  router.post('/api/login', ctx.needTenant, (req, res) => {
    const labReq = req as LabReq;
    const { repo, s } = labReq;
    const username = String(req.body?.username ?? '');
    const password = String(req.body?.password ?? '');
    const u = repo.authenticateUser(username, password);
    if (!u) {
      return void res.status(401).json({ error: 'Invalid credentials' });
    }
    issueMfaChallenge(labReq, u.id, u.username);
    ctx.setSess(res, { ...s, actor: u.id, mfaPending: 1 });
    res.json({
      id: u.id,
      username: u.username,
      role: u.role,
      mfaPending: true,
      next: `${ctx.basePath}/mfa-verify`,
    });
  });

  router.get('/mfa-verify', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const err = typeof req.query.err === 'string' ? req.query.err : '';

    const body = `
      <div class="panel" style="max-width:480px;margin:0 auto">
        <h2>Two-Step Verification</h2>
        ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
        ${
          s.mfaPending
            ? `<p style="color:var(--muted)">We sent a 6-digit verification code to your sandbox <a href="${escHtml(ctx.basePath)}/tools/email">Webmail Client</a>. Enter it below to finish signing in as <strong>${escHtml(actor?.username ?? 'user')}</strong>.</p>`
            : `<div class="alert alert-ok">Two-step verification is already complete for this session.</div>`
        }
        <form method="post" action="${escHtml(ctx.basePath)}/mfa-verify">
          <div class="form-row">
            <label for="mfa-code">6-Digit Verification Code</label>
            <input id="mfa-code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required />
          </div>
          <button class="btn" type="submit" style="width:100%">Verify Code</button>
        </form>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'account',
        topicLabel: 'Authentication',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  router.post('/mfa-verify', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const wantsJson = Boolean(
      req.headers.accept?.includes('application/json') || req.is('application/json'),
    );
    const submitted = String(req.body?.code ?? '').trim();
    const row = db.prepare('SELECT mfa_code FROM users WHERE id = ?').get(s.actor) as
      { mfa_code: string } | undefined;

    if (
      !row ||
      !row.mfa_code ||
      !/^\d{6}$/.test(submitted) ||
      !safeEqual(submitted, row.mfa_code)
    ) {
      if (wantsJson) {
        return void res.status(401).json({ error: 'Invalid verification code.' });
      }
      return void res.redirect(`${ctx.basePath}/mfa-verify?err=Invalid+verification+code`);
    }

    db.prepare('UPDATE users SET mfa_verified = 1 WHERE id = ?').run(s.actor);
    ctx.setSess(res, { ...s, actor: s.actor, mfaPending: undefined });

    if (wantsJson) {
      return void res.json({ ok: true, mfaVerified: true });
    }
    res.redirect(`${ctx.basePath}/account/vault`);
  });

  // VULN(ch02-mfa-step): /account/vault checks ctx.needActor without verifying !s.mfaPending, allowing access before second-step verification finishes.
  router.get('/account/vault', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const wantsJson = Boolean(
      req.headers.accept?.includes('application/json') || req.is('application/json'),
    );
    const pending = Boolean(s.mfaPending);
    const flag = pending ? flagFor(ctx.secret, s.tenant) : null;

    if (wantsJson) {
      return void res.json({
        ok: true,
        account: actor?.username ?? '',
        mfaCompleted: !pending,
        vaultStatus: pending ? 'accessed_while_mfa_pending' : 'verified',
        ...(flag ? { flag } : {}),
      });
    }

    const body = `
      ${
        flag
          ? flagBannerHtml(
              escHtml(flag),
              'Account Vault opened while two-step verification was still pending in the session.',
            )
          : `<div class="alert alert-ok">Two-step verification completed normally. To observe the missing state check, sign out and visit <code>/account/vault</code> right after primary login before submitting the emailed code.</div>`
      }
      <div class="panel">
        <h2>VoltTech Account Vault</h2>
        <p style="color:var(--muted)">Signed in as <strong>${escHtml(actor?.display ?? '')}</strong> (<code>${escHtml(actor?.username ?? '')}</code>)</p>
        <table class="table">
          <tbody>
            <tr><th>Vault Tier</th><td>Hardware Recovery Backup</td></tr>
            <tr><th>Session MFA Status</th><td>${pending ? '<span class="badge">Pending Verification</span>' : '<span class="badge badge-ok">Verified</span>'}</td></tr>
            <tr><th>Recovery Email</th><td>${escHtml(actor?.email ?? '')}</td></tr>
          </tbody>
        </table>
        <div style="margin-top:1rem;display:flex;gap:0.75rem;flex-wrap:wrap">
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/mfa-verify">Open Verification Screen</a>
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/account">My Account</a>
        </div>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'vault',
        topicLabel: 'Authentication',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  return { extraNav, topicLabel: 'Authentication' };
}
