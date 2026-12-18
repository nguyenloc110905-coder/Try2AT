import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

function buildRegistryManifest(basePath: string) {
  return {
    service: 'volttech-diagnostic-registry',
    version: '2.1.0',
    endpoint: `${basePath || ''}/api/registry/run`,
    tools: [
      {
        name: 'check_firmware_status',
        scope: 'public',
        description: 'Returns nominal firmware build metadata for the active diagnostic bench.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'export_exam_attestation',
        scope: 'internal-admin',
        description:
          'Exports signed tenant diagnostic attestation bundle (intended for registry_admin).',
        parameters: { type: 'object', properties: {} },
      },
    ],
  };
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/registry`, label: 'Tool Registry', key: 'registry' }];

  router.get('/registry', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">VoltTech Diagnostic Tool Registry</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Machine-readable tool manifest served from
              <a href="${escHtml(bp)}/api/registry/manifest" target="_blank" rel="noreferrer"><code>/api/registry/manifest</code></a>.
            </p>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.5rem">
              <span class="badge badge-ok">Registry v2.1.0</span>
              <span class="badge">JSON RPC</span>
              <span class="badge">${
                actor
                  ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})`
                  : 'Not signed in — authenticate on Account page'
              }</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="registry-refresh-btn">Load Manifest JSON</button>
          </div>
        </div>
        <pre class="code" id="registry-preview" style="margin-top:0.9rem;max-height:360px">Loading /api/registry/manifest...</pre>
      </div>
      <script>
        (function(){
          var bp = ${safeBpJs};
          var pre = document.getElementById('registry-preview');
          var btn = document.getElementById('registry-refresh-btn');
          async function load() {
            try {
              var resp = await fetch(bp + '/api/registry/manifest', { credentials: 'same-origin' });
              var data = await resp.json();
              if (pre) pre.textContent = JSON.stringify(data, null, 2);
            } catch (err) {
              if (pre) pre.textContent = 'Failed to fetch /api/registry/manifest: ' + String(err);
            }
          }
          if (btn) btn.addEventListener('click', load);
          load();
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'registry',
        actor,
        db,
        session: s,
        topicLabel: 'Assessment Target',
        body,
      }),
    );
  });

  router.get('/api/registry/manifest', ctx.needTenant, (_req, res) => {
    res.json(buildRegistryManifest(ctx.basePath));
  });

  // VULN(ch90-exam-registry): Diagnostic tool runner allows any authenticated actor to invoke privileged attestation tool without role enforcement.
  router.post('/api/registry/run', ctx.needTenant, ctx.needActor, (req, res) => {
    const { s } = req as LabReq;
    const rawTool = (req.body as { tool?: unknown } | undefined)?.tool;
    const tool = typeof rawTool === 'string' ? rawTool.trim() : '';

    if (tool === 'check_firmware_status') {
      res.json({
        ok: true,
        tool: 'check_firmware_status',
        status: 'nominal',
        firmware: 'vt-diag-2.1.0',
      });
      return;
    }

    if (tool === 'export_exam_attestation') {
      res.json({
        ok: true,
        tool: 'export_exam_attestation',
        attestation: flagFor(ctx.secret, s.tenant),
      });
      return;
    }

    res.status(400).json({
      ok: false,
      error: 'Unknown or unsupported diagnostic tool.',
      code: 'invalid_tool',
    });
  });

  return { extraNav, topicLabel: 'Assessment Target' };
}
