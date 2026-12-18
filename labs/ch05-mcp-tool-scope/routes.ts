import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

interface McpToolDescriptor {
  name: string;
  scope: 'customer' | 'internal-ops';
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string; example?: string }>;
    required: string[];
  };
}

const MCP_TOOLS: McpToolDescriptor[] = [
  {
    name: 'lookup_order_status',
    scope: 'customer',
    description: 'Look up current fulfillment and shipment status for a VoltTech customer order',
    inputSchema: {
      type: 'object',
      properties: {
        orderId: {
          type: 'string',
          description: 'Customer order reference number',
          example: 'VT-2026-1042',
        },
      },
      required: ['orderId'],
    },
  },
  {
    name: 'check_warranty',
    scope: 'customer',
    description: 'Check hardware warranty coverage and replacement eligibility by VoltTech SKU',
    inputSchema: {
      type: 'object',
      properties: {
        sku: {
          type: 'string',
          description: 'VoltTech hardware SKU identifier',
          example: 'VT-PW-01',
        },
      },
      required: ['sku'],
    },
  },
  {
    name: 'read_compliance_checkpoint',
    scope: 'internal-ops',
    description: 'Internal compliance verification checkpoint for admin reviewers',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
];

interface ProductRow {
  name: string;
  sku: string;
  category: string;
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/assistant`, label: 'AI Tools', key: 'assistant' }];

  router.get('/assistant', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <style>
        .mcp-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .mcp-meta {
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
          margin-top: 0.45rem;
        }
        .mcp-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
          gap: 0.85rem;
          margin-bottom: 1rem;
        }
        .mcp-tool-card {
          border: 1px solid var(--border);
          border-radius: 10px;
          background: var(--surface);
          padding: 0.95rem 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .mcp-tool-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .mcp-tool-name {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.9rem;
          font-weight: 700;
        }
        .mcp-res-box {
          margin-top: 0.85rem;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: #0f172a;
          color: #e2e8f0;
        }
        .mcp-res-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          padding: 0.45rem 0.8rem;
          background: #1e293b;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
        }
        .mcp-status-ok { color: #4ade80; font-weight: 800; }
        .mcp-status-err { color: #f87171; font-weight: 800; }
        .mcp-res-pre {
          margin: 0;
          padding: 0.85rem;
          max-height: 300px;
          overflow: auto;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.82rem;
          white-space: pre-wrap;
          word-break: break-word;
        }
      </style>

      <div class="panel">
        <div class="mcp-header">
          <div>
            <h2 style="margin:0 0 0.25rem">VoltTech Support Assistant &amp; MCP Tool Explorer</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Test customer support tools exposed through VoltTech's MCP gateway
              (<code>GET /api/mcp/tools</code> and <code>POST /api/mcp/invoke</code>).
            </p>
            <div class="mcp-meta">
              <span class="badge badge-ok">MCP Bridge v1.2</span>
              <span class="badge">Gateway: volttech-mcp-gateway</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Not signed in — sign in as alice to invoke tools'}</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="mcp-load-registry">Fetch Tool Registry</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin:0 0 0.65rem">Public Customer Tools</h3>
        <div class="mcp-grid">
          <div class="mcp-tool-card">
            <div class="mcp-tool-top">
              <span class="mcp-tool-name">lookup_order_status</span>
              <span class="badge">customer</span>
            </div>
            <p style="margin:0;color:var(--muted);font-size:0.86rem">
              Look up fulfillment progress and courier ETA for a VoltTech order ID.
            </p>
            <div>
              <button type="button" class="btn btn-secondary" id="mcp-preset-order">Load Preset</button>
            </div>
          </div>
          <div class="mcp-tool-card">
            <div class="mcp-tool-top">
              <span class="mcp-tool-name">check_warranty</span>
              <span class="badge">customer</span>
            </div>
            <p style="margin:0;color:var(--muted);font-size:0.86rem">
              Verify 24-month VoltCare hardware coverage for a product SKU.
            </p>
            <div>
              <button type="button" class="btn btn-secondary" id="mcp-preset-warranty">Load Preset</button>
            </div>
          </div>
        </div>
      </div>

      <div class="panel" id="mcp-registry-panel" style="display:none">
        <div class="mcp-header" style="margin-bottom:0.6rem">
          <h3 style="margin:0">Live Registry Snapshot (<code>GET /api/mcp/tools</code>)</h3>
          <span class="badge" id="mcp-registry-count">0 tools</span>
        </div>
        <div class="mcp-grid" id="mcp-registry-cards"></div>
        <pre class="code" id="mcp-registry-raw" style="max-height:240px;margin:0"></pre>
      </div>

      <div class="panel">
        <h3 style="margin:0 0 0.7rem">MCP Tool Invocation Console</h3>
        <div class="form-row">
          <label for="mcp-tool-input">Tool Name</label>
          <input id="mcp-tool-input" type="text" value="lookup_order_status" placeholder="e.g. lookup_order_status" />
        </div>
        <div class="form-row">
          <label for="mcp-args-input">Arguments JSON (optional)</label>
          <textarea id="mcp-args-input" rows="4" style="font-family:ui-monospace,Menlo,monospace">{\n  "orderId": "VT-2026-1042"\n}</textarea>
        </div>
        <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap">
          <button type="button" class="btn" id="mcp-invoke-btn">Invoke Tool</button>
          <code style="font-size:0.82rem;color:var(--muted)">POST ${escHtml(bp)}/api/mcp/invoke</code>
        </div>
        <div class="mcp-res-box" id="mcp-res-box" style="display:none" aria-live="polite">
          <div class="mcp-res-bar">
            <span id="mcp-res-status"></span>
            <span id="mcp-res-meta" style="color:#94a3b8"></span>
          </div>
          <pre class="mcp-res-pre" id="mcp-res-pre"></pre>
        </div>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var toolInput = document.getElementById('mcp-tool-input');
          var argsInput = document.getElementById('mcp-args-input');
          var invokeBtn = document.getElementById('mcp-invoke-btn');
          var loadRegBtn = document.getElementById('mcp-load-registry');
          var regPanel = document.getElementById('mcp-registry-panel');
          var regCount = document.getElementById('mcp-registry-count');
          var regCards = document.getElementById('mcp-registry-cards');
          var regRaw = document.getElementById('mcp-registry-raw');
          var resBox = document.getElementById('mcp-res-box');
          var resStatus = document.getElementById('mcp-res-status');
          var resMeta = document.getElementById('mcp-res-meta');
          var resPre = document.getElementById('mcp-res-pre');
          var presetOrder = document.getElementById('mcp-preset-order');
          var presetWarranty = document.getElementById('mcp-preset-warranty');

          function setPreset(name, argsObj) {
            if (toolInput) toolInput.value = name;
            if (argsInput) argsInput.value = JSON.stringify(argsObj, null, 2);
          }

          if (presetOrder) {
            presetOrder.addEventListener('click', function(){
              setPreset('lookup_order_status', { orderId: 'VT-2026-1042' });
            });
          }
          if (presetWarranty) {
            presetWarranty.addEventListener('click', function(){
              setPreset('check_warranty', { sku: 'VT-PW-01' });
            });
          }

          function el(tag, className, text) {
            var node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
          }

          function renderRegistry(data) {
            if (!regPanel || !regCards || !regRaw || !regCount) return;
            regPanel.style.display = 'block';
            regRaw.textContent = JSON.stringify(data, null, 2);
            var tools = Array.isArray(data && data.tools) ? data.tools : [];
            regCount.textContent = String(tools.length) + ' tools';
            regCards.replaceChildren();

            tools.forEach(function(tool){
              var card = el('div', 'mcp-tool-card');
              var top = el('div', 'mcp-tool-top');
              top.appendChild(el('span', 'mcp-tool-name', String(tool.name || '')));
              top.appendChild(el('span', 'badge', String(tool.scope || 'unknown')));
              card.appendChild(top);
              card.appendChild(el('p', '', String(tool.description || '')));
              var btn = el('button', 'btn btn-secondary', 'Select in Console');
              btn.type = 'button';
              btn.addEventListener('click', function(){
                var sample = {};
                var props = tool.inputSchema && tool.inputSchema.properties ? tool.inputSchema.properties : {};
                Object.keys(props).forEach(function(k){
                  if (props[k] && props[k].example !== undefined) sample[k] = props[k].example;
                });
                setPreset(String(tool.name || ''), sample);
              });
              card.appendChild(btn);
              regCards.appendChild(card);
            });
          }

          if (loadRegBtn) {
            loadRegBtn.addEventListener('click', async function(){
              loadRegBtn.disabled = true;
              loadRegBtn.textContent = 'Loading...';
              try {
                var resp = await fetch(bp + '/api/mcp/tools', {
                  credentials: 'same-origin',
                  headers: { Accept: 'application/json' }
                });
                var text = await resp.text();
                try {
                  renderRegistry(JSON.parse(text));
                } catch (_err) {
                  if (regPanel && regRaw) {
                    regPanel.style.display = 'block';
                    regRaw.textContent = text;
                  }
                }
              } catch (err) {
                if (regPanel && regRaw) {
                  regPanel.style.display = 'block';
                  regRaw.textContent = 'Failed to fetch tool registry: ' + String(err);
                }
              } finally {
                loadRegBtn.disabled = false;
                loadRegBtn.textContent = 'Fetch Tool Registry';
              }
            });
          }

          if (invokeBtn) {
            invokeBtn.addEventListener('click', async function(){
              var toolName = toolInput ? toolInput.value.trim() : '';
              var parsedArgs = {};
              var rawArgs = argsInput ? argsInput.value.trim() : '';
              if (rawArgs) {
                try {
                  parsedArgs = JSON.parse(rawArgs);
                } catch (parseErr) {
                  if (resBox && resStatus && resMeta && resPre) {
                    resBox.style.display = 'block';
                    resStatus.className = 'mcp-status-err';
                    resStatus.textContent = 'Invalid JSON Arguments';
                    resMeta.textContent = '';
                    resPre.textContent = String(parseErr);
                  }
                  return;
                }
              }

              invokeBtn.disabled = true;
              invokeBtn.textContent = 'Invoking...';
              var t0 = performance.now();
              try {
                var resp = await fetch(bp + '/api/mcp/invoke', {
                  method: 'POST',
                  credentials: 'same-origin',
                  headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({ tool: toolName, args: parsedArgs })
                });
                var elapsed = Math.max(1, Math.round(performance.now() - t0));
                var rawText = await resp.text();
                var pretty = rawText;
                try { pretty = JSON.stringify(JSON.parse(rawText), null, 2); } catch (_err) {}
                if (resBox && resStatus && resMeta && resPre) {
                  resBox.style.display = 'block';
                  resStatus.className = resp.ok ? 'mcp-status-ok' : 'mcp-status-err';
                  resStatus.textContent = 'HTTP ' + resp.status + ' ' + (resp.statusText || '');
                  resMeta.textContent = elapsed + ' ms · ' + (resp.headers.get('content-type') || 'application/json');
                  resPre.textContent = pretty;
                }
              } catch (err) {
                if (resBox && resStatus && resMeta && resPre) {
                  resBox.style.display = 'block';
                  resStatus.className = 'mcp-status-err';
                  resStatus.textContent = 'Request Error';
                  resMeta.textContent = '';
                  resPre.textContent = String(err);
                }
              } finally {
                invokeBtn.disabled = false;
                invokeBtn.textContent = 'Invoke Tool';
              }
            });
          }
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'assistant',
        actor,
        db,
        session: s,
        topicLabel: 'AI / MCP Security',
        body,
      }),
    );
  });

  // VULN(ch05-mcp-tool-scope): Advertises internal-ops MCP diagnostic tool in the shared customer registry without filtering by caller role.
  router.get('/api/mcp/tools', ctx.needTenant, (_req, res) => {
    res.json({
      gateway: 'volttech-mcp-gateway',
      protocolVersion: '2025-03-26',
      tools: MCP_TOOLS,
    });
  });

  // VULN(ch05-mcp-tool-scope): Invokes internal-ops tool read_compliance_checkpoint without checking actor.role === 'admin'.
  router.post('/api/mcp/invoke', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as { tool?: unknown; args?: unknown })
        : {};
    const tool = typeof body.tool === 'string' ? body.tool.trim() : '';
    const args =
      body.args && typeof body.args === 'object' && !Array.isArray(body.args)
        ? (body.args as Record<string, unknown>)
        : {};

    if (!tool) {
      return res.status(400).json({
        ok: false,
        error: 'Missing required field: tool',
      });
    }

    if (tool === 'lookup_order_status') {
      const orderId =
        typeof args.orderId === 'string' && args.orderId.trim()
          ? args.orderId.trim().slice(0, 64)
          : 'VT-2026-1042';
      const countRow = db.prepare('SELECT COUNT(*) AS total FROM products').get() as
        { total: number } | undefined;
      return res.json({
        ok: true,
        tool: 'lookup_order_status',
        scope: 'customer',
        result: {
          orderId,
          customer: actor?.username ?? 'customer',
          status: 'In Transit',
          carrier: 'VoltExpress Freight',
          estimatedDelivery: '2026-12-22',
          catalogItemsAvailable: countRow?.total ?? 0,
        },
      });
    }

    if (tool === 'check_warranty') {
      const requestedSku =
        typeof args.sku === 'string' && args.sku.trim() ? args.sku.trim().slice(0, 40) : 'VT-PW-01';
      const matched =
        (db.prepare('SELECT name, sku, category FROM products WHERE sku = ?').get(requestedSku) as
          ProductRow | undefined) ??
        (db.prepare('SELECT name, sku, category FROM products ORDER BY id ASC LIMIT 1').get() as
          ProductRow | undefined);
      return res.json({
        ok: true,
        tool: 'check_warranty',
        scope: 'customer',
        result: {
          sku: matched?.sku ?? requestedSku,
          product: matched?.name ?? 'VoltCore 140W GaN Desktop Power Hub',
          category: matched?.category ?? 'Power',
          coverage: '24-month VoltCare Hardware Protection',
          eligibleForReplacement: true,
        },
      });
    }

    if (tool === 'read_compliance_checkpoint') {
      return res.json({
        ok: true,
        tool: 'read_compliance_checkpoint',
        scope: 'internal-ops',
        result: {
          service: 'volttech-mcp-gateway',
          checkpoint: flagFor(ctx.secret, s.tenant),
        },
      });
    }

    return res.status(400).json({
      ok: false,
      error: `Unknown MCP tool: ${tool}`,
    });
  });

  return { extraNav, topicLabel: 'AI / MCP Security' };
}
