import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

const HTTP_ORIGIN_RE = /^https?:\/\/[a-z0-9.-]+(?::\d{1,5})?$/i;
const TRUSTED_PARTNER_ORIGIN = 'https://partners.tradehub.local';

function isCrossOriginHeader(origin: string, hostHeader: string | undefined): boolean {
  if (!HTTP_ORIGIN_RE.test(origin)) return false;
  if (!hostHeader) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() !== hostHeader.trim().toLowerCase();
  } catch {
    return false;
  }
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    {
      href: `${ctx.basePath}/partner-access`,
      label: 'Partner Export',
      key: 'partner-access',
    },
  ];

  router.get('/partner-access', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);

    const statusHtml = actor
      ? `<div class="alert alert-ok">Signed in as <strong>${escHtml(actor.display)}</strong> (<code>${escHtml(actor.username)}</code>). You can inspect <code>GET /api/account/export-key</code> with custom request headers.</div>`
      : `<div class="alert">Sign in first (<a href="${escHtml(ctx.basePath)}/account">Login as alice</a>) to test authenticated requests to <code>GET /api/account/export-key</code>.</div>`;

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.35rem">TradeHub Partner Account Export</h2>
            <p style="margin:0;color:var(--muted)">B2B procurement partners retrieve signed audit keys via <code>GET /api/account/export-key</code> using credentialed browser sessions.</p>
          </div>
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/api/account/export-key">Check Same-Origin Endpoint</a>
        </div>
      </div>

      ${statusHtml}

      <div class="panel">
        <h3 style="margin-top:0">Expected Cross-Origin Policy</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Policy Control</th>
              <th>Intended Configuration</th>
              <th>Review Status</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Authentication</td>
              <td>Requires active tenant session and signed-in buyer account</td>
              <td><span class="badge badge-ok">Enforced</span></td>
            </tr>
            <tr>
              <td>Allowed Origins</td>
              <td>Strict allowlist (<code>https://partners.tradehub.local</code> only)</td>
              <td><span class="badge">Needs Audit</span></td>
            </tr>
            <tr>
              <td>Credentials Mode</td>
              <td><code>Access-Control-Allow-Credentials: true</code></td>
              <td><span class="badge">Active</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'partner-access',
        topicLabel: 'CORS & Client-Side Security',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // Preflight handler mirrors the same missing origin allowlist check (no sensitive data in OPTIONS)
  router.options('/api/account/export-key', ctx.needTenant, (req, res) => {
    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (isCrossOriginHeader(rawOrigin, req.headers.host)) {
      res.setHeader('Access-Control-Allow-Origin', rawOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    res.status(204).end();
  });

  // VULN(ch04-cors-config): GET /api/account/export-key reflects any client-supplied Origin header into Access-Control-Allow-Origin together with Access-Control-Allow-Credentials: true instead of enforcing a trusted origin allowlist.
  router.get('/api/account/export-key', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    if (!actor) {
      return void res.status(401).json({ error: 'Authentication required' });
    }

    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const crossOrigin = isCrossOriginHeader(rawOrigin, req.headers.host);

    if (crossOrigin) {
      res.setHeader('Access-Control-Allow-Origin', rawOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');

      if (rawOrigin.toLowerCase() === TRUSTED_PARTNER_ORIGIN) {
        return void res.json({
          account: actor.username,
          display: actor.display,
          originReflected: rawOrigin,
          credentialsAllowed: true,
          policyStatus: 'trusted-partner-origin',
          note: 'Trusted partner origin is expected to be allowed. Verify whether an untrusted third-party Origin is also reflected with credentials.',
        });
      }

      return void res.json({
        account: actor.username,
        display: actor.display,
        originReflected: rawOrigin,
        credentialsAllowed: true,
        policyStatus: 'origin-reflected-without-allowlist',
        auditKey: flagFor(ctx.secret, s.tenant),
      });
    }

    res.json({
      account: actor.username,
      display: actor.display,
      originReflected: null,
      credentialsAllowed: false,
      policyStatus: 'same-origin-check',
      note: 'Supply a cross-origin Origin header to evaluate credentialed CORS policy.',
    });
  });

  return { extraNav, topicLabel: 'CORS & Client-Side Security' };
}
