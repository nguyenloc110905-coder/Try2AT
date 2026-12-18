import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

const TRUSTED_CDN_HOST = 'cdn.linenloom.local';
const CACHE_KEY = '/api/cdn/manifest';
const CACHE_TTL_MS = 60_000;
const HOSTNAME_RE = /^[a-z0-9.-]+$/;

interface EdgeCacheRow {
  cache_key: string;
  asset_origin: string;
  poisoned: number;
  expires_at: number;
}

function ensureEdgeCacheTable(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS edge_cache (
      cache_key TEXT PRIMARY KEY,
      asset_origin TEXT NOT NULL,
      poisoned INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL
    )
  `);
}

interface CatalogManifestItem {
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  assetPath: string;
}

const CATALOG_ITEMS: CatalogManifestItem[] = [
  {
    sku: 'LL-OUT-01',
    name: 'Atelier Belgian Linen Blazer',
    category: 'Outerwear',
    priceCents: 18500,
    assetPath: '/lookbook/ll-out-01.webp',
  },
  {
    sku: 'LL-KNT-02',
    name: 'Merino Ribbed Mock-Neck Knit',
    category: 'Knitwear',
    priceCents: 12800,
    assetPath: '/lookbook/ll-knt-02.webp',
  },
  {
    sku: 'LL-TRS-03',
    name: 'Selvedge Organic Cotton Chino',
    category: 'Trousers',
    priceCents: 11500,
    assetPath: '/lookbook/ll-trs-03.webp',
  },
  {
    sku: 'LL-DRS-04',
    name: 'Silk-Linen Wrap Midi Dress',
    category: 'Dresses',
    priceCents: 21000,
    assetPath: '/lookbook/ll-drs-04.webp',
  },
];

function isValidHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  if (!HOSTNAME_RE.test(host)) return false;
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  return true;
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/cdn-preview`, label: 'CDN Preview', key: 'cdn' }];

  router.get('/cdn-preview', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <style>
        .cdn-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .cdn-meta {
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
          margin-top: 0.45rem;
        }
        .cdn-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
          gap: 0.85rem;
          margin-top: 0.75rem;
        }
        .cdn-item-card {
          border: 1px solid var(--border);
          border-radius: 10px;
          background: var(--surface);
          padding: 0.9rem 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
        }
        .cdn-mono {
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
          color: var(--muted);
          word-break: break-word;
        }
        .cdn-res-box {
          margin-top: 0.85rem;
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: #0f172a;
          color: #e2e8f0;
        }
        .cdn-res-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          padding: 0.45rem 0.8rem;
          background: #1e293b;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
        }
        .cdn-status-ok { color: #4ade80; font-weight: 800; }
        .cdn-status-err { color: #f87171; font-weight: 800; }
        .cdn-res-pre {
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
        <div class="cdn-header">
          <div>
            <h2 style="margin:0 0 0.25rem">Linen &amp; Loom Edge Cache Inspector</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Inspect the cached seasonal catalog manifest served by the storefront edge cache
              (<code>GET /api/cdn/manifest</code>).
            </p>
            <div class="cdn-meta">
              <span class="badge badge-ok" id="cdn-status-badge">Cache Status: Checking...</span>
              <span class="badge">Trusted Origin: ${escHtml(TRUSTED_CDN_HOST)}</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Guest session'}</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn btn-secondary" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="cdn-purge-btn">Purge Cache</button>
            <button type="button" class="btn" id="cdn-refresh-btn">Refresh Manifest</button>
          </div>
        </div>

        <div class="cdn-res-box" id="cdn-res-box" aria-live="polite">
          <div class="cdn-res-bar">
            <span id="cdn-res-status" class="cdn-status-ok">Loading...</span>
            <span id="cdn-res-meta" style="color:#94a3b8"></span>
          </div>
          <pre class="cdn-res-pre" id="cdn-res-pre"></pre>
        </div>
      </div>

      <div class="panel" id="cdn-items-panel" style="display:none">
        <div class="cdn-header">
          <h3 style="margin:0">Cached Lookbook Assets</h3>
          <span class="badge" id="cdn-items-origin"></span>
        </div>
        <div class="cdn-grid" id="cdn-items-grid"></div>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var refreshBtn = document.getElementById('cdn-refresh-btn');
          var purgeBtn = document.getElementById('cdn-purge-btn');
          var badgeEl = document.getElementById('cdn-status-badge');
          var resStatus = document.getElementById('cdn-res-status');
          var resMeta = document.getElementById('cdn-res-meta');
          var resPre = document.getElementById('cdn-res-pre');
          var itemsPanel = document.getElementById('cdn-items-panel');
          var itemsOrigin = document.getElementById('cdn-items-origin');
          var itemsGrid = document.getElementById('cdn-items-grid');

          function el(tag, className, text) {
            var node = document.createElement(tag);
            if (className) node.className = className;
            if (text !== undefined) node.textContent = text;
            return node;
          }

          function renderItems(data) {
            if (!itemsPanel || !itemsGrid || !itemsOrigin) return;
            var items = Array.isArray(data && data.items) ? data.items : [];
            if (items.length === 0) {
              itemsPanel.style.display = 'none';
              itemsGrid.replaceChildren();
              return;
            }
            itemsPanel.style.display = 'block';
            itemsOrigin.textContent = 'Asset Origin: ' + String(data.assetOrigin || '');
            itemsGrid.replaceChildren();
            items.forEach(function(item){
              var card = el('div', 'cdn-item-card');
              card.appendChild(el('span', 'cdn-mono', String(item.sku || '') + ' · ' + String(item.category || 'Catalog')));
              card.appendChild(el('strong', '', String(item.name || 'Collection Item')));
              var price = typeof item.priceCents === 'number' ? '$' + (item.priceCents / 100).toFixed(2) : '';
              if (price) card.appendChild(el('span', '', price));
              card.appendChild(el('span', 'cdn-mono', String(data.assetOrigin || '') + String(item.assetPath || '')));
              itemsGrid.appendChild(card);
            });
          }

          async function loadManifest() {
            if (refreshBtn) {
              refreshBtn.disabled = true;
              refreshBtn.textContent = 'Refreshing...';
            }
            var t0 = performance.now();
            try {
              var resp = await fetch(bp + '/api/cdn/manifest', {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' }
              });
              var elapsed = Math.max(1, Math.round(performance.now() - t0));
              var rawText = await resp.text();
              var parsed = null;
              var pretty = rawText;
              try {
                parsed = JSON.parse(rawText);
                pretty = JSON.stringify(parsed, null, 2);
              } catch (_err) {}
              if (resStatus && resMeta && resPre) {
                resStatus.className = resp.ok ? 'cdn-status-ok' : 'cdn-status-err';
                resStatus.textContent = 'HTTP ' + resp.status + ' ' + (resp.statusText || '');
                resMeta.textContent = elapsed + ' ms · ' + (resp.headers.get('content-type') || 'application/json');
                resPre.textContent = pretty;
              }
              if (badgeEl && parsed) {
                badgeEl.textContent = 'Cache Status: ' + String(parsed.cacheStatus || 'UNKNOWN');
              }
              renderItems(parsed);
            } catch (err) {
              if (resStatus && resMeta && resPre) {
                resStatus.className = 'cdn-status-err';
                resStatus.textContent = 'Request Error';
                resMeta.textContent = '';
                resPre.textContent = String(err);
              }
              renderItems(null);
            } finally {
              if (refreshBtn) {
                refreshBtn.disabled = false;
                refreshBtn.textContent = 'Refresh Manifest';
              }
            }
          }

          if (purgeBtn) {
            purgeBtn.addEventListener('click', async function(){
              purgeBtn.disabled = true;
              try {
                await fetch(bp + '/api/cdn/cache/purge', {
                  method: 'POST',
                  credentials: 'same-origin',
                  headers: { Accept: 'application/json' }
                });
                await loadManifest();
              } finally {
                purgeBtn.disabled = false;
              }
            });
          }
          if (refreshBtn) {
            refreshBtn.addEventListener('click', function(){ loadManifest(); });
          }
          loadManifest();
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'cdn',
        actor,
        db,
        session: s,
        topicLabel: 'Web Cache Poisoning',
        body,
      }),
    );
  });

  // VULN(ch05-cache-headers): Stores unkeyed X-Forwarded-Host into the shared per-tenant edge_cache table (TTL 60s) and serves the overridden assetOrigin to subsequent clean visitor requests.
  router.get('/api/cdn/manifest', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    ensureEdgeCacheTable(db);
    const now = Date.now();
    const rawHeader = req.headers['x-forwarded-host'];

    if (Array.isArray(rawHeader)) {
      return res.status(400).json({
        error: 'Malformed X-Forwarded-Host header: duplicate header values are not permitted.',
      });
    }

    if (rawHeader === undefined) {
      const cached = db
        .prepare(
          'SELECT cache_key, asset_origin, poisoned, expires_at FROM edge_cache WHERE cache_key = ?',
        )
        .get(CACHE_KEY) as EdgeCacheRow | undefined;

      if (cached && cached.expires_at > now && cached.poisoned === 1) {
        return res.json({
          cacheKey: CACHE_KEY,
          cacheStatus: 'POISONED_HIT',
          assetOrigin: cached.asset_origin,
          ttlSeconds: Math.max(1, Math.ceil((cached.expires_at - now) / 1000)),
          warning: 'unkeyed-header-served-from-shared-cache',
          items: CATALOG_ITEMS,
          auditToken: flagFor(ctx.secret, s.tenant),
        });
      }

      if (cached && cached.expires_at <= now) {
        db.prepare('DELETE FROM edge_cache WHERE cache_key = ?').run(CACHE_KEY);
      }

      return res.json({
        cacheKey: CACHE_KEY,
        cacheStatus: 'HIT',
        assetOrigin: `https://${TRUSTED_CDN_HOST}`,
        ttlSeconds: Math.floor(CACHE_TTL_MS / 1000),
        items: CATALOG_ITEMS,
      });
    }

    const fwdHost = rawHeader.trim().toLowerCase();
    if (!isValidHostname(fwdHost)) {
      return res.status(400).json({
        error: 'Malformed X-Forwarded-Host header: expected a valid lowercase hostname.',
      });
    }

    if (fwdHost === TRUSTED_CDN_HOST) {
      return res.json({
        cacheKey: CACHE_KEY,
        cacheStatus: 'HIT',
        assetOrigin: `https://${TRUSTED_CDN_HOST}`,
        ttlSeconds: Math.floor(CACHE_TTL_MS / 1000),
        items: CATALOG_ITEMS,
      });
    }

    const storedOrigin = `https://${fwdHost}`;
    const expiresAt = now + CACHE_TTL_MS;
    db.prepare(
      `INSERT INTO edge_cache (cache_key, asset_origin, poisoned, expires_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(cache_key) DO UPDATE SET
         asset_origin = excluded.asset_origin,
         poisoned = excluded.poisoned,
         expires_at = excluded.expires_at`,
    ).run(CACHE_KEY, storedOrigin, expiresAt);

    return res.json({
      cacheKey: CACHE_KEY,
      cacheStatus: 'MISS_STORED',
      assetOrigin: storedOrigin,
      ttlSeconds: Math.floor(CACHE_TTL_MS / 1000),
      items: CATALOG_ITEMS,
    });
  });

  router.post('/api/cdn/cache/purge', ctx.needTenant, (req, res) => {
    const { db } = req as LabReq;
    ensureEdgeCacheTable(db);
    db.prepare('DELETE FROM edge_cache WHERE cache_key = ?').run(CACHE_KEY);
    return res.json({ ok: true, purged: true, cacheKey: CACHE_KEY });
  });

  return { extraNav, topicLabel: 'Web Cache Poisoning' };
}
