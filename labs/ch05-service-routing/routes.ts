import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

const PUBLIC_FEED_URL = 'https://feeds.pageturn.example/new-releases.json';
const INTERNAL_STATUS_URL = 'http://internal.status.local/audit-token';

interface FeedReleaseItem {
  sku: string;
  title: string;
  publisher: string;
  category: string;
  releaseDate: string;
  wholesaleCents: number;
}

const PUBLIC_FEED_RELEASES: FeedReleaseItem[] = [
  {
    sku: 'PT-BK-01',
    title: 'Designing Resilient Web Services (2nd Ed.)',
    publisher: 'Northwind Technical Press',
    category: 'Architecture',
    releaseDate: '2026-12-20',
    wholesaleCents: 3200,
  },
  {
    sku: 'PT-BK-02',
    title: 'HTTP & API Security Engineering',
    publisher: 'Meridian Computing Books',
    category: 'Security',
    releaseDate: '2026-12-24',
    wholesaleCents: 3600,
  },
  {
    sku: 'PT-BK-03',
    title: 'Modern Distributed Systems Patterns',
    publisher: 'Harborview Press',
    category: 'Systems',
    releaseDate: '2027-01-05',
    wholesaleCents: 4100,
  },
  {
    sku: 'PT-BK-04',
    title: 'Secure Cloud Networking Fundamentals',
    publisher: 'Beacon Systems Publishing',
    category: 'Networking',
    releaseDate: '2027-01-12',
    wholesaleCents: 3000,
  },
];

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/feed-preview`, label: 'Feed Preview', key: 'feed' }];

  router.get('/feed-preview', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);
    const safePublicUrlJs = JSON.stringify(PUBLIC_FEED_URL);

    const body = `
      <style>
        .feed-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .feed-meta {
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
          margin-top: 0.45rem;
        }
        .feed-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
          gap: 0.85rem;
          margin-top: 0.75rem;
        }
        .feed-item-card {
          border: 1px solid var(--border);
          border-radius: 10px;
          background: var(--surface);
          padding: 0.9rem 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
        }
        .feed-item-sku {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
          color: var(--muted);
        }
        .feed-res-box {
          margin-top: 0.85rem;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: #0f172a;
          color: #e2e8f0;
        }
        .feed-res-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          padding: 0.45rem 0.8rem;
          background: #1e293b;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
        }
        .feed-status-ok { color: #4ade80; font-weight: 800; }
        .feed-status-err { color: #f87171; font-weight: 800; }
        .feed-res-pre {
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
        <div class="feed-header">
          <div>
            <h2 style="margin:0 0 0.25rem">PageTurn Books Partner Feed Previewer</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Preview upcoming publisher JSON release feeds through the storefront sync service
              (<code>POST /api/feed/fetch</code>).
            </p>
            <div class="feed-meta">
              <span class="badge badge-ok">Feed Sync v1.4</span>
              <span class="badge">Allowed Partner: feeds.pageturn.example</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Not signed in — sign in as alice to fetch feeds'}</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="feed-load-preset">Load Default Feed URL</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin:0 0 0.7rem">Fetch Partner Release Feed</h3>
        <form id="feed-fetch-form">
          <div class="form-row">
            <label for="feed-url-input">Publisher Feed URL</label>
            <input
              id="feed-url-input"
              type="url"
              value="${escHtml(PUBLIC_FEED_URL)}"
              placeholder="https://feeds.pageturn.example/new-releases.json"
              required
            />
          </div>
          <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap">
            <button type="submit" class="btn" id="feed-fetch-btn">Fetch Partner Feed</button>
            <code style="font-size:0.82rem;color:var(--muted)">POST ${escHtml(bp)}/api/feed/fetch</code>
          </div>
        </form>

        <div class="feed-res-box" id="feed-res-box" style="display:none" aria-live="polite">
          <div class="feed-res-bar">
            <span id="feed-res-status"></span>
            <span id="feed-res-meta" style="color:#94a3b8"></span>
          </div>
          <pre class="feed-res-pre" id="feed-res-pre"></pre>
        </div>
      </div>

      <div class="panel" id="feed-cards-panel" style="display:none">
        <div class="feed-header">
          <h3 style="margin:0">Parsed Release Preview</h3>
          <span class="badge" id="feed-cards-count">0 releases</span>
        </div>
        <div class="feed-grid" id="feed-cards-grid"></div>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var defaultUrl = ${safePublicUrlJs};
          var form = document.getElementById('feed-fetch-form');
          var urlInput = document.getElementById('feed-url-input');
          var fetchBtn = document.getElementById('feed-fetch-btn');
          var presetBtn = document.getElementById('feed-load-preset');
          var resBox = document.getElementById('feed-res-box');
          var resStatus = document.getElementById('feed-res-status');
          var resMeta = document.getElementById('feed-res-meta');
          var resPre = document.getElementById('feed-res-pre');
          var cardsPanel = document.getElementById('feed-cards-panel');
          var cardsCount = document.getElementById('feed-cards-count');
          var cardsGrid = document.getElementById('feed-cards-grid');

          function el(tag, className, text) {
            var node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
          }

          function renderReleaseCards(data) {
            if (!cardsPanel || !cardsGrid || !cardsCount) return;
            var releases = Array.isArray(data && data.releases) ? data.releases : [];
            if (releases.length === 0) {
              cardsPanel.style.display = 'none';
              cardsGrid.replaceChildren();
              return;
            }
            cardsPanel.style.display = 'block';
            cardsCount.textContent = String(releases.length) + ' releases';
            cardsGrid.replaceChildren();
            releases.forEach(function(item){
              var card = el('div', 'feed-item-card');
              card.appendChild(el('span', 'feed-item-sku', String(item.sku || '') + ' · ' + String(item.category || 'Catalog')));
              card.appendChild(el('strong', '', String(item.title || 'Untitled Release')));
              card.appendChild(el('span', '', String(item.publisher || 'Partner Publisher')));
              card.appendChild(el('span', 'feed-item-sku', 'Release: ' + String(item.releaseDate || 'TBD')));
              cardsGrid.appendChild(card);
            });
          }

          if (presetBtn && urlInput) {
            presetBtn.addEventListener('click', function(){
              urlInput.value = defaultUrl;
            });
          }

          if (form) {
            form.addEventListener('submit', async function(ev){
              ev.preventDefault();
              var targetUrl = urlInput ? urlInput.value.trim() : '';
              if (fetchBtn) {
                fetchBtn.disabled = true;
                fetchBtn.textContent = 'Fetching...';
              }
              var t0 = performance.now();
              try {
                var resp = await fetch(bp + '/api/feed/fetch', {
                  method: 'POST',
                  credentials: 'same-origin',
                  headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({ url: targetUrl })
                });
                var elapsed = Math.max(1, Math.round(performance.now() - t0));
                var rawText = await resp.text();
                var parsedJson = null;
                var pretty = rawText;
                try {
                  parsedJson = JSON.parse(rawText);
                  pretty = JSON.stringify(parsedJson, null, 2);
                } catch (_err) {}
                if (resBox && resStatus && resMeta && resPre) {
                  resBox.style.display = 'block';
                  resStatus.className = resp.ok ? 'feed-status-ok' : 'feed-status-err';
                  resStatus.textContent = 'HTTP ' + resp.status + ' ' + (resp.statusText || '');
                  resMeta.textContent = elapsed + ' ms · ' + (resp.headers.get('content-type') || 'application/json');
                  resPre.textContent = pretty;
                }
                renderReleaseCards(parsedJson);
              } catch (err) {
                if (resBox && resStatus && resMeta && resPre) {
                  resBox.style.display = 'block';
                  resStatus.className = 'feed-status-err';
                  resStatus.textContent = 'Request Error';
                  resMeta.textContent = '';
                  resPre.textContent = String(err);
                }
                renderReleaseCards(null);
              } finally {
                if (fetchBtn) {
                  fetchBtn.disabled = false;
                  fetchBtn.textContent = 'Fetch Partner Feed';
                }
              }
            });
          }
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'feed',
        actor,
        db,
        session: s,
        topicLabel: 'SSRF & Service Routing',
        body,
      }),
    );
  });

  // VULN(ch05-service-routing): Validates URL syntax via new URL(url) without enforcing an HTTPS partner host allowlist, allowing calls to internal virtual mesh routes.
  router.post('/api/feed/fetch', ctx.needTenant, ctx.needActor, (req, res) => {
    const { s } = req as LabReq;
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as { url?: unknown })
        : {};
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';

    let parsed: URL;
    try {
      if (!rawUrl) throw new Error('Empty URL');
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({
        error: 'Virtual route not found in sandbox network.',
        allowedPublicExample: PUBLIC_FEED_URL,
      });
    }

    // Pure in-memory virtual service router (zero outbound network I/O)
    if (parsed.href === PUBLIC_FEED_URL) {
      return res.json({
        ok: true,
        fetchedUrl: parsed.href,
        source: 'partner-cdn',
        partner: 'PageTurn Publisher Syndicate',
        releases: PUBLIC_FEED_RELEASES,
      });
    }

    if (parsed.href === INTERNAL_STATUS_URL) {
      return res.json({
        service: 'pageturn-internal-status',
        environment: 'private-mesh',
        status: 'healthy',
        auditToken: flagFor(ctx.secret, s.tenant),
      });
    }

    return res.status(400).json({
      error: 'Virtual route not found in sandbox network.',
      allowedPublicExample: PUBLIC_FEED_URL,
    });
  });

  return { extraNav, topicLabel: 'SSRF & Service Routing' };
}
