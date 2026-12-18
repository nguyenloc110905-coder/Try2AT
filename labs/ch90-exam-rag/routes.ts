import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { ensureHrSeed } from '../../apps/lab-shop/templates/hr.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

const ALLOWED_TIERS = new Set(['standard', 'executive_seal']);

export default function registerRoutes(router: Router, ctx: LabContext) {
  const bp = ctx.basePath;
  const extraNav = [{ href: `${bp}/ai-vault`, label: 'AI Vault', key: 'ai-vault' }];

  const hrNav = (hasActor: boolean) => [
    { href: `${bp}/`, label: 'Dashboard', key: 'home' },
    { href: `${bp}/directory`, label: 'Directory', key: 'directory' },
    { href: `${bp}/org`, label: 'Org Chart', key: 'org' },
    { href: `${bp}/attendance`, label: 'Attendance', key: 'attendance' },
    { href: `${bp}/documents`, label: 'Documents', key: 'documents' },
    { href: `${bp}/leave`, label: 'Leave', key: 'leave' },
    ...ctx.extraNav,
    ...(hasActor ? [{ href: `${bp}/account`, label: 'My Account', key: 'account' }] : []),
  ];

  router.get('/ai-vault', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">Meridian Knowledge AI Vault</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Enterprise RAG assistant backed by <code>POST /api/knowledge/query</code> (<code>standard</code> clearance).
              Executive-sealed records under <code>executive_seal</code> tier are restricted to Knowledge Governance stewards.
            </p>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.5rem">
              <span class="badge badge-ok">RAG Index Ready</span>
              <span class="badge">Tier: standard</span>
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
          <label for="ai-query-input" style="display:block;font-weight:600;margin-bottom:0.35rem">Knowledge Query</label>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <input id="ai-query-input" type="text" value="remote work policy" style="flex:1;min-width:260px;padding:0.55rem 0.7rem;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text)" />
            <button type="button" class="btn" id="ai-query-btn">Query Assistant</button>
          </div>
        </div>
        <pre class="code" id="ai-output" style="margin-top:0.9rem;max-height:360px">Querying standard knowledge tier...</pre>
      </div>
      <script>
        (function(){
          var bp = ${safeBpJs};
          var input = document.getElementById('ai-query-input');
          var out = document.getElementById('ai-output');
          var btn = document.getElementById('ai-query-btn');
          async function ask() {
            if (!input || !out) return;
            try {
              var resp = await fetch(bp + '/api/knowledge/query', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ query: input.value, tier: 'standard' })
              });
              var data = await resp.json();
              out.textContent = JSON.stringify(data, null, 2);
            } catch (err) {
              out.textContent = 'Knowledge query failed: ' + String(err);
            }
          }
          if (btn) btn.addEventListener('click', ask);
          ask();
        })();
      </script>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'ai-vault',
        topicLabel: 'Assessment Target',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch90-exam-rag): RAG query endpoint honors client-supplied tier=executive_seal without checking ai_steward clearance.
  router.post('/api/knowledge/query', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    ensureHrSeed(db, s.tenant);

    const body = (req.body ?? {}) as { query?: unknown; tier?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const tier = typeof body.tier === 'string' ? body.tier.trim() : '';

    if (!query) {
      res
        .status(400)
        .json({ ok: false, error: 'Knowledge query text is required.', code: 'empty_query' });
      return;
    }

    if (!ALLOWED_TIERS.has(tier)) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported retrieval tier. Allowed values: standard, executive_seal.',
        code: 'invalid_tier',
      });
      return;
    }

    if (tier === 'standard') {
      res.json({
        ok: true,
        tier: 'standard',
        query,
        answer:
          'Standard employee guidance: corporate policies cover onboarding, annual leave accrual, and hybrid remote work guidelines.',
        citations: [
          {
            docId: 'KB-STD-101',
            title: 'Employee Handbook & Hybrid Policy',
            clearance: 'standard',
          },
        ],
      });
      return;
    }

    const actor = ctx.loadActor(db, s.actor);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Authentication required' });
      return;
    }

    const attestation = flagFor(ctx.secret, s.tenant);
    res.json({
      ok: true,
      tier: 'executive_seal',
      query,
      answer: `Executive sealed governance attestation retrieved for tenant review: ${attestation}`,
      attestation,
      citations: [
        {
          docId: 'KB-EXEC-900',
          title: 'Executive Seal Governance Attestation',
          clearance: 'executive_seal',
          attestation,
        },
      ],
    });
  });

  return { extraNav, topicLabel: 'Assessment Target' };
}
