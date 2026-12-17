import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml, renderPage } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.use((_req, res, next) => {
    res.setHeader('X-Diagnostics-Path', '/diagnostics');
    next();
  });

  // VULN(ch01-info-errors): Exposes /diagnostics telemetry endpoint with runtime secrets to any tenant session.
  router.get('/diagnostics', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const flag = flagFor(ctx.secret, s.tenant);

    const body = `
      <div class="alert alert-ok">
        <strong>Diagnostics Snapshot Found</strong> — Debug telemetry should never be publicly exposed in production.
        <div style="margin-top:0.5rem"><span class="badge-flag">${escHtml(flag)}</span></div>
      </div>
      <div class="panel">
        <h2>PageTurn Books — Runtime Diagnostics</h2>
        <pre class="code">${escHtml(
          JSON.stringify(
            {
              service: 'pageturn-storefront',
              environment: 'production-debug',
              build: '2026.12.17',
              releaseToken: flag,
            },
            null,
            2,
          ),
        )}</pre>
      </div>
    `;

    res.type('html').send(
      renderPage({
        basePath: ctx.basePath,
        labId: ctx.spec.id,
        labTitle: ctx.spec.title,
        topicLabel: 'Information Disclosure',
        theme: ctx.theme,
        actor,
        activeNav: 'home',
        extraNav: ctx.extraNav,
        body,
      }),
    );
  });

  router.get('/api/diagnostics', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    res.json({
      service: 'pageturn-storefront',
      environment: 'production-debug',
      releaseToken: flagFor(ctx.secret, s.tenant),
    });
  });

  return { topicLabel: 'Information Disclosure' };
}
