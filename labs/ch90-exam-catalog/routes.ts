import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

function buildPartnerSchemaDocument(basePath: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'TradeHub Partner Catalog API',
      version: '1.4.0',
      description:
        'Machine-readable API discovery manifest for TradeHub wholesale catalog and partner settlement workflows.',
    },
    servers: [{ url: basePath || '/', description: 'Assigned Target Environment' }],
    paths: {
      '/api/products': {
        get: {
          tags: ['Catalog'],
          summary: 'List wholesale catalog SKUs available to partners',
          responses: {
            '200': { description: 'Catalog product array' },
          },
        },
      },
      '/api/orders': {
        get: {
          tags: ['Orders'],
          summary: 'List purchase orders belonging to the authenticated buyer',
          responses: {
            '200': { description: 'Order records for the active session' },
            '401': { description: 'Authentication required' },
          },
        },
      },
      '/api/v1/schema': {
        get: {
          tags: ['Discovery'],
          summary: 'Retrieve the TradeHub Partner OpenAPI discovery document',
          responses: {
            '200': { description: 'OpenAPI 3.1 JSON schema document' },
          },
        },
      },
      '/api/v1/partner/settlement-audit': {
        get: {
          tags: ['Partner Settlement'],
          summary: 'Internal partner settlement reconciliation audit feed (settlement_ops)',
          responses: {
            '200': { description: 'Settlement audit attestation payload' },
            '401': { description: 'Authentication required' },
          },
        },
      },
    },
  };
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/partner-schema`, label: 'API Schema', key: 'schema' }];

  router.get('/partner-schema', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">TradeHub Partner API Discovery</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Partner catalog specification served from
              <a href="${escHtml(bp)}/api/v1/schema" target="_blank" rel="noreferrer"><code>/api/v1/schema</code></a>.
            </p>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.5rem">
              <span class="badge badge-ok">OpenAPI 3.1.0</span>
              <span class="badge">v1.4.0</span>
              <span class="badge">${
                actor
                  ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})`
                  : 'Not signed in — authenticate on Account page'
              }</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="schema-refresh-btn">Load Schema JSON</button>
          </div>
        </div>
        <pre class="code" id="schema-preview" style="margin-top:0.9rem;max-height:360px">Loading /api/v1/schema...</pre>
      </div>
      <script>
        (function(){
          var bp = ${safeBpJs};
          var pre = document.getElementById('schema-preview');
          var btn = document.getElementById('schema-refresh-btn');
          async function load() {
            try {
              var resp = await fetch(bp + '/api/v1/schema', { credentials: 'same-origin' });
              var data = await resp.json();
              if (pre) pre.textContent = JSON.stringify(data, null, 2);
            } catch (err) {
              if (pre) pre.textContent = 'Failed to fetch /api/v1/schema: ' + String(err);
            }
          }
          if (btn) btn.addEventListener('click', load);
          load();
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'schema',
        actor,
        db,
        session: s,
        topicLabel: 'Assessment Target',
        body,
      }),
    );
  });

  // VULN(ch90-exam-catalog): Exposes partner schema revealing internal settlement audit endpoint lacking role check.
  router.get('/api/v1/schema', ctx.needTenant, (_req, res) => {
    res.json(buildPartnerSchemaDocument(ctx.basePath));
  });

  router.get('/api/v1/partner/settlement-audit', ctx.needTenant, ctx.needActor, (req, res) => {
    const { s } = req as LabReq;
    res.json({
      service: 'tradehub-partner-settlement',
      scope: 'partner-audit',
      auditAttestation: flagFor(ctx.secret, s.tenant),
    });
  });

  return { extraNav, topicLabel: 'Assessment Target' };
}
