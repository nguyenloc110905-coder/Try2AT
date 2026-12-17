import express, { type Request, type Response, type Router } from 'express';
import type { LabContext, LabReq } from '../context.ts';
import type { Db } from '../tenant.ts';
import { escHtml } from '../ui.ts';

export interface WebhookEventRecord {
  id: number;
  tenant_id: string;
  token: string;
  method: string;
  path: string;
  query: string;
  headers_json: string;
  body: string;
  ip: string;
  created_at: number;
}

export function countWebhookEvents(db: Db, tenantId: string): number {
  const row = db
    .prepare('SELECT COUNT(*) AS cnt FROM webhook_events WHERE tenant_id = ?')
    .get(tenantId) as { cnt: number } | undefined;
  return row?.cnt ?? 0;
}

export function listWebhookEvents(db: Db, tenantId: string, limit = 100): WebhookEventRecord[] {
  return db
    .prepare(
      `SELECT id, tenant_id, token, method, path, query, headers_json, body, ip, created_at
       FROM webhook_events
       WHERE tenant_id = ?
       ORDER BY id DESC
       LIMIT ?`,
    )
    .all(tenantId, limit) as WebhookEventRecord[];
}

export function clearWebhookEvents(db: Db, tenantId: string): void {
  db.prepare('DELETE FROM webhook_events WHERE tenant_id = ?').run(tenantId);
}

function summarizeHeaders(headers: Request['headers']): string {
  const summary: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(headers)) {
    if (count >= 24) break;
    const key = k.toLowerCase();
    if (key === 'cookie' || key === 'authorization') {
      summary[key] = '[redacted]';
    } else if (Array.isArray(v)) {
      summary[key] = v.join(', ').slice(0, 200);
    } else if (typeof v === 'string') {
      summary[key] = v.slice(0, 200);
    }
    count++;
  }
  return JSON.stringify(summary, null, 2);
}

function extractBodySnippet(body: unknown): string {
  if (body == null) return '';
  if (typeof body === 'string') return body.slice(0, 2048);
  if (Buffer.isBuffer(body)) return body.toString('utf8', 0, 2048);
  if (typeof body === 'object') {
    const keys = Object.keys(body as Record<string, unknown>);
    if (keys.length === 0) return '';
    try {
      return JSON.stringify(body).slice(0, 2048);
    } catch {
      return '';
    }
  }
  return String(body).slice(0, 2048);
}

