import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

interface ProductRow {
  id: number;
  name: string;
  category: string;
  sku: string;
  price: number;
  description: string;
  stock: number;
}

const GRAPHQL_SCHEMA = {
  queryType: { name: 'Query' },
  mutationType: null,
  subscriptionType: null,
  types: [
    {
      kind: 'OBJECT',
      name: 'Query',
      description: 'Root query operations for the TradeHub B2B GraphQL API.',
      fields: [
        {
          name: 'catalogProducts',
          description: 'List published wholesale products in the marketplace catalog.',
          args: [],
          type: {
            kind: 'LIST',
            name: null,
            ofType: { kind: 'OBJECT', name: 'CatalogProduct' },
          },
        },
        {
          name: 'internalAuditRecord',
          description: 'Internal partner operations audit record (intended for partner_ops only).',
          args: [],
          type: { kind: 'OBJECT', name: 'InternalAuditRecord', ofType: null },
        },
      ],
    },
    {
      kind: 'OBJECT',
      name: 'CatalogProduct',
      description: 'Wholesale catalog product available to TradeHub buyers.',
      fields: [
        {
          name: 'id',
          description: 'Product identifier',
          args: [],
          type: { kind: 'SCALAR', name: 'Int', ofType: null },
        },
        {
          name: 'name',
          description: 'Product display title',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
        {
          name: 'category',
          description: 'Product category',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
        {
          name: 'sku',
          description: 'Wholesale SKU code',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
        {
          name: 'price',
          description: 'Unit price in minor currency units (cents)',
          args: [],
          type: { kind: 'SCALAR', name: 'Int', ofType: null },
        },
        {
          name: 'description',
          description: 'Technical specification summary',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
        {
          name: 'stock',
          description: 'Available inventory count',
          args: [],
          type: { kind: 'SCALAR', name: 'Int', ofType: null },
        },
      ],
    },
    {
      kind: 'OBJECT',
      name: 'InternalAuditRecord',
      description: 'Internal compliance audit verification payload.',
      fields: [
        {
          name: 'service',
          description: 'Internal service identifier',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
        {
          name: 'status',
          description: 'Current audit status',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
        {
          name: 'verificationToken',
          description: 'Tenant verification token issued for partner audit reconciliation',
          args: [],
          type: { kind: 'SCALAR', name: 'String', ofType: null },
        },
      ],
    },
  ],
};

const PRODUCT_FIELDS = new Set(['id', 'name', 'category', 'sku', 'price', 'description', 'stock']);
const AUDIT_FIELDS = new Set(['service', 'status', 'verificationToken']);

interface ParsedRootField {
  name: string;
  argsRaw: string;
  subSelection: string;
}

/**
 * Deterministic lightweight GraphQL root query parser for the guided lab runtime.
 * Validates balanced braces, strips `#` comments, and extracts top-level selection fields.
 */
function parseRootQuery(rawQuery: string): { fields: ParsedRootField[] } | { error: string } {
  const withoutComments = rawQuery.replace(/#[^\n\r]*/g, ' ').trim();
  if (!withoutComments) {
    return { error: 'GraphQL query cannot be empty.' };
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < withoutComments.length; i++) {
    const ch = withoutComments[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth < 0) return { error: 'Malformed GraphQL query: unmatched closing brace.' };
    }
  }
  if (inString || depth !== 0) {
    return { error: 'Malformed GraphQL query: unbalanced braces or string literal.' };
  }

  const openIdx = withoutComments.indexOf('{');
  const closeIdx = withoutComments.lastIndexOf('}');
  if (openIdx === -1 || closeIdx <= openIdx) {
    return { error: 'Malformed GraphQL query: missing selection set.' };
  }

  const header = withoutComments.slice(0, openIdx).trim();
  if (header && !/^query(?:\s+[A-Za-z_][A-Za-z0-9_]*)?$/.test(header)) {
    return { error: 'Only GraphQL query operations are supported on this endpoint.' };
  }

  const inner = withoutComments.slice(openIdx + 1, closeIdx).trim();
  if (!inner) {
    return { error: 'GraphQL selection set cannot be empty.' };
  }

  const fields: ParsedRootField[] = [];
  let i = 0;
  while (i < inner.length) {
    while (i < inner.length && /[\s,]/.test(inner[i]!)) i += 1;
    if (i >= inner.length) break;

    const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(inner.slice(i));
    if (!nameMatch) {
      return { error: 'Malformed GraphQL selection set.' };
    }
    let name = nameMatch[0];
    i += name.length;

    while (i < inner.length && /\s/.test(inner[i]!)) i += 1;
    // Support simple field alias syntax `alias: fieldName`
    if (inner[i] === ':') {
      i += 1;
      while (i < inner.length && /\s/.test(inner[i]!)) i += 1;
      const realMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(inner.slice(i));
      if (!realMatch) return { error: 'Malformed GraphQL field alias.' };
      name = realMatch[0];
      i += name.length;
      while (i < inner.length && /\s/.test(inner[i]!)) i += 1;
    }

    let argsRaw = '';
    if (inner[i] === '(') {
      const argStart = i + 1;
      let pDepth = 1;
      i += 1;
      while (i < inner.length && pDepth > 0) {
        if (inner[i] === '(') pDepth += 1;
        else if (inner[i] === ')') pDepth -= 1;
        i += 1;
      }
      if (pDepth !== 0) return { error: 'Malformed GraphQL arguments.' };
      argsRaw = inner.slice(argStart, i - 1).trim();
      while (i < inner.length && /\s/.test(inner[i]!)) i += 1;
    }

    let subSelection = '';
    if (inner[i] === '{') {
      const subStart = i + 1;
      let bDepth = 1;
      i += 1;
      while (i < inner.length && bDepth > 0) {
        if (inner[i] === '{') bDepth += 1;
        else if (inner[i] === '}') bDepth -= 1;
        i += 1;
      }
      if (bDepth !== 0) return { error: 'Malformed nested selection set.' };
      subSelection = inner.slice(subStart, i - 1).trim();
    }

    fields.push({ name, argsRaw, subSelection });
  }

  if (fields.length === 0) {
    return { error: 'No GraphQL root fields selected.' };
  }
  return { fields };
}

function parseLeafFields(subSelection: string, allowed: Set<string>): string[] | null {
  if (!subSelection) return null;
  const tokens = subSelection
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;
  for (const tok of tokens) {
    if (!allowed.has(tok)) return null;
  }
  return tokens;
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    { href: `${ctx.basePath}/graphql-explorer`, label: 'GraphQL Explorer', key: 'graphql' },
  ];

  router.get('/graphql-explorer', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);
    const defaultQuery = `{\n  catalogProducts {\n    id\n    name\n    category\n    sku\n    price\n  }\n}`;

    const body = `
      <style>
        .gql-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 1rem;
        }
        .gql-meta {
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
          margin-top: 0.45rem;
        }
        .gql-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: 1rem;
        }
        .gql-editor {
          width: 100%;
          min-height: 220px;
          padding: 0.85rem;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: #0f172a;
          color: #e2e8f0;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.86rem;
          line-height: 1.5;
          resize: vertical;
        }
        .gql-res-box {
          border-radius: 8px;
          overflow: hidden;
          border: 1px solid rgba(148, 163, 184, 0.35);
          background: #0f172a;
          color: #e2e8f0;
          min-height: 220px;
          display: flex;
          flex-direction: column;
        }
        .gql-res-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.5rem;
          padding: 0.5rem 0.85rem;
          background: #1e293b;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.78rem;
        }
        .gql-status-ok { color: #4ade80; font-weight: 800; }
        .gql-status-err { color: #f87171; font-weight: 800; }
        .gql-res-pre {
          margin: 0;
          padding: 0.85rem;
          flex: 1;
          max-height: 360px;
          overflow: auto;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.82rem;
          white-space: pre-wrap;
          word-break: break-word;
        }
      </style>

      <div class="panel">
        <div class="gql-header">
          <div>
            <h2 style="margin:0 0 0.25rem">TradeHub B2B GraphQL Explorer</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Run wholesale catalog queries directly against <code>POST ${escHtml(bp)}/api/graphql</code>.
            </p>
            <div class="gql-meta">
              <span class="badge badge-ok">GraphQL Endpoint</span>
              <span class="badge">application/json</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Not signed in — sign in as alice to test authenticated queries'}</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
          </div>
        </div>
      </div>

      <div class="panel">
        <form id="gql-form">
          <div class="gql-grid">
            <div>
              <label for="gql-query" style="display:block;font-weight:700;margin-bottom:0.45rem">GraphQL Query</label>
              <textarea id="gql-query" name="query" class="gql-editor" spellcheck="false">${escHtml(defaultQuery)}</textarea>
              <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-top:0.75rem">
                <button type="submit" class="btn" id="gql-exec-btn">Execute Query</button>
                <button type="button" class="btn btn-secondary" id="gql-reset-btn">Reset Sample</button>
              </div>
            </div>
            <div>
              <div style="font-weight:700;margin-bottom:0.45rem">Response</div>
              <div class="gql-res-box" aria-live="polite">
                <div class="gql-res-bar">
                  <span id="gql-status" style="color:#94a3b8">Ready</span>
                  <span id="gql-meta" style="color:#94a3b8">POST ${escHtml(bp)}/api/graphql</span>
                </div>
                <pre class="gql-res-pre" id="gql-output">Click "Execute Query" to run your GraphQL request.</pre>
              </div>
            </div>
          </div>
        </form>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var defaultQuery = ${JSON.stringify(defaultQuery)};
          var form = document.getElementById('gql-form');
          var queryInput = document.getElementById('gql-query');
          var execBtn = document.getElementById('gql-exec-btn');
          var resetBtn = document.getElementById('gql-reset-btn');
          var statusEl = document.getElementById('gql-status');
          var metaEl = document.getElementById('gql-meta');
          var outputEl = document.getElementById('gql-output');

          if (resetBtn && queryInput) {
            resetBtn.addEventListener('click', function(){
              queryInput.value = defaultQuery;
            });
          }

          async function runQuery() {
            if (!queryInput || !execBtn || !statusEl || !metaEl || !outputEl) return;
            execBtn.disabled = true;
            execBtn.textContent = 'Executing...';
            var t0 = performance.now();
            try {
              var resp = await fetch(bp + '/api/graphql', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                  'Content-Type': 'application/json',
                  'Accept': 'application/json'
                },
                body: JSON.stringify({ query: queryInput.value })
              });
              var elapsed = Math.max(1, Math.round(performance.now() - t0));
              var rawText = await resp.text();
              var pretty = rawText;
              try { pretty = JSON.stringify(JSON.parse(rawText), null, 2); } catch (_err) {}
              statusEl.className = resp.ok ? 'gql-status-ok' : 'gql-status-err';
              statusEl.textContent = 'HTTP ' + resp.status + ' ' + (resp.statusText || '');
              metaEl.textContent = elapsed + ' ms · application/json';
              outputEl.textContent = pretty;
            } catch (err) {
              statusEl.className = 'gql-status-err';
              statusEl.textContent = 'Request Error';
              metaEl.textContent = '';
              outputEl.textContent = String(err);
            } finally {
              execBtn.disabled = false;
              execBtn.textContent = 'Execute Query';
            }
          }

          if (form) {
            form.addEventListener('submit', function(ev){
              ev.preventDefault();
              runQuery();
            });
          }
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'graphql',
        actor,
        db,
        session: s,
        topicLabel: 'GraphQL API Security',
        body,
      }),
    );
  });

  // VULN(ch05-graphql-introspection): Exposes GraphQL __schema introspection and omits admin role enforcement on internalAuditRecord resolver.
  router.post('/api/graphql', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query : '';

    if (!rawQuery.trim()) {
      return void res.status(400).json({
        errors: [{ message: 'Request body must include a non-empty GraphQL query string.' }],
      });
    }

    const parsed = parseRootQuery(rawQuery);
    if ('error' in parsed) {
      return void res.status(400).json({
        errors: [{ message: parsed.error }],
      });
    }

    const data: Record<string, unknown> = {};

    for (const field of parsed.fields) {
      if (field.name === '__schema') {
        data.__schema = GRAPHQL_SCHEMA;
        continue;
      }

      if (field.name === '__type') {
        const nameMatch = /name\s*:\s*"([^"]+)"/.exec(field.argsRaw);
        const targetName = nameMatch?.[1] ?? '';
        if (!targetName) {
          return void res.status(400).json({
            errors: [{ message: 'Argument "name" of type String! is required for __type.' }],
          });
        }
        data.__type = GRAPHQL_SCHEMA.types.find((t) => t.name === targetName) ?? null;
        continue;
      }

      if (field.name === 'catalogProducts') {
        const requested = parseLeafFields(field.subSelection, PRODUCT_FIELDS);
        if (!requested) {
          return void res.status(400).json({
            errors: [
              {
                message:
                  'Invalid selection set on CatalogProduct. Allowed fields: id, name, category, sku, price, description, stock.',
              },
            ],
          });
        }

        const rows = db
          .prepare(
            'SELECT id, name, category, sku, price, description, stock FROM products WHERE released = 1 ORDER BY id ASC',
          )
          .all() as ProductRow[];

        data.catalogProducts = rows.map((row) => {
          const item: Record<string, unknown> = {};
          for (const key of requested) {
            item[key] = row[key as keyof ProductRow];
          }
          return item;
        });
        continue;
      }

      if (field.name === 'internalAuditRecord') {
        const actor = ctx.loadActor(db, s.actor);
        if (!actor) {
          return void res.status(401).json({
            errors: [{ message: 'Authentication required to query internalAuditRecord.' }],
          });
        }

        const requested = parseLeafFields(field.subSelection, AUDIT_FIELDS);
        if (!requested) {
          return void res.status(400).json({
            errors: [
              {
                message:
                  'Invalid selection set on InternalAuditRecord. Allowed fields: service, status, verificationToken.',
              },
            ],
          });
        }

        const record: Record<string, string> = {
          service: 'tradehub-partner-audit',
          status: 'verified',
          verificationToken: flagFor(ctx.secret, s.tenant),
        };
        const projected: Record<string, string> = {};
        for (const key of requested) {
          projected[key] = record[key]!;
        }
        data.internalAuditRecord = projected;
        continue;
      }

      return void res.status(400).json({
        errors: [{ message: `Cannot query field "${field.name}" on type "Query".` }],
      });
    }

    res.json({ data });
  });

  return { extraNav, topicLabel: 'GraphQL API Security' };
}
