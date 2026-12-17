import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml, renderPage } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [{ href: `${ctx.basePath}/api-explorer`, label: 'API Portal', key: 'api' }];

  router.get('/api-explorer', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const body = `
      <div class="panel">
        <h2>TradeHub B2B Developer Portal</h2>
        <p>TradeHub exposes a JSON OpenAPI document at <a href="${escHtml(ctx.basePath)}/api/openapi.json"><code>/api/openapi.json</code></a> for integration partners.</p>
        <p style="color:var(--muted)">Sign in as <code>alice</code> and audit every documented path in the OpenAPI schema for missing authorization checks.</p>
      </div>
    `;
    res.type('html').send(
      renderPage({
        basePath: ctx.basePath,
        labId: ctx.spec.id,
        labTitle: ctx.spec.title,
        topicLabel: 'API Testing',
        theme: ctx.theme,
        actor,
        activeNav: 'api',
        extraNav,
        body,
      }),
    );
  });

  // VULN(ch05-api-docs): Exposes internal OpenAPI spec revealing undocumented settlement endpoint lacking admin check.
  router.get('/api/openapi.json', ctx.needTenant, (_req, res) => {
    res.json({
      openapi: '3.1.0',
      info: { title: 'TradeHub B2B Procurement API', version: '2.4.0' },
      paths: {
        '/api/orders': { get: { summary: 'List current buyer purchase orders' } },
        '/api/v2/internal/settlement-key': {
          get: {
            summary: 'Internal supplier settlement export (intended for partner_ops only)',
            responses: { '200': { description: 'Settlement export payload' } },
          },
        },
      },
    });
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