export function registerWebhookInspectorRoutes(router: Router, ctx: LabContext): void {
  const textParser = express.text({ type: ['text/*', 'application/xml'], limit: '16kb' });

  const handleIncomingHook = (req: Request, res: Response) => {
    const rawToken = String(req.params.token ?? '')
      .trim()
      .toLowerCase();
    const tenantId = ctx.tenants.resolveWebhookToken(rawToken);
    if (!tenantId) {
      return void res.status(404).json({ ok: false, error: 'Unknown webhook token' });
    }

    const db = ctx.tenants.open(tenantId);
    const rawUrl = req.originalUrl || req.url || '';
    const qIdx = rawUrl.indexOf('?');
    const query = qIdx >= 0 ? rawUrl.slice(qIdx + 1).slice(0, 500) : '';
    const prefix = `/hook/${rawToken}`;
    const subPath = req.path.toLowerCase().startsWith(prefix)
      ? req.path.slice(prefix.length) || '/'
      : req.path;
    const ip = String(req.ip || req.socket?.remoteAddress || '127.0.0.1').slice(0, 64);
    const headersJson = summarizeHeaders(req.headers);
    const bodySnippet = extractBodySnippet(req.body);

    db.prepare(
      `INSERT INTO webhook_events(tenant_id, token, method, path, query, headers_json, body, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(tenantId, rawToken, req.method, subPath, query, headersJson, bodySnippet, ip, Date.now());

    res.status(200).json({ ok: true });
  };

  router.all(['/hook/:token', '/hook/:token/*'], textParser, handleIncomingHook);

  router.get('/webhooks', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const token = ctx.tenants.webhookTokenFor(s.tenant);
    const callbackPath = `${ctx.basePath}/hook/${token}/ping`;
    const host = req.get('host');
    const fullCallbackUrl = host ? `${req.protocol}://${host}${callbackPath}` : callbackPath;
    const events = listWebhookEvents(db, s.tenant, 100);

    const rowsHtml = events.length
      ? events
          .map((e) => {
            const dt = new Date(e.created_at).toISOString().replace('T', ' ').slice(0, 19);
            return `<tr>
              <td><span class="badge">${escHtml(e.method)}</span></td>
              <td>
                <code>${escHtml(e.path)}${e.query ? `?${escHtml(e.query)}` : ''}</code>
                <div style="font-size:0.78rem;color:var(--muted);margin-top:0.2rem">IP: ${escHtml(e.ip)} · ${escHtml(dt)}</div>
              </td>
              <td><pre class="code" style="margin:0;max-height:140px;font-size:0.76rem">${escHtml(e.headers_json)}</pre></td>
              <td>${e.body ? `<pre class="code" style="margin:0;max-height:140px;font-size:0.76rem">${escHtml(e.body)}</pre>` : '<span style="color:var(--muted)">—</span>'}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="4" style="color:var(--muted)">No webhook callbacks captured yet. Send an HTTP request to your unique callback URL above to inspect it here.</td></tr>`;

    const safeCallbackJs = JSON.stringify(callbackPath);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">Webhook Inspector</h2>
            <p style="margin:0;color:var(--muted);font-size:0.88rem">Inspect incoming HTTP callbacks sent to your tenant's unique webhook endpoint.</p>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <button type="button" class="btn" id="try2at-send-ping">Send Test Ping</button>
            <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/webhooks">Refresh</a>
            <form method="post" action="${escHtml(ctx.basePath)}/webhooks/clear" style="margin:0">
              <button class="btn btn-secondary" type="submit">Clear History</button>
            </form>
          </div>
        </div>
        <div style="margin-top:1rem;padding:0.85rem 1rem;border-radius:9px;background:var(--surface-2);border:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap">
          <div>
            <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted)">Your Unique Callback URL</div>
            <code id="try2at-webhook-url" style="font-size:0.9rem;word-break:break-all">${escHtml(fullCallbackUrl)}</code>
            <div style="font-size:0.78rem;color:var(--muted);margin-top:0.2rem">Relative path: <code>${escHtml(callbackPath)}</code> (any subpath under <code>${escHtml(ctx.basePath)}/hook/${escHtml(token)}/*</code> is recorded)</div>
          </div>
          <button type="button" class="btn btn-secondary" id="try2at-copy-webhook">Copy URL</button>
        </div>
      </div>

      <div class="panel">
        <h2>Captured Requests (${events.length})</h2>
        <table class="table">
          <thead>
            <tr><th>Method</th><th>Path &amp; Query</th><th>Headers Summary</th><th>Body Snippet</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>

      <script>
        (function(){
          var copyBtn = document.getElementById('try2at-copy-webhook');
          var urlEl = document.getElementById('try2at-webhook-url');
          if (copyBtn && urlEl) {
            copyBtn.addEventListener('click', function(){
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(urlEl.textContent || '').then(function(){
                  copyBtn.textContent = 'Copied!';
                  setTimeout(function(){ copyBtn.textContent = 'Copy URL'; }, 1200);
                }).catch(function(){});
              }
            });
          }
          var pingBtn = document.getElementById('try2at-send-ping');
          if (pingBtn) {
            pingBtn.addEventListener('click', async function(){
              pingBtn.disabled = true;
              pingBtn.textContent = 'Sending...';
              try {
                await fetch(${safeCallbackJs} + '?source=inspector', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'X-Demo-Event': 'ping' },
                  body: JSON.stringify({ event: 'ping', ts: Date.now() })
                });
                window.location.reload();
              } finally {
                pingBtn.disabled = false;
                pingBtn.textContent = 'Send Test Ping';
              }
            });
          }
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'webhooks',
        topicLabel: 'Webhook Inspector',
        body,
      }),
    );
  });

  router.post('/webhooks/clear', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    clearWebhookEvents(db, s.tenant);
    if (req.is('application/json') || req.headers.accept?.includes('application/json')) {
      return void res.json({ ok: true });
    }
    res.redirect(`${ctx.basePath}/webhooks`);
  });

  router.get('/api/webhooks', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const token = ctx.tenants.webhookTokenFor(s.tenant);
    const events = listWebhookEvents(db, s.tenant, 100);
    res.json({
      token,
      callbackPath: `${ctx.basePath}/hook/${token}/ping`,
      count: events.length,
      events,
    });
  });
}
