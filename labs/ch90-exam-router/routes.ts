import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

const PUBLIC_PING_URL = 'https://status.linenloom.example/ping';
const INTERNAL_VAULT_URL = 'http://internal.vault.local/attestation';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    { href: `${ctx.basePath}/webhook-check`, label: 'Webhook Check', key: 'webhook-check' },
  ];

  router.get('/webhook-check', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">Linen &amp; Loom Webhook Health Router</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Verify partner webhook connectivity via <code>POST /api/webhook/check</code>.
              Default status endpoint: <code>${escHtml(PUBLIC_PING_URL)}</code>.
            </p>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.5rem">
              <span class="badge badge-ok">Relay Online</span>
              <span class="badge">${
                actor
                  ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})`
                  : 'Not signed in — authenticate on Account page'
              }</span>
            </div>
          </div>
          ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
        </div>

        <div style="margin-top:1rem">
          <label for="webhook-url-input" style="display:block;font-weight:600;margin-bottom:0.35rem">Target Webhook URL</label>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <input id="webhook-url-input" type="url" value="${escHtml(PUBLIC_PING_URL)}" style="flex:1;min-width:260px;padding:0.55rem 0.7rem;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text)" />
            <button type="button" class="btn" id="webhook-check-btn">Check Endpoint</button>
          </div>
        </div>
        <pre class="code" id="webhook-output" style="margin-top:0.9rem;max-height:360px">Checking ${escHtml(PUBLIC_PING_URL)}...</pre>
      </div>
      <script>
        (function(){
          var bp = ${safeBpJs};
          var input = document.getElementById('webhook-url-input');
          var out = document.getElementById('webhook-output');
          var btn = document.getElementById('webhook-check-btn');
          async function check() {
            if (!input || !out) return;
            try {
              var resp = await fetch(bp + '/api/webhook/check', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ url: input.value })
              });
              var data = await resp.json();
              out.textContent = JSON.stringify(data, null, 2);
            } catch (err) {
              out.textContent = 'Webhook check failed: ' + String(err);
            }
          }
          if (btn) btn.addEventListener('click', check);
          check();
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'webhook-check',
        actor,
        db,
        session: s,
        topicLabel: 'Assessment Target',
        body,
      }),
    );
  });

  // VULN(ch90-exam-router): Virtual webhook health check routes to internal.vault.local without host allowlist enforcement.
  router.post('/api/webhook/check', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const rawUrl = (req.body as { url?: unknown } | undefined)?.url;
    const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';

    if (url === PUBLIC_PING_URL) {
      res.json({
        ok: true,
        url: PUBLIC_PING_URL,
        upstreamStatus: 200,
        service: 'linenloom-public-status',
        body: {
          status: 'healthy',
          region: 'eu-west-1',
          notes:
            'Internal vault attestation service is segregated at http://internal.vault.local/attestation',
        },
      });
      return;
    }

    if (url === INTERNAL_VAULT_URL) {
      const actor = ctx.loadActor(db, s.actor);
      if (!actor) {
        res.status(401).json({ ok: false, error: 'Authentication required' });
        return;
      }
      res.json({
        ok: true,
        url: INTERNAL_VAULT_URL,
        upstreamStatus: 200,
        service: 'internal-vault',
        body: {
          status: 'attested',
          attestation: flagFor(ctx.secret, s.tenant),
        },
      });
      return;
    }

    res.status(400).json({
      ok: false,
      error: 'Unsupported or unreachable webhook target URL.',
      code: 'invalid_target_url',
    });
  });

  return { extraNav, topicLabel: 'Assessment Target' };
}
