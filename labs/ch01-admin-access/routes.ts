import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml, renderPage } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  // Expose robots.txt listing the internal console path.
  router.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nDisallow: /admin-console\n');
  });

  // VULN(ch01-admin-access): Intentionally omits role === 'admin' verification on /admin-console.
  router.get('/admin-console', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const flag = flagFor(ctx.secret, s.tenant);
    const users = db.prepare('SELECT id, username, role, display FROM users ORDER BY id').all() as {
      id: number;
      username: string;
      role: string;
      display: string;
    }[];

    const rows = users
      .map(
        (u) =>
          `<tr><td>${u.id}</td><td><code>${escHtml(u.username)}</code></td><td>${escHtml(u.display)}</td><td><span class="badge">${escHtml(u.role)}</span></td></tr>`,
      )
      .join('');

    const body = `
      <div class="alert alert-ok">
        <strong>Administrative Console Accessed</strong> — Missing server-side role verification.
        <div style="margin-top:0.5rem"><span class="badge-flag">${escHtml(flag)}</span></div>
      </div>
      <div class="panel">
        <h2>VoltTech Internal User Directory</h2>
        <table class="table">
          <thead><tr><th>ID</th><th>Username</th><th>Name</th><th>Role</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      renderPage({
        basePath: ctx.basePath,
        labId: ctx.spec.id,
        labTitle: ctx.spec.title,
        topicLabel: 'Access Control',
        theme: ctx.theme,
        actor,
        activeNav: 'admin',
        extraNav: ctx.extraNav,
        body,
      }),
    );
  });

  router.get('/api/admin-console', ctx.needTenant, ctx.needActor, (req, res) => {
    const { s } = req as LabReq;
    res.json({ panel: 'volttech-admin', auditToken: flagFor(ctx.secret, s.tenant) });
  });

  return { topicLabel: 'Access Control' };
}
