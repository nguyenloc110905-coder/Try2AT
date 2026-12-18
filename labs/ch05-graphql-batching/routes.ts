import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';
import { deriveVipPromoCode } from './seed.ts';

const MAX_HTTP_PROMO_REQUESTS = 3;
const PROMO_RESULT_FIELDS = new Set(['valid', 'tier', 'message', 'rewardToken']);

interface ParsedAliasedField {
  alias: string;
  name: string;
  argsRaw: string;
  subSelection: string;
}

/**
 * Deterministic GraphQL root query parser supporting field aliases (`alias: checkPromo(...)`).
 * Validates balanced braces/strings, strips `#` comments, and extracts top-level selections.
 */
function parseAliasedRootQuery(
  rawQuery: string,
): { fields: ParsedAliasedField[] } | { error: string } {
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

  const fields: ParsedAliasedField[] = [];
  let i = 0;
  while (i < inner.length) {
    while (i < inner.length && /[\s,]/.test(inner[i]!)) i += 1;
    if (i >= inner.length) break;

    const firstMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(inner.slice(i));
    if (!firstMatch) {
      return { error: 'Malformed GraphQL selection set.' };
    }
    const alias = firstMatch[0];
    let name = firstMatch[0];
    i += firstMatch[0].length;

    while (i < inner.length && /\s/.test(inner[i]!)) i += 1;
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
      let argInString = false;
      let argEscaped = false;
      i += 1;
      while (i < inner.length && pDepth > 0) {
        const ch = inner[i]!;
        if (argInString) {
          if (argEscaped) {
            argEscaped = false;
          } else if (ch === '\\') {
            argEscaped = true;
          } else if (ch === '"') {
            argInString = false;
          }
        } else if (ch === '"') {
          argInString = true;
        } else if (ch === '(') {
          pDepth += 1;
        } else if (ch === ')') {
          pDepth -= 1;
        }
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

    fields.push({ alias, name, argsRaw, subSelection });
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

function parsePromoCodeArg(argsRaw: string): string | null {
  const match = /^\s*code\s*:\s*"([^"\\]*)"\s*$/.exec(argsRaw);
  const code = match?.[1]?.trim() ?? '';
  return code.length > 0 ? code : null;
}

function readHttpCallCount(db: LabReq['db']): number {
  const row = db.prepare("SELECT value FROM lab_meta WHERE key = 'promo_http_calls'").get() as
    { value: string } | undefined;
  const parsed = Number.parseInt(row?.value ?? '0', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    { href: `${ctx.basePath}/loyalty-graphql`, label: 'Loyalty API', key: 'loyalty' },
  ];

  router.get('/loyalty-graphql', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const usedCalls = readHttpCallCount(db);
    const remainingCalls = Math.max(0, MAX_HTTP_PROMO_REQUESTS - usedCalls);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);
    const defaultQuery = `{\n  checkPromo(code: "VIP-10") {\n    valid\n    tier\n    message\n  }\n}`;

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
          margin-top: 0.5rem;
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
            <h2 style="margin:0 0 0.25rem">MiniMart Loyalty GraphQL Console</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Verify two-digit VIP loyalty promo codes (<code>VIP-10</code> through <code>VIP-19</code>) via
              <code>POST ${escHtml(bp)}/api/graphql</code>. Single-code checks are rate-limited to
              <strong>max ${MAX_HTTP_PROMO_REQUESTS} HTTP requests per session</strong>.
            </p>
            <div class="gql-meta" id="gql-badges">
              <span class="badge badge-ok">POST ${escHtml(bp)}/api/graphql</span>
              <span class="badge" id="gql-limit-badge">Remaining HTTP calls: ${remainingCalls} / ${MAX_HTTP_PROMO_REQUESTS}</span>
              <span class="badge">${actor ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})` : 'Sign in as alice before executing queries'}</span>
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
              <p style="margin:0.65rem 0 0;color:var(--muted);font-size:0.82rem">
                Sample schema: <code>checkPromo(code: String!): PromoCheckResult</code> with fields
                <code>valid</code>, <code>tier</code>, <code>message</code>, and <code>rewardToken</code> on VIP match.
              </p>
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
          var maxCalls = ${MAX_HTTP_PROMO_REQUESTS};
          var form = document.getElementById('gql-form');
          var queryInput = document.getElementById('gql-query');
          var execBtn = document.getElementById('gql-exec-btn');
          var resetBtn = document.getElementById('gql-reset-btn');
          var statusEl = document.getElementById('gql-status');
          var metaEl = document.getElementById('gql-meta');
          var outputEl = document.getElementById('gql-output');
          var limitBadge = document.getElementById('gql-limit-badge');

          if (resetBtn && queryInput) {
            resetBtn.addEventListener('click', function(){
              queryInput.value = defaultQuery;
            });
          }

          function renderStatusMeta(ok, statusLabel, metaLabel) {
            if (!statusEl || !metaEl) return;
            statusEl.className = ok ? 'gql-status-ok' : 'gql-status-err';
            statusEl.textContent = statusLabel;
            metaEl.textContent = metaLabel;
          }

          async function runQuery() {
            if (!queryInput || !execBtn || !outputEl) return;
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
              try {
                pretty = JSON.stringify(JSON.parse(rawText), null, 2);
              } catch (_err) {}

              var remainingHeader = resp.headers.get('X-RateLimit-Remaining');
              if (limitBadge && remainingHeader !== null) {
                var parsedRemaining = Number.parseInt(remainingHeader, 10);
                if (!Number.isNaN(parsedRemaining)) {
                  limitBadge.textContent = 'Remaining HTTP calls: ' + parsedRemaining + ' / ' + maxCalls;
                }
              }

              renderStatusMeta(
                resp.ok,
                'HTTP ' + resp.status + ' ' + (resp.statusText || ''),
                elapsed + ' ms · application/json'
              );
              var summaryLine = document.createElement('span');
              summaryLine.textContent = pretty;
              outputEl.replaceChildren(summaryLine);
            } catch (err) {
              renderStatusMeta(false, 'Request Error', '');
              var errText = document.createElement('span');
              errText.textContent = String(err);
              outputEl.replaceChildren(errText);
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
        activeNav: 'loyalty',
        actor,
        db,
        session: s,
        topicLabel: 'GraphQL API Security',
        body,
      }),
    );
  });

  // VULN(ch05-graphql-batching): Counts HTTP requests instead of aliased resolver calls or query cost, allowing unrestricted GraphQL alias batching.
  router.post('/api/graphql', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query : '';

    if (!rawQuery.trim()) {
      return void res.status(400).json({
        errors: [{ message: 'Request body must include a non-empty GraphQL query string.' }],
      });
    }

    const parsed = parseAliasedRootQuery(rawQuery);
    if ('error' in parsed) {
      return void res.status(400).json({
        errors: [{ message: parsed.error }],
      });
    }

    const lookups: { alias: string; code: string; fields: string[] }[] = [];
    for (const field of parsed.fields) {
      if (field.name !== 'checkPromo') {
        return void res.status(400).json({
          errors: [{ message: `Cannot query field "${field.name}" on type "Query".` }],
        });
      }

      const code = parsePromoCodeArg(field.argsRaw);
      if (!code) {
        return void res.status(400).json({
          errors: [{ message: 'Argument "code" of type String! is required for checkPromo.' }],
        });
      }

      const requested = parseLeafFields(field.subSelection, PROMO_RESULT_FIELDS);
      if (!requested) {
        return void res.status(400).json({
          errors: [
            {
              message:
                'Invalid selection set on PromoCheckResult. Allowed fields: valid, tier, message, rewardToken.',
            },
          ],
        });
      }

      lookups.push({ alias: field.alias, code, fields: requested });
    }

    const usedCalls = readHttpCallCount(db);
    if (usedCalls >= MAX_HTTP_PROMO_REQUESTS) {
      res.setHeader('X-RateLimit-Limit', String(MAX_HTTP_PROMO_REQUESTS));
      res.setHeader('X-RateLimit-Remaining', '0');
      return void res.status(429).json({
        errors: [
          {
            message: `Rate limit exceeded: maximum ${MAX_HTTP_PROMO_REQUESTS} promo-check HTTP requests per session.`,
          },
        ],
      });
    }

    const nextCalls = usedCalls + 1;
    db.prepare(
      "INSERT OR REPLACE INTO lab_meta(key, value, updated_at) VALUES ('promo_http_calls', ?, ?)",
    ).run(String(nextCalls), Date.now());

    const metaRow = db.prepare("SELECT value FROM lab_meta WHERE key = 'vip_promo_code'").get() as
      { value: string } | undefined;
    const expectedVipCode = metaRow?.value || deriveVipPromoCode(ctx.secret, s.tenant);

    const data: Record<string, unknown> = {};
    for (const item of lookups) {
      const fullResult: Record<string, unknown> =
        item.code === expectedVipCode
          ? {
              valid: true,
              tier: 'vip-platinum',
              message: 'VIP code verified',
              rewardToken: flagFor(ctx.secret, s.tenant),
            }
          : {
              valid: false,
              tier: 'none',
              message: 'Invalid promo code',
              rewardToken: null,
            };
      const projected: Record<string, unknown> = {};
      for (const fieldName of item.fields) {
        if (fieldName in fullResult) {
          projected[fieldName] = fullResult[fieldName];
        }
      }
      data[item.alias] = projected;
    }

    res.setHeader('X-RateLimit-Limit', String(MAX_HTTP_PROMO_REQUESTS));
    res.setHeader(
      'X-RateLimit-Remaining',
      String(Math.max(0, MAX_HTTP_PROMO_REQUESTS - nextCalls)),
    );
    res.json({ data });
  });

  return { extraNav, topicLabel: 'GraphQL API Security' };
}
