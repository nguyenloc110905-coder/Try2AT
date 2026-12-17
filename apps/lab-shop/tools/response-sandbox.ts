import type { Router } from 'express';
import type { LabContext, LabReq } from '../context.ts';
import type { Db } from '../tenant.ts';
import { escHtml } from '../ui.ts';

export const ALLOWED_SANDBOX_CONTENT_TYPES = [
  'text/plain',
  'text/html',
  'application/json',
] as const;

export type SandboxContentType = (typeof ALLOWED_SANDBOX_CONTENT_TYPES)[number];

export interface SandboxResponseRecord {
  tenant_id: string;
  path: string;
  status_code: number;
  content_type: SandboxContentType;
  body: string;
  updated_at: number;
}

export interface SandboxLogRecord {
  id: number;
  tenant_id: string;
  method: string;
  path: string;
  query: string;
  ip: string;
  user_agent: string;
  source: string;
  created_at: number;
}

export interface SaveSandboxInput {
  path?: string;
  statusCode?: number | string;
  contentType?: string;
  body?: string;
}

export function normalizeContentType(raw?: string): SandboxContentType {
  const cleaned = String(raw ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if ((ALLOWED_SANDBOX_CONTENT_TYPES as readonly string[]).includes(cleaned)) {
    return cleaned as SandboxContentType;
  }
  return 'text/plain';
}

function normalizePath(raw?: string): string {
  const cleaned = String(raw ?? '/preview')
    .trim()
    .replace(/[\r\n]/g, '')
    .slice(0, 120);
  if (!cleaned) return '/preview';
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

function normalizeStatusCode(raw?: number | string): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 200;
  const code = Math.trunc(n);
  if (code < 200 || code > 599) return 200;
  return code;
}

export function getSandboxResponse(db: Db, tenantId: string): SandboxResponseRecord {
  const row = db
    .prepare(
      'SELECT tenant_id, path, status_code, content_type, body, updated_at FROM sandbox_responses WHERE tenant_id = ?',
    )
    .get(tenantId) as
    | {
        tenant_id: string;
        path: string;
        status_code: number;
        content_type: string;
        body: string;
        updated_at: number;
      }
    | undefined;

  if (!row) {
    return {
      tenant_id: tenantId,
      path: '/preview',
      status_code: 200,
      content_type: 'text/html',
      body: '<h1>Hello from Response Sandbox</h1>\n<p>Edit this mock HTTP response and open Preview to inspect headers and access logs.</p>',
      updated_at: 0,
    };
  }

  return {
    tenant_id: row.tenant_id,
    path: normalizePath(row.path),
    status_code: normalizeStatusCode(row.status_code),
    content_type: normalizeContentType(row.content_type),
    body: row.body,
    updated_at: row.updated_at,
  };
}

export function saveSandboxResponse(
  db: Db,
  tenantId: string,
  input: SaveSandboxInput,
): SandboxResponseRecord {
  const path = normalizePath(input.path);
  const statusCode = normalizeStatusCode(input.statusCode);
  const contentType = normalizeContentType(input.contentType);
  const body = String(input.body ?? '').slice(0, 32768);
  const now = Date.now();

  db.prepare(
    `INSERT INTO sandbox_responses(tenant_id, path, status_code, content_type, body, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(tenant_id) DO UPDATE SET
       path = excluded.path,
       status_code = excluded.status_code,
       content_type = excluded.content_type,
       body = excluded.body,
       updated_at = excluded.updated_at`,
  ).run(tenantId, path, statusCode, contentType, body, now);

  return {
    tenant_id: tenantId,
    path,
    status_code: statusCode,
    content_type: contentType,
    body,
    updated_at: now,
  };
}

export function listSandboxLogs(db: Db, tenantId: string, limit = 50): SandboxLogRecord[] {
  return db
    .prepare(
      `SELECT id, tenant_id, method, path, query, ip, user_agent, source, created_at
       FROM sandbox_logs
       WHERE tenant_id = ?
       ORDER BY id DESC
       LIMIT ?`,
    )
    .all(tenantId, limit) as SandboxLogRecord[];
}

export function clearSandboxLogs(db: Db, tenantId: string): void {
  db.prepare('DELETE FROM sandbox_logs WHERE tenant_id = ?').run(tenantId);
}

export function registerResponseSandboxRoutes(router: Router, ctx: LabContext): void {
  router.get('/sandbox', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const saved = req.query.saved === '1';
    const current = getSandboxResponse(db, s.tenant);
    const logs = listSandboxLogs(db, s.tenant, 50);
    const previewUrl = `${ctx.basePath}/sandbox/preview`;

    const ctOptions = ALLOWED_SANDBOX_CONTENT_TYPES.map(
      (ct) =>
        `<option value="${escHtml(ct)}"${current.content_type === ct ? ' selected' : ''}>${escHtml(ct)}</option>`,
    ).join('');

    const logRows = logs.length
      ? logs
          .map((l) => {
            const dt = new Date(l.created_at).toISOString().replace('T', ' ').slice(0, 19);
            return `<tr>
              <td><span class="badge">${escHtml(l.method)}</span></td>
              <td><code>${escHtml(l.path)}${l.query ? `?${escHtml(l.query)}` : ''}</code></td>
              <td style="font-size:0.82rem;color:var(--muted)">${escHtml(l.ip)}</td>
              <td style="font-size:0.82rem;color:var(--muted);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escHtml(l.user_agent)}">${escHtml(l.user_agent || '—')}</td>
              <td style="white-space:nowrap;font-size:0.8rem;color:var(--muted)">${escHtml(dt)}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="5" style="color:var(--muted)">No preview requests logged yet. Open <strong>Preview Mock Response</strong> to generate an access log entry.</td></tr>`;

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">Response Sandbox</h2>
            <p style="margin:0;color:var(--muted);font-size:0.88rem">Configure a per-tenant mock HTTP response to practice inspecting status codes, safe <code>Content-Type</code> headers, and request logs.</p>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <a class="btn" href="${escHtml(previewUrl)}" target="_blank" rel="noreferrer">Open Preview ↗</a>
            <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/sandbox">Refresh</a>
          </div>
        </div>
      </div>

      ${saved ? '<div class="alert alert-ok">Mock HTTP response saved for your sandbox tenant.</div>' : ''}

      <div class="two-col">
        <div class="panel">
          <h2>Mock Response Configuration</h2>
          <form method="post" action="${escHtml(ctx.basePath)}/sandbox/save">
            <div class="form-row">
              <label for="sb-path">Logical Path Label</label>
              <input id="sb-path" name="path" value="${escHtml(current.path)}" placeholder="/preview" required />
            </div>
            <div class="form-row">
              <label for="sb-status">HTTP Status Code (200–599)</label>
              <input id="sb-status" name="statusCode" type="number" min="200" max="599" value="${current.status_code}" required />
            </div>
            <div class="form-row">
              <label for="sb-ct">Content-Type (Allowlisted)</label>
              <select id="sb-ct" name="contentType">${ctOptions}</select>
            </div>
            <div class="form-row">
              <label for="sb-body">Response Body</label>
              <textarea id="sb-body" name="body" rows="8" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${escHtml(current.body)}</textarea>
            </div>
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
              <button class="btn" type="submit">Save Mock Response</button>
              <a class="btn btn-secondary" href="${escHtml(previewUrl)}" target="_blank" rel="noreferrer">Preview Mock Response ↗</a>
            </div>
          </form>
        </div>

        <div class="panel">
          <h2>Saved Mock Preview</h2>
          <table class="table" style="margin-bottom:1rem">
            <tbody>
              <tr><th>Preview Endpoint</th><td><code>GET ${escHtml(previewUrl)}</code></td></tr>
              <tr><th>Label Path</th><td><code>${escHtml(current.path)}</code></td></tr>
              <tr><th>Status Code</th><td><span class="badge">${current.status_code}</span></td></tr>
              <tr><th>Content-Type</th><td><code>${escHtml(current.content_type)}; charset=utf-8</code></td></tr>
              <tr><th>Last Updated</th><td>${current.updated_at ? escHtml(new Date(current.updated_at).toISOString().replace('T', ' ').slice(0, 19)) : 'Default template'}</td></tr>
            </tbody>
          </table>
          <div style="font-size:0.82rem;font-weight:600;margin-bottom:0.35rem;color:var(--muted)">RAW BODY SNAPSHOT</div>
          <pre class="code">${escHtml(current.body)}</pre>
        </div>
      </div>

      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:0.75rem">
          <h2 style="margin:0">Preview Access Log (${logs.length})</h2>
          <form method="post" action="${escHtml(ctx.basePath)}/sandbox/clear-log" style="margin:0">
            <button class="btn btn-secondary" type="submit">Clear Log</button>
          </form>
        </div>
        <table class="table">
          <thead>
            <tr><th>Method</th><th>Path</th><th>IP</th><th>User-Agent</th><th>Timestamp</th></tr>
          </thead>
          <tbody>${logRows}</tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'sandbox',
        topicLabel: 'Response Sandbox',
        body,
      }),
    );
  });

  router.post('/sandbox/save', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const saved = saveSandboxResponse(db, s.tenant, {
      path: req.body?.path,
      statusCode: req.body?.statusCode,
      contentType: req.body?.contentType,
      body: req.body?.body,
    });

    if (req.is('application/json') || req.headers.accept?.includes('application/json')) {
      return void res.json({ ok: true, response: saved });
    }
    res.redirect(`${ctx.basePath}/sandbox?saved=1`);
  });

  const handlePreview = (req: import('express').Request, res: import('express').Response) => {
    const { db, s } = req as LabReq;
    const current = getSandboxResponse(db, s.tenant);
    const safeContentType = normalizeContentType(current.content_type);
    const rawUrl = req.originalUrl || req.url || '/sandbox/preview';
    const qIdx = rawUrl.indexOf('?');
    const query = qIdx >= 0 ? rawUrl.slice(qIdx + 1).slice(0, 500) : '';
    const ip = String(req.ip || req.socket?.remoteAddress || '127.0.0.1').slice(0, 64);
    const userAgent = String(req.get('user-agent') ?? '').slice(0, 250);

    db.prepare(
      `INSERT INTO sandbox_logs(tenant_id, method, path, query, ip, user_agent, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'preview', ?)`,
    ).run(s.tenant, req.method, req.path, query, ip, userAgent, Date.now());

    res.setHeader('Content-Type', `${safeContentType}; charset=utf-8`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(current.status_code).send(current.body);
  };

  router.get('/sandbox/preview', ctx.needTenant, handlePreview);
  router.get('/sandbox/preview/*', ctx.needTenant, handlePreview);

  router.post('/sandbox/clear-log', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    clearSandboxLogs(db, s.tenant);
    if (req.is('application/json') || req.headers.accept?.includes('application/json')) {
      return void res.json({ ok: true });
    }
    res.redirect(`${ctx.basePath}/sandbox`);
  });

  router.get('/api/sandbox', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    res.json({
      response: getSandboxResponse(db, s.tenant),
      logs: listSandboxLogs(db, s.tenant, 50),
    });
  });
}
