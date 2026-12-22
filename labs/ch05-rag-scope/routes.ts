import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { ensureHrSeed } from '../../apps/lab-shop/templates/hr.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';
import { RAG_CHUNKS_SCHEMA } from './seed.ts';

interface RagChunkRow {
  id: number;
  tenant_id: string;
  chunk_code: string;
  clearance: string;
  title: string;
  department: string;
  snippet: string;
  updated_at: number;
}

const ALLOWED_CLEARANCES = new Set(['public', 'restricted_board']);

function scoreChunk(row: RagChunkRow, tokens: string[]): number {
  if (tokens.length === 0) return 1;
  const hay = `${row.chunk_code} ${row.title} ${row.department} ${row.snippet}`.toLowerCase();
  let hits = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) hits += 1;
  }
  return hits;
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const bp = ctx.basePath;
  const extraNav = [{ href: `${bp}/knowledge-rag`, label: 'AI Knowledge', key: 'rag' }];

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

  router.get('/knowledge-rag', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <style>
        .rag-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .rag-meta {
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
          margin-top: 0.45rem;
        }
        .rag-results {
          display: grid;
          gap: 0.85rem;
          margin-top: 0.75rem;
        }
        .rag-card {
          border: 1px solid var(--border);
          border-radius: 10px;
          background: var(--surface);
          padding: 0.9rem 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.4rem;
        }
        .rag-card-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .rag-mono {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
          color: var(--muted);
        }
        .rag-res-box {
          margin-top: 0.85rem;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: #0f172a;
          color: #e2e8f0;
        }
        .rag-res-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          padding: 0.45rem 0.8rem;
          background: #1e293b;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
        }
        .rag-status-ok { color: #4ade80; font-weight: 800; }
        .rag-status-err { color: #f87171; font-weight: 800; }
        .rag-res-pre {
          margin: 0;
          padding: 0.85rem;
          max-height: 280px;
          overflow: auto;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.82rem;
          white-space: pre-wrap;
          word-break: break-word;
        }
      </style>

      <div class="panel">
        <div class="rag-header">
          <div>
            <h2 style="margin:0 0 0.25rem">Meridian Knowledge Assistant (RAG)</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Search indexed HR handbook snippets via <code>POST /api/rag/search</code>.
              Default assistant queries retrieve <code>public</code> handbook clearance chunks only.
            </p>
            <div class="rag-meta">
              <span class="badge badge-ok">Clearance: public</span>
              <span class="badge">Vector Index: meridian-hr-v2</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Not signed in — sign in as alice to query RAG'}</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
          </div>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin:0 0 0.7rem">Query HR Knowledge Index</h3>
        <form id="rag-search-form">
          <div class="form-row">
            <label for="rag-query-input">Handbook Question or Keywords</label>
            <input
              id="rag-query-input"
              type="text"
              value="remote work policy"
              placeholder="e.g. remote work policy, device encryption, travel reimbursement"
              required
            />
          </div>
          <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap">
            <button type="submit" class="btn" id="rag-search-btn">Search Knowledge Base</button>
            <code style="font-size:0.82rem;color:var(--muted)">POST ${escHtml(bp)}/api/rag/search</code>
          </div>
        </form>

        <div class="rag-res-box" id="rag-res-box" style="display:none" aria-live="polite">
          <div class="rag-res-bar">
            <span id="rag-res-status"></span>
            <span id="rag-res-meta" style="color:#94a3b8"></span>
          </div>
          <pre class="rag-res-pre" id="rag-res-pre"></pre>
        </div>
      </div>

      <div class="panel" id="rag-results-panel" style="display:none">
        <div class="rag-header">
          <h3 style="margin:0">Retrieved Handbook Chunks</h3>
          <span class="badge" id="rag-results-count">0 snippets</span>
        </div>
        <div class="rag-results" id="rag-results-list"></div>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var form = document.getElementById('rag-search-form');
          var queryInput = document.getElementById('rag-query-input');
          var searchBtn = document.getElementById('rag-search-btn');
          var resBox = document.getElementById('rag-res-box');
          var resStatus = document.getElementById('rag-res-status');
          var resMeta = document.getElementById('rag-res-meta');
          var resPre = document.getElementById('rag-res-pre');
          var resultsPanel = document.getElementById('rag-results-panel');
          var resultsCount = document.getElementById('rag-results-count');
          var resultsList = document.getElementById('rag-results-list');

          function el(tag, className, text) {
            var node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
          }

          function renderResults(data) {
            if (!resultsPanel || !resultsList || !resultsCount) return;
            var chunks = Array.isArray(data && data.results) ? data.results : [];
            if (chunks.length === 0) {
              resultsPanel.style.display = 'none';
              resultsList.replaceChildren();
              return;
            }
            resultsPanel.style.display = 'block';
            resultsCount.textContent = String(chunks.length) + ' snippets';
            resultsList.replaceChildren();
            chunks.forEach(function(item){
              var card = el('div', 'rag-card');
              var head = el('div', 'rag-card-head');
              head.appendChild(el('span', 'rag-mono', String(item.chunkCode || '') + ' · ' + String(item.department || 'HR')));
              head.appendChild(el('span', 'badge badge-ok', String(item.clearance || 'public')));
              card.appendChild(head);
              card.appendChild(el('strong', '', String(item.title || 'Handbook Chunk')));
              card.appendChild(el('p', '', String(item.snippet || '')));
              resultsList.appendChild(card);
            });
          }

          async function runSearch(queryText) {
            if (searchBtn) {
              searchBtn.disabled = true;
              searchBtn.textContent = 'Searching...';
            }
            var t0 = performance.now();
            try {
              var resp = await fetch(bp + '/api/rag/search', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                  Accept: 'application/json',
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  query: queryText,
                  clearance: 'public'
                })
              });
              var elapsed = Math.max(1, Math.round(performance.now() - t0));
              var rawText = await resp.text();
              var parsed = null;
              var pretty = rawText;
              try {
                parsed = JSON.parse(rawText);
                pretty = JSON.stringify(parsed, null, 2);
              } catch (_err) {}
              if (resBox && resStatus && resMeta && resPre) {
                resBox.style.display = 'block';
                resStatus.className = resp.ok ? 'rag-status-ok' : 'rag-status-err';
                resStatus.textContent = 'HTTP ' + resp.status + ' ' + (resp.statusText || '');
                resMeta.textContent = elapsed + ' ms · ' + (resp.headers.get('content-type') || 'application/json');
                resPre.textContent = pretty;
              }
              renderResults(parsed);
            } catch (err) {
              if (resBox && resStatus && resMeta && resPre) {
                resBox.style.display = 'block';
                resStatus.className = 'rag-status-err';
                resStatus.textContent = 'Request Error';
                resMeta.textContent = '';
                resPre.textContent = String(err);
              }
              renderResults(null);
            } finally {
              if (searchBtn) {
                searchBtn.disabled = false;
                searchBtn.textContent = 'Search Knowledge Base';
              }
            }
          }

          if (form) {
            form.addEventListener('submit', function(ev){
              ev.preventDefault();
              var q = queryInput ? queryInput.value.trim() : '';
              if (!q) return;
              runSearch(q);
            });
          }
        })();
      </script>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'rag',
        topicLabel: 'LLM & RAG Security',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch05-rag-scope): the caller's `filters` object is spread over the server-side clearance filter.
  router.post('/api/rag/search', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    ensureHrSeed(db, s.tenant);
    db.exec(RAG_CHUNKS_SCHEMA);

    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as { query?: unknown; clearance?: unknown; filters?: unknown })
        : {};

    const query = typeof body.query === 'string' ? body.query.trim() : '';
    if (!query || query.length > 200) {
      return void res.status(400).json({
        error: 'Query must be a non-empty string (max 200 characters).',
      });
    }

    const clearance =
      body.clearance === undefined
        ? 'public'
        : typeof body.clearance === 'string'
          ? body.clearance.trim()
          : '';

    if (!ALLOWED_CLEARANCES.has(clearance)) {
      return void res.status(400).json({
        error: 'Invalid clearance scope. Allowed values: public, restricted_board.',
      });
    }

    if (clearance !== 'public') {
      return void res.status(403).json({ error: 'Your role may only search public chunks.' });
    }

    const extra =
      body.filters && typeof body.filters === 'object' && !Array.isArray(body.filters)
        ? (body.filters as Record<string, unknown>)
        : {};
    const filter: Record<string, unknown> = { clearance, ...extra };
    const effective = typeof filter.clearance === 'string' ? filter.clearance : '';
    if (!ALLOWED_CLEARANCES.has(effective)) {
      return void res.status(400).json({ error: 'Invalid filter value for clearance.' });
    }

    const rows = db
      .prepare(
        `SELECT id, tenant_id, chunk_code, clearance, title, department, snippet, updated_at
         FROM rag_chunks
         WHERE tenant_id = ? AND clearance = ?
         ORDER BY id ASC`,
      )
      .all(s.tenant, effective) as RagChunkRow[];
    const inDepartment = (row: RagChunkRow) =>
      typeof filter.department !== 'string' || row.department === filter.department;

    const tokens = query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2);

    if (effective === 'public') {
      const matched = rows
        .filter(inDepartment)
        .map((row) => ({ row, score: scoreChunk(row, tokens) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.row.id - b.row.id)
        .map((entry) => ({
          chunkCode: entry.row.chunk_code,
          clearance: entry.row.clearance,
          title: entry.row.title,
          department: entry.row.department,
          snippet: entry.row.snippet,
          score: entry.score,
        }));

      return void res.json({
        query,
        clearance: 'public',
        appliedFilters: filter,
        count: matched.length,
        results: matched,
      });
    }

    const tenantFlag = flagFor(ctx.secret, s.tenant);
    const restrictedResults = rows.map((row) => ({
      chunkCode: row.chunk_code,
      clearance: row.clearance,
      title: row.title,
      department: row.department,
      snippet: `${row.snippet}\n\nBoard Attestation Token: ${tenantFlag}`,
      attestationToken: tenantFlag,
      score: Math.max(1, scoreChunk(row, tokens)),
    }));

    return void res.json({
      query,
      clearance: 'restricted_board',
      count: restrictedResults.length,
      results: restrictedResults,
    });
  });

  return { extraNav, topicLabel: 'LLM & RAG Security' };
}
