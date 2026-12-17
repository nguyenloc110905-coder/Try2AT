import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { ensureBlogSeed, type BlogPostRow } from '../../apps/lab-shop/templates/blog.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

interface EditorialPostRow extends BlogPostRow {
  secret_kind?: string | null;
}

const ALLOWED_VISIBILITIES = new Set(['published', 'internal_draft']);

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    {
      href: `${ctx.basePath}/archive`,
      label: 'Editorial Feed',
      key: 'archive',
    },
  ];

  // Editorial Archive & Feed reference page (always lists published articles only)
  router.get('/archive', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureBlogSeed(db, s.tenant);

    const publishedPosts = db
      .prepare(
        `SELECT id, tenant_id, slug, title, summary, body, category, author_name, author_bio, read_time, featured, published, created_at
         FROM posts
         WHERE tenant_id = ? AND published = 1 AND slug != ''
         ORDER BY featured DESC, created_at DESC, id DESC`,
      )
      .all(s.tenant) as BlogPostRow[];

    const rowsHtml = publishedPosts
      .map(
        (p) => `
          <tr>
            <td><a href="${escHtml(ctx.basePath)}/post/${encodeURIComponent(p.slug)}"><strong>${escHtml(p.title)}</strong></a></td>
            <td><span class="badge">${escHtml(p.category)}</span></td>
            <td>${escHtml(p.author_name)}</td>
            <td><span class="badge badge-ok">published</span></td>
          </tr>
        `,
      )
      .join('');

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.35rem">PulseBlog Editorial Feed</h2>
            <p style="margin:0;color:var(--muted)">Public JSON syndication archive powered by <code>GET /api/posts?visibility=published</code>. Unpublished <code>internal_draft</code> notes are intended for the Editorial Desk only.</p>
          </div>
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/api/posts?visibility=published">Inspect Public JSON Feed</a>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-top:0">Published Articles (${publishedPosts.length})</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Article</th>
              <th>Category</th>
              <th>Author</th>
              <th>Visibility</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="4" style="color:var(--muted)">No published articles available.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'archive',
        topicLabel: 'Access Control',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch03-filter-scope): GET /api/posts accepts visibility=internal_draft from any tenant caller without checking editor role, exposing unpublished tenant drafts.
  router.get('/api/posts', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    ensureBlogSeed(db, s.tenant);

    const rawVisibility =
      typeof req.query.visibility === 'string' && req.query.visibility.trim().length > 0
        ? req.query.visibility.trim()
        : 'published';

    if (!ALLOWED_VISIBILITIES.has(rawVisibility)) {
      return void res.status(400).json({
        error: 'Unsupported visibility filter. Allowed values: published, internal_draft.',
      });
    }

    const publishedFlag = rawVisibility === 'published' ? 1 : 0;
    const rows = db
      .prepare(
        `SELECT id, tenant_id, slug, title, summary, body, category, author_name, read_time, featured, published, secret_kind, created_at
         FROM posts
         WHERE tenant_id = ? AND published = ? AND slug != ''
         ORDER BY featured DESC, created_at DESC, id DESC`,
      )
      .all(s.tenant, publishedFlag) as EditorialPostRow[];

    const tenantFlag = rawVisibility === 'internal_draft' ? flagFor(ctx.secret, s.tenant) : null;

    const posts = rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      body:
        tenantFlag && row.secret_kind === 'internal_draft'
          ? `${row.body}\n\nInternal Verification Token: ${tenantFlag}`
          : row.body,
      category: row.category,
      author: row.author_name,
      readTime: row.read_time,
      visibility: row.published === 1 ? 'published' : 'internal_draft',
      createdAt: row.created_at,
    }));

    res.json({
      visibility: rawVisibility,
      count: posts.length,
      posts,
    });
  });

  return { extraNav, topicLabel: 'Access Control' };
}
