import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { TenantFileStoreRegistry } from '../../apps/lab-shop/sandbox/vfs.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const vfsRegistry = new TenantFileStoreRegistry();

  const extraNav = [
    {
      href: `${ctx.basePath}/brochures`,
      label: 'Brochures',
      key: 'brochures',
    },
  ];

  const getStore = (tenantId: string) =>
    vfsRegistry.get(ctx.spec.id, tenantId, ctx.secret, {
      '/public/catalog.txt': [
        '# PageTurn Books Public Catalog',
        `lab=${ctx.spec.id}`,
        `tenant=${tenantId}`,
        'PT-ENG-101=Secure Web Architecture Handbook (2nd Edition, Hardcover),4200',
        'PT-ARC-204=Modern HTTP & API Contracts (Paperback Edition),3850',
        'PT-SYS-309=Virtual Filesystems & Sandboxing (Collector Edition),4600',
        'PT-SEC-412=Frontend Defense in Depth (2026 Revised Edition),3500',
      ].join('\n'),
      '/home/demo/secret.txt': [
        '# PageTurn Internal Archive Note',
        `lab=${ctx.spec.id}`,
        `tenant=${tenantId}`,
        `verification_token=${flagFor(ctx.secret, tenantId)}`,
      ].join('\n'),
    });

  router.get('/brochures', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const vfs = getStore(s.tenant);
    const publicFiles = vfs.listDir('/public').filter((entry) => entry.type === 'file');

    const selectedName =
      typeof req.query.name === 'string' && req.query.name.trim()
        ? req.query.name.trim()
        : 'catalog.txt';

    const preview = vfs.readContained('/public', selectedName);
    const previewText =
      preview.ok && preview.content !== undefined
        ? Buffer.isBuffer(preview.content)
          ? preview.content.toString('utf8')
          : preview.content
        : 'Select a public brochure from the list to preview its contents.';

    const fileRows = publicFiles
      .map(
        (entry) => `
          <tr>
            <td><strong>${escHtml(entry.name)}</strong></td>
            <td><code>${escHtml(entry.path)}</code></td>
            <td>${entry.size} bytes</td>
            <td style="display:flex;gap:0.5rem;flex-wrap:wrap">
              <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/brochures?name=${encodeURIComponent(entry.name)}">Preview</a>
              <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/api/brochure?name=${encodeURIComponent(entry.name)}">Raw API</a>
            </td>
          </tr>
        `,
      )
      .join('');

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.35rem">PageTurn Brochures &amp; Reading Guides</h2>
            <p style="margin:0;color:var(--muted)">Public brochures are stored inside your isolated virtual filesystem under <code>/public</code> and served via <code>GET /api/brochure?name=catalog.txt</code>.</p>
          </div>
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/api/brochure?name=catalog.txt">Open catalog.txt</a>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-top:0">Available Public Brochures</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Filename</th>
              <th>Virtual Path</th>
              <th>Size</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${fileRows || '<tr><td colspan="4" style="color:var(--muted)">No brochures available.</td></tr>'}
          </tbody>
        </table>
      </div>

      <div class="panel">
        <h3 style="margin-top:0">Document Preview: <code>${escHtml(selectedName)}</code></h3>
        <pre class="code">${escHtml(previewText)}</pre>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'brochures',
        topicLabel: 'Path Containment',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch03-file-viewer): GET /api/brochure uses vfs.readNormalized('/public', name) instead of vfs.readContained('/public', name), allowing relative lookup of /home/demo/secret.txt inside the tenant VFS.
  router.get('/api/brochure', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    if (!rawName.trim()) {
      return void res.status(400).json({ error: 'Missing required "name" query parameter.' });
    }

    const vfs = getStore(s.tenant);
    const result = vfs.readNormalized('/public', rawName);
    if (!result.ok || result.content === undefined) {
      return void res.status(result.status).json({
        error: result.error ?? 'Brochure not found.',
        path: result.path,
      });
    }

    const text = Buffer.isBuffer(result.content) ? result.content.toString('utf8') : result.content;

    res.type('text/plain; charset=utf-8').send(text);
  });

  return { extraNav, topicLabel: 'Path Containment' };
}
