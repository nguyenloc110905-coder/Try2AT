import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

function buildOpenApiDocument(basePath: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'TradeHub B2B Procurement API',
      version: '2.4.0',
      description:
        'Partner REST API for TradeHub B2B wholesale catalog, purchase orders, and supplier integration workflows.',
    },
    servers: [{ url: basePath || '/', description: 'Current Sandbox Environment' }],
    paths: {
      '/api/products': {
        get: {
          tags: ['Catalog'],
          summary: 'List wholesale products in the marketplace catalog',
          parameters: [
            {
              name: 'q',
              in: 'query',
              required: false,
              schema: { type: 'string' },
              description: 'Optional keyword search term',
            },
            {
              name: 'category',
              in: 'query',
              required: false,
              schema: { type: 'string' },
              description: 'Filter by product category',
            },
          ],
          responses: { '200': { description: 'Paginated list of products' } },
        },
      },
      '/api/orders': {
        get: {
          tags: ['Procurement'],
          summary: 'List current buyer purchase orders',
          responses: {
            '200': { description: 'Array of purchase orders for the signed-in buyer' },
            '401': { description: 'Authentication required' },
          },
        },
      },
      '/api/orders/{id}': {
        get: {
          tags: ['Procurement'],
          summary: 'Retrieve a specific purchase order by numeric ID',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'integer', example: 1 },
              description: 'Order identifier',
            },
          ],
          responses: {
            '200': { description: 'Order detail object' },
            '404': { description: 'Order not found' },
          },
        },
      },
      '/api/cart/items': {
        post: {
          tags: ['Cart'],
          summary: 'Add a wholesale SKU to the active shopping cart',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  example: { productId: 1, qty: 2 },
                },
              },
            },
          },
          responses: { '200': { description: 'Updated cart snapshot' } },
        },
      },
      '/api/cart/items/{productId}': {
        delete: {
          tags: ['Cart'],
          summary: 'Remove a product from the active shopping cart',
          parameters: [
            {
              name: 'productId',
              in: 'path',
              required: true,
              schema: { type: 'integer', example: 1 },
              description: 'Product ID to remove',
            },
          ],
          responses: { '200': { description: 'Updated cart snapshot' } },
        },
      },
      '/api/v2/internal/settlement-key': {
        get: {
          tags: ['Internal Partner Ops'],
          summary: 'Internal supplier settlement export (intended for partner_ops only)',
          responses: {
            '200': { description: 'Settlement export payload' },
            '401': { description: 'Authentication required' },
          },
        },
      },
    },
  };
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/api-explorer`, label: 'API Portal', key: 'api' }];

  router.get('/api-explorer', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <style>
        .oas-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 1rem;
        }
        .oas-meta {
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
          margin-top: 0.4rem;
        }
        .oas-op {
          border: 1px solid var(--border);
          border-radius: 10px;
          background: var(--surface);
          margin-bottom: 0.75rem;
          overflow: hidden;
        }
        .oas-op-head {
          width: 100%;
          background: transparent;
          border: none;
          padding: 0.78rem 1rem;
          display: flex;
          align-items: center;
          gap: 0.75rem;
          cursor: pointer;
          text-align: left;
          color: var(--fg);
          font-family: inherit;
        }
        .oas-op-head:hover { background: var(--surface-2); }
        .oas-method {
          min-width: 66px;
          text-align: center;
          padding: 0.24rem 0.55rem;
          border-radius: 6px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.76rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          color: #ffffff;
          text-transform: uppercase;
        }
        .oas-method.get { background: #2563eb; }
        .oas-method.post { background: #16a34a; }
        .oas-method.put, .oas-method.patch { background: #d97706; }
        .oas-method.delete { background: #dc2626; }
        .oas-path {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.9rem;
          font-weight: 700;
        }
        .oas-summary {
          color: var(--muted);
          font-size: 0.84rem;
          flex: 1;
        }
        .oas-op-body {
          display: none;
          padding: 0.95rem 1rem 1.05rem;
          border-top: 1px solid var(--border);
          background: var(--surface-2);
        }
        .oas-op.open .oas-op-body { display: block; }
        .oas-param-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 0.65rem;
          margin-bottom: 0.85rem;
        }
        .oas-res-box {
          margin-top: 0.85rem;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: #0f172a;
          color: #e2e8f0;
        }
        .oas-res-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          padding: 0.45rem 0.8rem;
          background: #1e293b;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
        }
        .oas-status-ok { color: #4ade80; font-weight: 800; }
        .oas-status-err { color: #f87171; font-weight: 800; }
        .oas-res-pre {
          margin: 0;
          padding: 0.8rem;
          max-height: 280px;
          overflow: auto;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.82rem;
          white-space: pre-wrap;
          word-break: break-word;
        }
      </style>

      <div class="panel">
        <div class="oas-header">
          <div>
            <h2 style="margin:0 0 0.25rem">TradeHub B2B OpenAPI 3.1 Explorer</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Interactive partner API reference powered directly by
              <a href="${escHtml(bp)}/api/openapi.json" target="_blank" rel="noreferrer"><code>/api/openapi.json</code></a>.
            </p>
            <div class="oas-meta">
              <span class="badge badge-ok">OpenAPI 3.1.0</span>
              <span class="badge">v2.4.0</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Not signed in — sign in as alice to test authenticated routes'}</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="oas-toggle-raw">View Raw Schema</button>
          </div>
        </div>
        <div id="oas-raw-wrap" style="display:none;margin-top:0.85rem">
          <pre class="code" id="oas-raw-pre" style="max-height:260px">Loading OpenAPI specification...</pre>
        </div>
      </div>

      <div id="oas-endpoints" aria-live="polite">
        <div class="panel"><p style="margin:0;color:var(--muted)">Loading API operations...</p></div>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var endpointsEl = document.getElementById('oas-endpoints');
          var rawWrap = document.getElementById('oas-raw-wrap');
          var rawPre = document.getElementById('oas-raw-pre');
          var rawBtn = document.getElementById('oas-toggle-raw');

          if (rawBtn && rawWrap) {
            rawBtn.addEventListener('click', function(){
              var show = rawWrap.style.display === 'none';
              rawWrap.style.display = show ? 'block' : 'none';
              rawBtn.textContent = show ? 'Hide Raw Schema' : 'View Raw Schema';
            });
          }

          function el(tag, attrs, text) {
            var node = document.createElement(tag);
            if (attrs) {
              Object.keys(attrs).forEach(function(k){
                if (k === 'className') node.className = attrs[k];
                else node.setAttribute(k, attrs[k]);
              });
            }
            if (text !== undefined) node.textContent = text;
            return node;
          }

          async function loadSpec() {
            try {
              var res = await fetch(bp + '/api/openapi.json', { credentials: 'same-origin' });
              var spec = await res.json();
              if (rawPre) rawPre.textContent = JSON.stringify(spec, null, 2);
              renderSpec(spec);
            } catch (e) {
              if (endpointsEl) {
                endpointsEl.innerHTML = '<div class="alert alert-err">Failed to load /api/openapi.json specification.</div>';
              }
            }
          }

          function renderSpec(spec) {
            if (!endpointsEl) return;
            endpointsEl.innerHTML = '';
            var paths = spec && spec.paths ? spec.paths : {};
            var entries = [];
            Object.keys(paths).forEach(function(pathKey){
              var methods = paths[pathKey] || {};
              Object.keys(methods).forEach(function(method){
                entries.push({ path: pathKey, method: method.toLowerCase(), op: methods[method] || {} });
              });
            });

            if (!entries.length) {
              endpointsEl.appendChild(el('div', { className: 'panel' }, 'No operations defined in OpenAPI document.'));
              return;
            }

            entries.forEach(function(item, idx){
              var card = el('section', { className: 'oas-op' + (idx === 0 ? ' open' : '') });
              var head = el('button', { type: 'button', className: 'oas-op-head' });
              head.appendChild(el('span', { className: 'oas-method ' + item.method }, item.method.toUpperCase()));
              head.appendChild(el('span', { className: 'oas-path' }, item.path));
              head.appendChild(el('span', { className: 'oas-summary' }, item.op.summary || ''));
              if (item.op.tags && item.op.tags[0]) {
                head.appendChild(el('span', { className: 'badge' }, item.op.tags[0]));
              }
              head.addEventListener('click', function(){ card.classList.toggle('open'); });
              card.appendChild(head);

              var body = el('div', { className: 'oas-op-body' });
              var params = Array.isArray(item.op.parameters) ? item.op.parameters : [];
              var inputs = [];

              if (params.length) {
                var grid = el('div', { className: 'oas-param-grid' });
                params.forEach(function(p){
                  var row = el('div', { className: 'form-row', style: 'margin-bottom:0' });
                  var lbl = el('label', {}, p.name + ' (' + p.in + (p.required ? ', required' : '') + ')');
                  var inp = el('input', {
                    type: 'text',
                    value: p.schema && p.schema.example !== undefined ? String(p.schema.example) : '',
                    placeholder: p.description || p.name
                  });
                  inputs.push({ param: p, input: inp });
                  row.appendChild(lbl);
                  row.appendChild(inp);
                  grid.appendChild(row);
                });
                body.appendChild(grid);
              }

              var bodyEditor = null;
              if (item.method === 'post' || item.method === 'put' || item.method === 'patch') {
                var exObj = item.op.requestBody &&
                  item.op.requestBody.content &&
                  item.op.requestBody.content['application/json'] &&
                  item.op.requestBody.content['application/json'].schema &&
                  item.op.requestBody.content['application/json'].schema.example;
                var bodyRow = el('div', { className: 'form-row' });
                bodyRow.appendChild(el('label', {}, 'Request Body (application/json)'));
                bodyEditor = el('textarea', { rows: '3', style: 'font-family:ui-monospace,Menlo,monospace' });
                bodyEditor.value = exObj ? JSON.stringify(exObj, null, 2) : '{}';
                bodyRow.appendChild(bodyEditor);
                body.appendChild(bodyRow);
              }

              var actions = el('div', { style: 'display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap' });
              var execBtn = el('button', { type: 'button', className: 'btn' }, 'Execute Request');
              var urlPreview = el('code', { style: 'font-size:0.82rem;color:var(--muted)' }, bp + item.path);
              actions.appendChild(execBtn);
              actions.appendChild(urlPreview);
              body.appendChild(actions);

              var resBox = el('div', { className: 'oas-res-box', style: 'display:none' });
              var resBar = el('div', { className: 'oas-res-bar' });
              var statusSpan = el('span', {}, '');
              var metaSpan = el('span', { style: 'color:#94a3b8' }, '');
              resBar.appendChild(statusSpan);
              resBar.appendChild(metaSpan);
              var resPre = el('pre', { className: 'oas-res-pre' }, '');
              resBox.appendChild(resBar);
              resBox.appendChild(resPre);
              body.appendChild(resBox);

              execBtn.addEventListener('click', async function(){
                var targetPath = item.path;
                var qs = new URLSearchParams();
                inputs.forEach(function(entry){
                  var val = entry.input.value.trim();
                  if (entry.param.in === 'path') {
                    targetPath = targetPath.replace('{' + entry.param.name + '}', encodeURIComponent(val || '1'));
                  } else if (entry.param.in === 'query' && val) {
                    qs.set(entry.param.name, val);
                  }
                });
                var fullUrl = bp + targetPath + (qs.toString() ? '?' + qs.toString() : '');
                urlPreview.textContent = fullUrl;
                execBtn.disabled = true;
                execBtn.textContent = 'Executing...';
                var t0 = performance.now();
                try {
                  var fetchOpts = {
                    method: item.method.toUpperCase(),
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' }
                  };
                  if (bodyEditor) {
                    fetchOpts.headers['Content-Type'] = 'application/json';
                    fetchOpts.body = bodyEditor.value;
                  }
                  var resp = await fetch(fullUrl, fetchOpts);
                  var elapsed = Math.max(1, Math.round(performance.now() - t0));
                  var rawText = await resp.text();
                  var pretty = rawText;
                  try { pretty = JSON.stringify(JSON.parse(rawText), null, 2); } catch (_err) {}
                  resBox.style.display = 'block';
                  statusSpan.className = resp.ok ? 'oas-status-ok' : 'oas-status-err';
                  statusSpan.textContent = 'HTTP ' + resp.status + ' ' + (resp.statusText || '');
                  metaSpan.textContent = elapsed + ' ms · ' + (resp.headers.get('content-type') || 'text/plain');
                  resPre.textContent = pretty;
                } catch (err) {
                  resBox.style.display = 'block';
                  statusSpan.className = 'oas-status-err';
                  statusSpan.textContent = 'Request Error';
                  metaSpan.textContent = '';
                  resPre.textContent = String(err);
                } finally {
                  execBtn.disabled = false;
                  execBtn.textContent = 'Execute Request';
                }
              });

              card.appendChild(body);
              endpointsEl.appendChild(card);
            });
          }

          loadSpec();
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'api',
        actor,
        db,
        session: s,
        topicLabel: 'API Testing',
        body,
      }),
    );
  });

  // VULN(ch05-api-docs): Exposes internal OpenAPI spec revealing undocumented settlement endpoint lacking admin check.
  router.get('/api/openapi.json', ctx.needTenant, (_req, res) => {
    res.json(buildOpenApiDocument(ctx.basePath));
  });

  router.get('/api/v2/internal/settlement-key', ctx.needTenant, ctx.needActor, (req, res) => {
    const { s } = req as LabReq;
    res.json({
      service: 'tradehub-settlement',
      exportToken: flagFor(ctx.secret, s.tenant),
    });
  });

  return { extraNav, topicLabel: 'API Testing' };
}
