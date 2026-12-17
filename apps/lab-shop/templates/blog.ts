import type { Router } from 'express';
import type { LabContext, LabReq } from '../context.ts';
import type { Db } from '../tenant.ts';
import { escHtml } from '../ui.ts';

export interface BlogPostRow {
  id: number;
  tenant_id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  category: string;
  author_name: string;
  author_bio: string;
  read_time: string;
  featured: number;
  published: number;
  created_at: number;
}

export interface BlogCommentRow {
  id: number;
  tenant_id: string;
  post_slug: string;
  author: string;
  website: string;
  body: string;
  created_at: number;
}

export const BLOG_SCHEMA = `
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL DEFAULT 1,
  tenant_id TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Security Research',
  author_name TEXT NOT NULL DEFAULT 'Editorial Desk',
  author_bio TEXT NOT NULL DEFAULT '',
  read_time TEXT NOT NULL DEFAULT '5 min read',
  featured INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  secret_kind TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS blog_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  post_slug TEXT NOT NULL,
  author TEXT NOT NULL,
  website TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_blog_comments_tenant_slug
  ON blog_comments(tenant_id, post_slug, id DESC);
`;

function tableColumns(db: Db, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

/** Migrate editorial columns onto `posts` and ensure tenant-scoped `blog_comments` exists. */
export function migrateBlog(db: Db): void {
  db.exec(BLOG_SCHEMA);
  const cols = tableColumns(db, 'posts');
  const additions: [string, string][] = [
    ['tenant_id', "TEXT NOT NULL DEFAULT ''"],
    ['slug', "TEXT NOT NULL DEFAULT ''"],
    ['summary', "TEXT NOT NULL DEFAULT ''"],
    ['category', "TEXT NOT NULL DEFAULT 'Security Research'"],
    ['author_name', "TEXT NOT NULL DEFAULT 'Editorial Desk'"],
    ['author_bio', "TEXT NOT NULL DEFAULT ''"],
    ['read_time', "TEXT NOT NULL DEFAULT '5 min read'"],
    ['featured', 'INTEGER NOT NULL DEFAULT 0'],
    ['created_at', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [col, def] of additions) {
    if (!cols.includes(col)) {
      db.exec(`ALTER TABLE posts ADD COLUMN ${col} ${def}`);
    }
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_posts_tenant_slug ON posts(tenant_id, slug);');
}

const DEFAULT_POSTS: Omit<BlogPostRow, 'id' | 'tenant_id' | 'published' | 'created_at'>[] = [
  {
    slug: 'http-desync-attacks',
    title: 'Understanding Modern HTTP Request Smuggling & Desync Attacks',
    summary:
      'How subtle discrepancies between reverse proxies and origin servers break request boundaries—and how strict framing prevents desync.',
    body: [
      'Modern web platforms rarely terminate client connections directly at the application process. Instead, requests traverse CDNs, WAFs, and load balancers that multiplex streams over shared keep-alive connections.',
      'When two hops disagree on whether Content-Length or Transfer-Encoding defines the body boundary, bytes from one request bleed into the next socket read. Attackers exploit this drift to poison caches, hijack sessions, or bypass edge ACLs.',
      'Defending against desync starts with HTTP/2 end-to-end framing where possible, rejecting ambiguous headers outright, and normalizing request parsing across every proxy tier.',
    ].join('\n\n'),
    category: 'Security Research',
    author_name: 'Dr. Clara Lin',
    author_bio:
      'Principal Security Researcher focusing on HTTP protocol internals, edge proxies, and high-throughput web architectures.',
    read_time: '7 min read',
    featured: 1,
  },
  {
    slug: 'zero-trust-sessions',
    title: 'Zero-Trust Session Management in Multi-Tenant SaaS',
    summary:
      'Designing cryptographic tenant boundaries, short-lived signed cookies, and airtight session rotation across serverless workloads.',
    body: [
      'Multi-tenant applications live or die by the integrity of their tenant boundary. Relying on client-supplied tenant headers or mutable query parameters is one of the most frequent root causes of cross-tenant data leaks.',
      'By deriving tenant identity strictly from an HMAC-authenticated HttpOnly cookie and pairing it with per-tenant storage isolation, even subtle query bugs cannot cross tenant lines.',
      'Combine signed cookies with strict SameSite policies, short expiration windows, and immediate server-side revocation on privilege changes.',
    ].join('\n\n'),
    category: 'AppSec',
    author_name: 'Marcus Vance',
    author_bio:
      'Staff Application Security Engineer advising SaaS teams on authentication, multi-tenancy, and defense-in-depth patterns.',
    read_time: '6 min read',
    featured: 0,
  },
  {
    slug: 'hardening-ssr-rendering',
    title: 'Hardening Server-Side Rendering Against Injection Flaws',
    summary:
      'Practical output encoding, contextual escaping, and Content Security Policy strategies for high-speed SSR web applications.',
    body: [
      'Server-side rendering delivers crisp performance and predictable SEO, yet interpolating untrusted strings directly into HTML templates reintroduces classic XSS and template injection risks.',
      'Every rendering boundary—HTML body, attribute values, URLs, and inline JSON—requires context-aware escaping. Never assume sanitization performed on input remains safe across every output sink.',
      'Pair strict output encoding with nonce-based Content Security Policies so accidental injection cannot escalate to script execution.',
    ].join('\n\n'),
    category: 'AppSec',
    author_name: 'Elena Rostova',
    author_bio: 'Browser Security Specialist and author of open-source HTML sanitizer benchmarks.',
    read_time: '5 min read',
    featured: 0,
  },
  {
    slug: 'api-authorization-patterns',
    title: 'API Authorization Patterns: Beyond Role Checks',
    summary:
      'Why coarse-grained RBAC misses object-level authorization bugs (IDOR/BOLA) and how centralized policy helpers close the gap.',
    body: [
      'Broken Object Level Authorization consistently tops API security rankings because authentication middleware verifies who the caller is, not whether they own the target record.',
      'Embedding ownership predicates directly inside data access helpers ensures every lookup binds both resource ID and authenticated actor ID.',
      'Automated negative tests that replay legitimate object IDs across two distinct user sessions catch authorization regressions before deployment.',
    ].join('\n\n'),
    category: 'Engineering',
    author_name: 'David Kim',
    author_bio:
      'Backend Architect specializing in TypeScript APIs, SQLite/PostgreSQL data modeling, and automated security testing.',
    read_time: '4 min read',
    featured: 0,
  },
  {
    slug: 'oauth-redirect-pitfalls',
    title: 'OAuth 2.0 Redirect URI Pitfalls in Production',
    summary:
      'Subtle URL parser differentials, wildcard redirect matching, and how PKCE plus exact URI allowlists keep authorization codes safe.',
    body: [
      'OAuth 2.0 delegates authentication cleanly, but loose redirect_uri validation turns authorization servers into open redirectors that leak authorization codes directly to attacker-controlled hosts.',
      'Avoid prefix or regex allowlists that can be bypassed with path traversal, userinfo tricks, or subdomain takeovers. Enforce byte-for-byte exact matching on registered redirect URIs.',
      'Always require state validation bound to the user session and enable PKCE (S256) even for confidential server-side clients.',
    ].join('\n\n'),
    category: 'Cloud',
    author_name: 'Priya Patel',
    author_bio:
      'Identity & Cloud Security Lead working on federated SSO, OIDC, and serverless IAM.',
    read_time: '6 min read',
    featured: 0,
  },
];

/** Populate default editorial articles and comments for a tenant if none exist yet. */
export function ensureBlogSeed(db: Db, tenantId: string): void {
  migrateBlog(db);
  const existing = db
    .prepare("SELECT COUNT(*) AS cnt FROM posts WHERE tenant_id = ? AND slug != ''")
    .get(tenantId) as { cnt: number };
  if (existing.cnt > 0) return;

  const baseTs = Date.now() - 86_400_000 * 5;
  const insPost = db.prepare(
    `INSERT INTO posts(
      author_id, tenant_id, slug, title, summary, body, category,
      author_name, author_bio, read_time, featured, published, created_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  );
  DEFAULT_POSTS.forEach((p, idx) => {
    insPost.run(
      tenantId,
      p.slug,
      p.title,
      p.summary,
      p.body,
      p.category,
      p.author_name,
      p.author_bio,
      p.read_time,
      p.featured,
      baseTs + idx * 86_400_000,
    );
  });

  const hasComments = db
    .prepare('SELECT COUNT(*) AS cnt FROM blog_comments WHERE tenant_id = ?')
    .get(tenantId) as { cnt: number };
  if (hasComments.cnt === 0) {
    const insComment = db.prepare(
      'INSERT INTO blog_comments(tenant_id, post_slug, author, website, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    insComment.run(
      tenantId,
      'http-desync-attacks',
      'Sora Takahashi',
      'https://secnotes.example',
      'Great breakdown of proxy-to-origin framing mismatches. Enforcing HTTP/2 upstream saved us during an audit last quarter.',
      baseTs + 90_000,
    );
    insComment.run(
      tenantId,
      'zero-trust-sessions',
      'Nadia Okafor',
      '',
      'Per-tenant DB isolation combined with signed HttpOnly cookies is a clean baseline for SaaS security labs.',
      baseTs + 180_000,
    );
  }
}

function fmtDate(ts: number): string {
  if (!ts) return 'Recent';
  return new Date(ts).toISOString().slice(0, 10);
}

function blogIllustrationSvg(index: number, accent: string, category: string): string {
  const motifs = [
    `<rect x="18" y="20" width="60" height="56" rx="8" fill="${accent}" opacity="0.14" stroke="${accent}" stroke-width="2.4"/><path d="M30 36h36M30 48h28M30 60h20" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/>`,
    `<circle cx="48" cy="48" r="24" fill="${accent}" opacity="0.14" stroke="${accent}" stroke-width="2.4"/><path d="M48 34v14l10 6" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/>`,
    `<path d="M48 18l24 10v18c0 16-10 26-24 32-14-6-24-16-24-32V28l24-10z" fill="${accent}" opacity="0.14" stroke="${accent}" stroke-width="2.4"/><path d="M38 48l7 7 14-14" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  ];
  const glyph = motifs[Math.abs(index) % motifs.length];
  return `<svg width="96" height="96" viewBox="0 0 96 96" role="img" aria-label="${escHtml(category)}">${glyph}</svg>`;
}

export function registerBlogTemplate(router: Router, ctx: LabContext): void {
  const bp = ctx.basePath;

  const blogNav = (hasActor: boolean) => [
    { href: `${bp}/`, label: 'Articles', key: 'home' },
    { href: `${bp}/?category=Security+Research`, label: 'Research', key: 'research' },
    { href: `${bp}/?category=AppSec`, label: 'AppSec', key: 'appsec' },
    { href: `${bp}/?category=Cloud`, label: 'Cloud', key: 'cloud' },
    ...ctx.extraNav,
    { href: `${bp}/account`, label: hasActor ? 'My Account' : 'Sign In', key: 'account' },
  ];

  // Editorial Home: Featured hero post + category pills + search + article grid
  router.get('/', (req, res) => {
    const s = ctx.getSess(req);
    const db = s ? ctx.tenants.open(s.tenant) : null;
    const actor = db ? ctx.loadActor(db, s?.actor) : null;
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    let posts: BlogPostRow[] = [];
    let categories: string[] = [];

    if (db && s) {
      ensureBlogSeed(db, s.tenant);
      categories = (
        db
          .prepare(
            "SELECT DISTINCT category FROM posts WHERE tenant_id = ? AND published = 1 AND slug != '' ORDER BY category",
          )
          .all(s.tenant) as { category: string }[]
      ).map((r) => r.category);

      if (category && q) {
        posts = db
          .prepare(
            `SELECT id, tenant_id, slug, title, summary, body, category, author_name, author_bio, read_time, featured, published, created_at
             FROM posts
             WHERE tenant_id = ? AND published = 1 AND slug != '' AND category = ?
               AND (title LIKE ? OR summary LIKE ? OR body LIKE ?)
             ORDER BY featured DESC, created_at DESC, id DESC`,
          )
          .all(s.tenant, category, `%${q}%`, `%${q}%`, `%${q}%`) as BlogPostRow[];
      } else if (category) {
        posts = db
          .prepare(
            `SELECT id, tenant_id, slug, title, summary, body, category, author_name, author_bio, read_time, featured, published, created_at
             FROM posts
             WHERE tenant_id = ? AND published = 1 AND slug != '' AND category = ?
             ORDER BY featured DESC, created_at DESC, id DESC`,
          )
          .all(s.tenant, category) as BlogPostRow[];
      } else if (q) {
        posts = db
          .prepare(
            `SELECT id, tenant_id, slug, title, summary, body, category, author_name, author_bio, read_time, featured, published, created_at
             FROM posts
             WHERE tenant_id = ? AND published = 1 AND slug != ''
               AND (title LIKE ? OR summary LIKE ? OR body LIKE ?)
             ORDER BY featured DESC, created_at DESC, id DESC`,
          )
          .all(s.tenant, `%${q}%`, `%${q}%`, `%${q}%`) as BlogPostRow[];
      } else {
        posts = db
          .prepare(
            `SELECT id, tenant_id, slug, title, summary, body, category, author_name, author_bio, read_time, featured, published, created_at
             FROM posts
             WHERE tenant_id = ? AND published = 1 AND slug != ''
             ORDER BY featured DESC, created_at DESC, id DESC`,
          )
          .all(s.tenant) as BlogPostRow[];
      }
    } else {
      // Preview articles when visited before launching a tenant session
      categories = [...new Set(DEFAULT_POSTS.map((p) => p.category))].sort();
      posts = DEFAULT_POSTS.filter(
        (p) =>
          (!category || p.category === category) &&
          (!q ||
            p.title.toLowerCase().includes(q.toLowerCase()) ||
            p.summary.toLowerCase().includes(q.toLowerCase())),
      ).map((p, idx) => ({
        ...p,
        id: idx + 1,
        tenant_id: 'preview',
        published: 1,
        created_at: Date.now() - idx * 86_400_000,
      }));
    }

    const featuredPost = !category && !q ? (posts.find((p) => p.featured === 1) ?? posts[0]) : null;
    const gridPosts = featuredPost ? posts.filter((p) => p.slug !== featuredPost.slug) : posts;

    const catPills = [
      `<a class="cat-pill ${!category ? 'active' : ''}" href="${escHtml(bp)}/">All Topics</a>`,
      ...categories.map(
        (c) =>
          `<a class="cat-pill ${category === c ? 'active' : ''}" href="${escHtml(bp)}/?category=${encodeURIComponent(c)}">${escHtml(c)}</a>`,
      ),
    ].join('');

    const featuredHtml = featuredPost
      ? `<article class="panel" style="display:grid;grid-template-columns:1.5fr 1fr;gap:1.5rem;align-items:center;border-left:4px solid var(--accent)">
          <div>
            <span class="card-cat">Featured · ${escHtml(featuredPost.category)}</span>
            <h2 style="margin:0.35rem 0 0.6rem;font-size:1.55rem;line-height:1.25">
              <a href="${escHtml(bp)}/post/${encodeURIComponent(featuredPost.slug)}" style="color:var(--fg)">${escHtml(featuredPost.title)}</a>
            </h2>
            <p style="color:var(--muted);margin:0 0 0.9rem">${escHtml(featuredPost.summary)}</p>
            <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;font-size:0.84rem;color:var(--muted);margin-bottom:1rem">
              <strong>${escHtml(featuredPost.author_name)}</strong>
              <span>·</span>
              <span>${escHtml(featuredPost.read_time)}</span>
              <span>·</span>
              <span>${escHtml(fmtDate(featuredPost.created_at))}</span>
            </div>
            <a class="btn" href="${escHtml(bp)}/post/${encodeURIComponent(featuredPost.slug)}">Read featured article →</a>
          </div>
          <div class="card-art" style="height:210px;border-radius:10px;border:1px solid var(--border)">
            ${blogIllustrationSvg(featuredPost.id, ctx.theme.accent, featuredPost.category)}
          </div>
        </article>`
      : '';

    const cardsHtml =
      gridPosts.length > 0
        ? gridPosts
            .map(
              (p) => `<article class="card">
                <div class="card-art">${blogIllustrationSvg(p.id, ctx.theme.accent, p.category)}</div>
                <div class="card-body">
                  <span class="card-cat">${escHtml(p.category)}</span>
                  <h3 class="card-title"><a href="${escHtml(bp)}/post/${encodeURIComponent(p.slug)}" style="color:var(--fg)">${escHtml(p.title)}</a></h3>
                  <p class="card-desc">${escHtml(p.summary)}</p>
                  <div class="card-foot">
                    <span style="font-size:0.8rem;color:var(--muted)">${escHtml(p.author_name)} · ${escHtml(p.read_time)}</span>
                    <a class="btn" href="${escHtml(bp)}/post/${encodeURIComponent(p.slug)}">Read →</a>
                  </div>
                </div>
              </article>`,
            )
            .join('')
        : `<div class="panel"><h2>No matching articles</h2><p>${escHtml(ctx.theme.copy?.emptyCatalog ?? 'No articles published in this topic yet.')}</p><a class="btn btn-secondary" href="${escHtml(bp)}/">View all articles</a></div>`;

    const body = `
      <section class="hero">
        <div>
          <h1>${escHtml(ctx.theme.brand)}</h1>
          <p>${escHtml(ctx.theme.tagline)}</p>
        </div>
        <form class="search-bar" method="get" action="${escHtml(bp)}/">
          ${category ? `<input type="hidden" name="category" value="${escHtml(category)}" />` : ''}
          <input type="search" name="q" value="${escHtml(q)}" placeholder="Search research &amp; posts..." aria-label="Search articles" />
          <button class="btn" type="submit">Search</button>
        </form>
      </section>
      <div class="cats" role="navigation" aria-label="Blog categories">${catPills}</div>
      ${featuredHtml}
      <section class="grid">${cardsHtml}</section>
    `;

    ctx.navItems = blogNav(Boolean(actor));
    const activeNav =
      category === 'Security Research'
        ? 'research'
        : category === 'AppSec'
          ? 'appsec'
          : category === 'Cloud'
            ? 'cloud'
            : 'home';

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav,
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // Full Article + Author Bio + Tenant-Scoped Comments + Comment Form
  router.get('/post/:slug', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureBlogSeed(db, s.tenant);

    const slug = String(req.params.slug ?? '').trim();
    const post = db
      .prepare(
        `SELECT id, tenant_id, slug, title, summary, body, category, author_name, author_bio, read_time, featured, published, created_at
         FROM posts WHERE tenant_id = ? AND slug = ? AND published = 1`,
      )
      .get(s.tenant, slug) as BlogPostRow | undefined;

    if (!post) {
      return void res
        .status(404)
        .type('html')
        .send(
          ctx.renderLabPage(req, {
            activeNav: 'home',
            actor,
            db,
            session: s,
            body: `<div class="panel"><h2>Article not found</h2><p>The requested article could not be located.</p><a class="btn" href="${escHtml(bp)}/">← Back to articles</a></div>`,
          }),
        );
    }

    const comments = db
      .prepare(
        'SELECT id, tenant_id, post_slug, author, website, body, created_at FROM blog_comments WHERE tenant_id = ? AND post_slug = ? ORDER BY id DESC',
      )
      .all(s.tenant, slug) as BlogCommentRow[];

    const commented = req.query.commented === '1';
    const err = typeof req.query.err === 'string' ? req.query.err : '';

    const paragraphs = post.body
      .split(/\n{2,}/)
      .map(
        (para) =>
          `<p style="font-size:1.02rem;line-height:1.75;margin:0 0 1rem">${escHtml(para)}</p>`,
      )
      .join('');

    const commentsHtml = comments.length
      ? comments
          .map(
            (c) => `<article style="padding:0.9rem 0;border-bottom:1px solid var(--border)">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap">
                <strong>${escHtml(c.author)}${c.website ? ` <span style="font-weight:400;font-size:0.82rem;color:var(--muted)">(${escHtml(c.website)})</span>` : ''}</strong>
                <span style="font-size:0.78rem;color:var(--muted)">${escHtml(fmtDate(c.created_at))}</span>
              </div>
              <p style="margin:0.4rem 0 0">${escHtml(c.body)}</p>
            </article>`,
          )
          .join('')
      : '<p style="color:var(--muted)">No reader comments yet. Start the discussion below.</p>';

    const body = `
      <p><a href="${escHtml(bp)}/">← Back to all articles</a></p>
      <article class="panel">
        <span class="card-cat">${escHtml(post.category)}</span>
        <h1 style="margin:0.35rem 0 0.65rem;font-size:1.85rem;line-height:1.25">${escHtml(post.title)}</h1>
        <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;font-size:0.86rem;color:var(--muted);padding-bottom:1rem;margin-bottom:1.25rem;border-bottom:1px solid var(--border)">
          <span>By <strong>${escHtml(post.author_name)}</strong></span>
          <span>·</span>
          <span>${escHtml(post.read_time)}</span>
          <span>·</span>
          <span>Published ${escHtml(fmtDate(post.created_at))}</span>
        </div>
        <div>${paragraphs}</div>
      </article>

      <aside class="panel" style="background:var(--surface-2)">
        <h2 style="font-size:1.05rem;margin-bottom:0.35rem">About the Author — ${escHtml(post.author_name)}</h2>
        <p style="margin:0;color:var(--muted);font-size:0.92rem">${escHtml(post.author_bio || 'Security researcher and contributor at PulseBlog.')}</p>
      </aside>

      <section class="panel" id="comments">
        <h2>Discussion (${comments.length})</h2>
        ${commented ? '<div class="alert alert-ok">Your comment has been published.</div>' : ''}
        ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
        ${commentsHtml}
        <form method="post" action="${escHtml(bp)}/post/${encodeURIComponent(post.slug)}/comments" style="margin-top:1.25rem">
          <h3 style="margin:0 0 0.75rem;font-size:1.02rem">Leave a Comment</h3>
          <div class="two-col">
            <div class="form-row">
              <label for="comment-author">Name</label>
              <input id="comment-author" name="author" value="${escHtml(actor?.display ?? 'Guest Reader')}" required />
            </div>
            <div class="form-row">
              <label for="comment-website">Website (optional)</label>
              <input id="comment-website" name="website" placeholder="https://example.com" />
            </div>
          </div>
          <div class="form-row">
            <label for="comment-body">Comment</label>
            <textarea id="comment-body" name="body" rows="4" placeholder="Share your technical notes or questions..." required></textarea>
          </div>
          <button class="btn" type="submit">Post Comment</button>
        </form>
      </section>
    `;

    ctx.navItems = blogNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'home',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // Tenant-scoped comment creation
  router.post('/post/:slug/comments', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureBlogSeed(db, s.tenant);

    const slug = String(req.params.slug ?? '').trim();
    const post = db
      .prepare('SELECT id FROM posts WHERE tenant_id = ? AND slug = ? AND published = 1')
      .get(s.tenant, slug) as { id: number } | undefined;
    if (!post) {
      if (req.headers.accept?.includes('application/json')) {
        return void res.status(404).json({ error: 'Article not found' });
      }
      return void res.status(404).send('Article not found');
    }

    const author =
      String(req.body?.author ?? actor?.display ?? 'Guest Reader')
        .trim()
        .slice(0, 80) || 'Guest Reader';
    const website = String(req.body?.website ?? '')
      .trim()
      .slice(0, 200);
    const commentBody = String(req.body?.body ?? '')
      .trim()
      .slice(0, 2000);

    if (!commentBody) {
      if (req.headers.accept?.includes('application/json')) {
        return void res.status(400).json({ error: 'Comment body is required' });
      }
      return void res.redirect(
        `${bp}/post/${encodeURIComponent(slug)}?err=Comment+cannot+be+empty`,
      );
    }

    const now = Date.now();
    const info = db
      .prepare(
        'INSERT INTO blog_comments(tenant_id, post_slug, author, website, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(s.tenant, slug, author, website, commentBody, now);

    if (req.headers.accept?.includes('application/json')) {
      return void res.status(201).json({
        id: Number(info.lastInsertRowid),
        tenant_id: s.tenant,
        post_slug: slug,
        author,
        website,
        body: commentBody,
        created_at: now,
      });
    }
    res.redirect(`${bp}/post/${encodeURIComponent(slug)}?commented=1#comments`);
  });
}
