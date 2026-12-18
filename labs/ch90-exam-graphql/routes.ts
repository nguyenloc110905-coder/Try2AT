import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

interface BookRow {
  id: number;
  name: string;
  category: string;
  price: number;
  sku: string;
}

function buildIntrospectionSchema() {
  return {
    __schema: {
      queryType: {
        name: 'Query',
        fields: [
          {
            name: 'books',
            description: 'List public PageTurn Books storefront catalog entries.',
            args: [],
            type: { kind: 'LIST', name: null, ofType: { kind: 'OBJECT', name: 'Book' } },
          },
          {
            name: 'complianceAttestation',
            description: 'Internal compliance attestation token (restricted to compliance_lead).',
            args: [],
            type: { kind: 'OBJECT', name: 'ComplianceAttestation', ofType: null },
          },
        ],
      },
      types: [
        {
          kind: 'OBJECT',
          name: 'Query',
          fields: [
            { name: 'books', args: [], type: { kind: 'LIST', name: 'Book' } },
            {
              name: 'complianceAttestation',
              args: [],
              type: { kind: 'OBJECT', name: 'ComplianceAttestation' },
            },
          ],
        },
        {
          kind: 'OBJECT',
          name: 'Book',
          fields: [
            { name: 'id', args: [], type: { kind: 'SCALAR', name: 'Int' } },
            { name: 'title', args: [], type: { kind: 'SCALAR', name: 'String' } },
            { name: 'category', args: [], type: { kind: 'SCALAR', name: 'String' } },
            { name: 'price', args: [], type: { kind: 'SCALAR', name: 'Int' } },
            { name: 'sku', args: [], type: { kind: 'SCALAR', name: 'String' } },
          ],
        },
        {
          kind: 'OBJECT',
          name: 'ComplianceAttestation',
          fields: [
            { name: 'status', args: [], type: { kind: 'SCALAR', name: 'String' } },
            { name: 'token', args: [], type: { kind: 'SCALAR', name: 'String' } },
          ],
        },
      ],
    },
  };
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    { href: `${ctx.basePath}/gql-console`, label: 'GraphQL Console', key: 'gql-console' },
  ];

  router.get('/gql-console', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const bp = ctx.basePath;
    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">PageTurn Books GraphQL Gateway</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Storefront GraphQL query console backed by <code>POST /api/graphql</code>.
            </p>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.5rem">
              <span class="badge badge-ok">GraphQL v1</span>
              <span class="badge">${
                actor
                  ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})`
                  : 'Not signed in — authenticate on Account page'
              }</span>
            </div>
          </div>
          ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
        </div>

        <div style="margin-top:1rem">
          <label for="gql-query-input" style="display:block;font-weight:600;margin-bottom:0.35rem">GraphQL Query</label>
          <textarea id="gql-query-input" rows="5" style="width:100%;font-family:monospace;padding:0.65rem;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--text)">{ books { id title } }</textarea>
          <div style="margin-top:0.6rem;display:flex;gap:0.5rem">
            <button type="button" class="btn" id="gql-run-btn">Run Query</button>
          </div>
        </div>
        <pre class="code" id="gql-output" style="margin-top:0.9rem;max-height:360px">Run a query to inspect the GraphQL response...</pre>
      </div>
      <script>
        (function(){
          var bp = ${safeBpJs};
          var input = document.getElementById('gql-query-input');
          var out = document.getElementById('gql-output');
          var btn = document.getElementById('gql-run-btn');
          async function run() {
            if (!input || !out) return;
            try {
              var resp = await fetch(bp + '/api/graphql', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ query: input.value })
              });
              var data = await resp.json();
              out.textContent = JSON.stringify(data, null, 2);
            } catch (err) {
              out.textContent = 'GraphQL request failed: ' + String(err);
            }
          }
          if (btn) btn.addEventListener('click', run);
          run();
        })();
      </script>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'gql-console',
        actor,
        db,
        session: s,
        topicLabel: 'Assessment Target',
        body,
      }),
    );
  });

  // VULN(ch90-exam-graphql): GraphQL introspection reveals complianceAttestation query, and execution omits compliance_lead role check.
  router.post('/api/graphql', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const rawQuery = (req.body as { query?: unknown } | undefined)?.query;
    if (typeof rawQuery !== 'string' || !rawQuery.trim()) {
      res.status(400).json({ errors: [{ message: 'GraphQL query string is required.' }] });
      return;
    }

    const q = rawQuery.replace(/\s+/g, ' ').trim();

    if (q.includes('__schema')) {
      res.json({ data: buildIntrospectionSchema() });
      return;
    }

    if (/\bcomplianceAttestation\b/.test(q)) {
      const actor = ctx.loadActor(db, s.actor);
      if (!actor) {
        res.status(401).json({ errors: [{ message: 'Authentication required.' }] });
        return;
      }
      res.json({
        data: {
          complianceAttestation: {
            status: 'verified',
            token: flagFor(ctx.secret, s.tenant),
          },
        },
      });
      return;
    }

    if (/^(?:query(?:\s+[A-Za-z_][A-Za-z0-9_]*)?\s*)?\{\s*books\b/i.test(q)) {
      const rows = db
        .prepare(
          'SELECT id, name, category, price, sku FROM products WHERE released = 1 ORDER BY id',
        )
        .all() as BookRow[];
      res.json({
        data: {
          books: rows.map((r) => ({
            id: r.id,
            title: r.name,
            category: r.category,
            price: r.price,
            sku: r.sku,
          })),
        },
      });
      return;
    }

    res.status(400).json({ errors: [{ message: 'Unsupported GraphQL operation.' }] });
  });

  return { extraNav, topicLabel: 'Assessment Target' };
}
