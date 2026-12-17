import express, { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCookies } from '@try2at/shared';
import type { LabSpec } from '@try2at/lab-contract';
import { flagFor, sign, verify } from '../../core/crypto.ts';
import type { LabContext, LabReq, Sess } from './context.ts';
import { loadModules } from './modules/registry.ts';
import { registerBlogTemplate, migrateBlog } from './templates/blog.ts';
import { registerHrTemplate, migrateHr } from './templates/hr.ts';
import { Tenants, type Db, type SeedFn, type TenantsOptions } from './tenant.ts';
import type { ThemeTokens } from './themes/tokens.ts';
import { countUnreadEmails, registerEmailClientRoutes } from './tools/email-client.ts';
import { registerResponseSandboxRoutes } from './tools/response-sandbox.ts';
import { countWebhookEvents, registerWebhookInspectorRoutes } from './tools/webhook-inspector.ts';
import { escHtml, fmtPrice, productSvg, renderPage, renderThemeCss } from './ui.ts';

function safeFlagEquals(submitted: string, expected: string): boolean {
  const a = Buffer.from(submitted.trim(), 'utf8');
  const b = Buffer.from(expected.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function getLabSolvedState(db: Db): { solved: boolean; solvedAt: number | null } {
  const row = db.prepare("SELECT value, updated_at FROM lab_meta WHERE key = 'solved'").get() as
    { value: string; updated_at: number } | undefined;
  if (!row || row.value !== '1') return { solved: false, solvedAt: null };
  return { solved: true, solvedAt: row.updated_at };
}

function markLabSolved(db: Db): number {
  const now = Date.now();
  db.prepare(
    `INSERT INTO lab_meta(key, value, updated_at)
     VALUES ('solved', '1', ?)
     ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
  ).run(now);
  return now;
}

function loadBriefSummary(specDir: string, fallback: string): string {
  const briefPath = join(specDir, 'brief.md');
  if (!existsSync(briefPath)) return fallback;
  try {
    const raw = readFileSync(briefPath, 'utf8').trim();
    return raw ? raw.slice(0, 1200) : fallback;
  } catch {
    return fallback;
  }
}

export interface LabMountOptions {
  spec: LabSpec;
  secret: string;
  basePath: string;
  dataDir: string;
  portalOrigin?: string;
  tenantOptions?: TenantsOptions;
}

export type LabRoutesRegistrar = (
  router: Router,
  ctx: LabContext,
) => { extraNav?: { href: string; label: string; key: string }[]; topicLabel?: string } | void;

export async function createLabRouter(opts: LabMountOptions): Promise<{
  router: Router;
  theme: ThemeTokens;
  tenants: Tenants;
}> {
  const { spec, secret, basePath, dataDir, portalOrigin, tenantOptions } = opts;
  const enabledModules = loadModules(spec.modules ?? []);
  const seed: SeedFn = (await import(pathToFileURL(join(spec.dir, spec.seed)).href)).default;
  const theme = JSON.parse(
    readFileSync(join(import.meta.dirname, 'themes', `${spec.theme}.json`), 'utf8'),
  ) as ThemeTokens;

  const templateMigrations: ((db: Db) => void)[] = [];
  if (spec.template === 'blog') templateMigrations.push(migrateBlog);
  else if (spec.template === 'hr') templateMigrations.push(migrateHr);

  const tenants = new Tenants(
    dataDir,
    secret,
    seed,
    [...templateMigrations, ...enabledModules.map((m) => m.migrate)],
    tenantOptions,
  );

  const cookieName = basePath ? `sess_${spec.id.replace(/[^a-z0-9]/gi, '_')}` : 'sess';
  const cookiePath = basePath || '/';
  const effectivePortalOrigin =
    portalOrigin ?? process.env.PORTAL_URL ?? process.env.WEB_ORIGIN ?? 'http://localhost:3001';
  const rawDifficulty = spec.difficulty ?? 'practitioner';
  const difficulty = rawDifficulty.charAt(0).toUpperCase() + rawDifficulty.slice(1);
  const briefSummary = loadBriefSummary(spec.dir, spec.title);

  const getSess = (req: express.Request) =>
    verify<Sess>(secret, parseCookies(req.headers.cookie)[cookieName]);
  const setSess = (res: express.Response, s: Sess) => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${sign(secret, { ...s, exp }, 3600)}; HttpOnly; Path=${cookiePath}; SameSite=Lax`,
    );
  };
  const clearSess = (res: express.Response) =>
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=; Max-Age=0; HttpOnly; Path=${cookiePath}; SameSite=Lax`,
    );

  const needTenant: express.RequestHandler = (req, res, next) => {
    const s = getSess(req);
    if (!s) {
      if (req.path.startsWith('/api/')) {
        return void res
          .status(401)
          .json({ error: 'Please launch this lab from the portal first.' });
      }
      return void res
        .status(401)
        .type('html')
        .send(
          renderPage({
            basePath,
            labId: spec.id,
            labTitle: spec.title,
            topicLabel: spec.tags[0] ?? 'Web Security',
            theme,
            actor: null,
            activeNav: '',
            portalOrigin,
            body: `<div class="panel"><h2>Lab Session Required</h2><p>Launch this lab via <strong>Access the lab</strong> on the Try2AT portal to receive an isolated tenant session.</p><a class="btn" href="${escHtml(portalOrigin ?? 'http://localhost:3001')}/labs/${escHtml(spec.id)}">Return to Lab Page</a></div>`,
          }),
        );
    }
    (req as LabReq).s = s;
    (req as LabReq).db = tenants.open(s.tenant);
    next();
  };

  const needActor: express.RequestHandler = (req, res, next) => {
    if ((req as LabReq).s?.actor) return next();
    if (req.path.startsWith('/api/')) {
      return void res.status(401).json({ error: 'Authentication required.' });
    }
    res.redirect(`${basePath}/account`);
  };

  const loadActor = (db: Db, actorId?: number) => {
    if (!actorId) return null;
    const row = db
      .prepare(
        'SELECT id, username, display, role, email, balance, api_key FROM users WHERE id = ?',
      )
      .get(actorId) as
      | {
          id: number;
          username: string;
          display: string;
          role: string;
          email: string;
          balance: number;
          api_key: string;
        }
      | undefined;
    return row ?? null;
  };

  const router = Router();
  router.use(express.json({ limit: '64kb' }));
  router.use(express.urlencoded({ extended: false }));

  const ctx: LabContext = {
    spec,
    secret,
    basePath,
    portalOrigin: effectivePortalOrigin,
    cookieName,
    theme,
    tenants,
    topicLabel: spec.topic ?? (spec.tags[0] ? spec.tags[0].toUpperCase() : 'WEB LAB'),
    difficulty,
    briefSummary,
    extraNav: [],
    getSess,
    setSess,
    clearSess,
    needTenant,
    needActor,
    loadActor,
    renderLabPage: (req, pageOpts) => {
      const reqAny = req as Partial<LabReq>;
      const session =
        pageOpts.session !== undefined ? pageOpts.session : (reqAny.s ?? getSess(req));
      const db =
        pageOpts.db !== undefined
          ? pageOpts.db
          : (reqAny.db ?? (session ? tenants.open(session.tenant) : null));
      const actor =
        pageOpts.actor !== undefined ? pageOpts.actor : db ? loadActor(db, session?.actor) : null;
      const solvedState = db ? getLabSolvedState(db) : { solved: false, solvedAt: null };
      const unreadEmails = db ? countUnreadEmails(db) : 0;
      const webhookCount = db && session ? countWebhookEvents(db, session.tenant) : 0;

      return renderPage({
        basePath,
        labId: spec.id,
        labTitle: spec.title,
        topicLabel: pageOpts.topicLabel ?? ctx.topicLabel,
        theme,
        actor,
        activeNav: pageOpts.activeNav,
        navItems: ctx.navItems,
        extraNav: ctx.extraNav,
        portalOrigin: effectivePortalOrigin,
        solved: solvedState.solved,
        solvedAt: solvedState.solvedAt,
        sessionExp: session?.exp ?? null,
        difficulty: ctx.difficulty,
        briefSummary: ctx.briefSummary,
        unreadEmails,
        webhookCount,
        oobCount: webhookCount,
        body: pageOpts.body,
      });
    },
  };

  router.get('/healthz', (_req, res) => void res.send('ok'));

  router.get('/enter', (req, res) => {
    const t = verify<{ uid: string; lab: string }>(secret, String(req.query.token ?? ''));
    if (!t || t.lab !== spec.id) return void res.status(401).send('Invalid launch token');
    setSess(res, { tenant: t.uid });
    res.redirect(`${basePath}/`);
  });

  router.get('/theme.css', (_req, res) => {
    res.type('css').send(renderThemeCss(theme));
  });

  // Load optional lab-specific routes before defaults so a lab can define its own route behavior.
  const customRoutesPath = join(spec.dir, 'routes.ts');
  if (existsSync(customRoutesPath)) {
    const mod = await import(pathToFileURL(customRoutesPath).href);
    const register: LabRoutesRegistrar | undefined = mod.default;
    if (typeof register === 'function') {
      const meta = register(router, ctx);
      if (meta?.extraNav) ctx.extraNav = meta.extraNav;
      if (meta?.topicLabel) ctx.topicLabel = meta.topicLabel;
    }
  }

  // Academy educational web-testing tools & live lab status APIs
  registerEmailClientRoutes(router, ctx);
  registerResponseSandboxRoutes(router, ctx);
  registerWebhookInspectorRoutes(router, ctx);

  router.get('/api/status', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const { solved, solvedAt } = getLabSolvedState(db);
    const webhookCount = countWebhookEvents(db, s.tenant);
    res.json({
      labId: spec.id,
      solved,
      solvedAt,
      sessionExp: s.exp ?? null,
      unreadEmails: countUnreadEmails(db),
      webhookCount,
      oobCount: webhookCount,
    });
  });

  router.post('/api/submit-flag', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const submitted = typeof req.body?.flag === 'string' ? req.body.flag.trim() : '';
    if (!submitted) {
      return void res.status(400).json({
        correct: false,
        solved: getLabSolvedState(db).solved,
        message: 'Flag token is required.',
      });
    }
    const expected = flagFor(secret, s.tenant);
    if (!safeFlagEquals(submitted, expected)) {
      return void res.status(400).json({
        correct: false,
        solved: getLabSolvedState(db).solved,
        message: 'Incorrect flag token.',
      });
    }
    const solvedAt = markLabSolved(db);
    res.json({ correct: true, solved: true, solvedAt });
  });

  // Mount template-specific SSR application routes (Blog, HR Portal, or default Shop storefront)
  if (spec.template === 'blog') {
    registerBlogTemplate(router, ctx);
  } else if (spec.template === 'hr') {
    registerHrTemplate(router, ctx);
  }

  // Default Storefront Home (for shop template; skipped when blog/hr already matched `/`)
  router.get('/', (req, res) => {
    const s = getSess(req);
    const db = s ? tenants.open(s.tenant) : null;
    const actor = db ? loadActor(db, s?.actor) : null;
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    type ProductRow = {
      id: number;
      name: string;
      category: string;
      price: number;
      description: string;
      stock: number;
    };
    let products: ProductRow[] = [];
    let categories: string[] = [];

    if (db) {
      categories = (
        db
          .prepare('SELECT DISTINCT category FROM products WHERE released = 1 ORDER BY category')
          .all() as { category: string }[]
      ).map((r) => r.category);

      if (category && q) {
        products = db
          .prepare(
            'SELECT id, name, category, price, description, stock FROM products WHERE released = 1 AND category = ? AND (name LIKE ? OR description LIKE ?) ORDER BY id',
          )
          .all(category, `%${q}%`, `%${q}%`) as ProductRow[];
      } else if (category) {
        products = db
          .prepare(
            'SELECT id, name, category, price, description, stock FROM products WHERE released = 1 AND category = ? ORDER BY id',
          )
          .all(category) as ProductRow[];
      } else if (q) {
        products = db
          .prepare(
            'SELECT id, name, category, price, description, stock FROM products WHERE released = 1 AND (name LIKE ? OR description LIKE ?) ORDER BY id',
          )
          .all(`%${q}%`, `%${q}%`) as ProductRow[];
      } else {
        products = db
          .prepare(
            'SELECT id, name, category, price, description, stock FROM products WHERE released = 1 ORDER BY id',
          )
          .all() as ProductRow[];
      }
    }

    const catPills = [
      `<a class="cat-pill ${!category ? 'active' : ''}" href="${escHtml(basePath)}/">All</a>`,
      ...categories.map(
        (c) =>
          `<a class="cat-pill ${category === c ? 'active' : ''}" href="${escHtml(basePath)}/?category=${encodeURIComponent(c)}">${escHtml(c)}</a>`,
      ),
    ].join('');

    const cards =
      products.length > 0
        ? products
            .map(
              (p) => `<article class="card">
                <div class="card-art">${productSvg(p.id, theme.accent, p.category)}</div>
                <div class="card-body">
                  <span class="card-cat">${escHtml(p.category)}</span>
                  <h3 class="card-title">${escHtml(p.name)}</h3>
                  <p class="card-desc">${escHtml(p.description)}</p>
                  <div class="card-foot">
                    <span class="price">${fmtPrice(p.price)}</span>
                    <a class="btn" href="${escHtml(basePath)}/product/${p.id}">View details</a>
                  </div>
                </div>
              </article>`,
            )
            .join('')
        : `<div class="panel">
            <h2>Welcome to ${escHtml(theme.brand)}</h2>
            <p>${escHtml(theme.tagline)}</p>
            <p>Sign in on the <a href="${escHtml(basePath)}/account">My Account</a> page to browse your orders and customer workspace.</p>
          </div>`;

    const body = `
      <section class="hero">
        <div>
          <h1>${escHtml(theme.brand)}</h1>
          <p>${escHtml(theme.tagline)}</p>
        </div>
        <form class="search-bar" method="get" action="${escHtml(basePath)}/">
          <input type="search" name="q" value="${escHtml(q)}" placeholder="Search catalog..." aria-label="Search catalog" />
          <button class="btn" type="submit">Search</button>
        </form>
      </section>
      ${categories.length ? `<div class="cats" role="navigation" aria-label="Categories">${catPills}</div>` : ''}
      <section class="grid">${cards}</section>
    `;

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

  // Product Detail & Reviews
  router.get('/product/:id', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = loadActor(db, s.actor);
    const id = Number(req.params.id);
    const prod = db
      .prepare(
        'SELECT id, name, category, price, description, sku, stock FROM products WHERE id = ?',
      )
      .get(id) as
      | {
          id: number;
          name: string;
          category: string;
          price: number;
          description: string;
          sku: string;
          stock: number;
        }
      | undefined;
    if (!prod) return void res.status(404).send('Product not found');
    const reviews = db
      .prepare('SELECT author, body, created_at FROM reviews WHERE product_id = ? ORDER BY id DESC')
      .all(id) as { author: string; body: string; created_at: number }[];

    const revHtml = reviews.length
      ? reviews
          .map(
            (r) =>
              `<div style="padding:0.75rem 0;border-bottom:1px solid var(--border)"><strong>${escHtml(r.author)}</strong><p style="margin:0.25rem 0 0">${escHtml(r.body)}</p></div>`,
          )
          .join('')
      : '<p style="color:var(--muted)">No customer reviews yet. Be the first to share feedback.</p>';

    const body = `
      <p><a href="${escHtml(basePath)}/">← Back to catalog</a></p>
      <div class="panel two-col">
        <div class="card-art" style="height:260px;border-radius:10px;border:1px solid var(--border)">
          ${productSvg(prod.id, theme.accent, prod.category)}
        </div>
        <div>
          <span class="card-cat">${escHtml(prod.category)}</span>
          <h1 style="margin:0.25rem 0 0.5rem">${escHtml(prod.name)}</h1>
          <div class="price" style="font-size:1.5rem;margin-bottom:0.75rem">${fmtPrice(prod.price)}</div>
          <p>${escHtml(prod.description)}</p>
          <p style="color:var(--muted);font-size:0.86rem">SKU: ${escHtml(prod.sku || `SKU-${prod.id}`)} · In stock: ${prod.stock}</p>
          <form method="post" action="${escHtml(basePath)}/cart/add" style="margin-top:1rem;display:flex;gap:0.65rem;align-items:center">
            <input type="hidden" name="productId" value="${prod.id}" />
            <input type="number" name="qty" value="1" min="1" max="10" style="width:72px;padding:0.45rem;border:1px solid var(--border);border-radius:7px" />
            <button class="btn" type="submit">${escHtml(theme.copy?.addToCart ?? 'Add to cart')}</button>
          </form>
        </div>
      </div>
      <div class="panel">
        <h2>Customer Reviews (${reviews.length})</h2>
        ${revHtml}
        <form method="post" action="${escHtml(basePath)}/product/${prod.id}/reviews" style="margin-top:1.1rem">
          <div class="form-row">
            <label for="rev-author">Name</label>
            <input id="rev-author" name="author" value="${escHtml(actor?.display ?? 'Guest Shopper')}" required />
          </div>
          <div class="form-row">
            <label for="rev-body">Review</label>
            <textarea id="rev-body" name="body" rows="3" placeholder="Write a review..." required></textarea>
          </div>
          <button class="btn" type="submit">Post Review</button>
        </form>
      </div>
    `;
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

  router.post('/product/:id/reviews', needTenant, (req, res) => {
    const { db } = req as LabReq;
    const id = Number(req.params.id);
    const author = String(req.body?.author ?? 'Anonymous').slice(0, 60);
    const body = String(req.body?.body ?? '').slice(0, 500);
    if (body.trim()) {
      db.prepare(
        'INSERT INTO reviews(product_id, author, body, created_at) VALUES (?, ?, ?, ?)',
      ).run(id, author, body, Date.now());
    }
    res.redirect(`${basePath}/product/${id}`);
  });

  // Account & Sign-in UI
  router.get('/account', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = loadActor(db, s.actor);
    const msg = typeof req.query.msg === 'string' ? req.query.msg : '';
    const err = typeof req.query.err === 'string' ? req.query.err : '';

    const body = actor
      ? `
        <div class="panel">
          <h2>My Account</h2>
          ${msg ? `<div class="alert alert-ok">${escHtml(msg)}</div>` : ''}
          ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
          <table class="table" style="margin-bottom:1.25rem">
            <tbody>
              <tr><th>Display Name</th><td>${escHtml(actor.display)}</td></tr>
              <tr><th>Username</th><td><code>${escHtml(actor.username)}</code></td></tr>
              <tr><th>Email</th><td>${escHtml(actor.email || `${actor.username}@example.com`)}</td></tr>
              <tr><th>Role</th><td><span class="badge">${escHtml(actor.role)}</span></td></tr>
              <tr><th>Store Credit</th><td><strong>${fmtPrice(actor.balance)}</strong></td></tr>
            </tbody>
          </table>
          <div style="display:flex;gap:0.75rem;flex-wrap:wrap">
            <a class="btn" href="${escHtml(basePath)}/orders">View My Orders</a>
            <form method="post" action="${escHtml(basePath)}/logout"><button class="btn btn-secondary" type="submit">Sign Out</button></form>
          </div>
        </div>`
      : `
        <div class="panel" style="max-width:460px;margin:0 auto">
          <h2>Sign In to ${escHtml(theme.brand)}</h2>
          ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
          <p style="color:var(--muted);font-size:0.9rem">Demo customer credentials: <code>alice</code> / <code>alice123</code></p>
          <form method="post" action="${escHtml(basePath)}/login">
            <div class="form-row">
              <label for="u">Username</label>
              <input id="u" name="username" value="alice" required />
            </div>
            <div class="form-row">
              <label for="p">Password</label>
              <input id="p" name="password" type="password" value="alice123" required />
            </div>
            <button class="btn" type="submit" style="width:100%">Sign In</button>
          </form>
        </div>`;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'account',
        actor,
        body,
      }),
    );
  });

  router.post('/login', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const { username, password } = req.body ?? {};
    const u = db
      .prepare('SELECT id, username, role FROM users WHERE username = ? AND password = ?')
      .get(String(username ?? ''), String(password ?? '')) as
      { id: number; username: string; role: string } | undefined;
    if (!u) return void res.redirect(`${basePath}/account?err=Invalid+username+or+password`);
    setSess(res, { ...s, actor: u.id });
    res.redirect(`${basePath}/account?msg=Signed+in+successfully`);
  });

  router.post('/logout', needTenant, (req, res) => {
    const { s } = req as LabReq;
    setSess(res, { tenant: s.tenant });
    res.redirect(`${basePath}/account`);
  });

  // Orders SSR UI
  router.get('/orders', needTenant, needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = loadActor(db, s.actor);
    const rows = db
      .prepare('SELECT id, total, status FROM orders WHERE user_id = ? ORDER BY id')
      .all(s.actor) as { id: number; total: number; status: string }[];

    const trs = rows.length
      ? rows
          .map(
            (o) => `<tr>
              <td><strong>#${o.id}</strong></td>
              <td>${fmtPrice(o.total)}</td>
              <td><span class="badge">${escHtml(o.status)}</span></td>
              <td><a href="${escHtml(basePath)}/orders/${o.id}">View receipt →</a></td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="4" style="color:var(--muted)">No orders placed yet.</td></tr>';

    const body = `
      <div class="panel">
        <h2>My Orders</h2>
        <table class="table">
          <thead><tr><th>Order</th><th>Total</th><th>Status</th><th>Receipt</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>
      </div>`;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'orders',
        actor,
        body,
      }),
    );
  });

  router.get('/orders/:id', needTenant, needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = loadActor(db, s.actor);
    const id = Number(req.params.id);
    const o =
      spec.id === 'ch01-orders-idor'
        ? // VULN(ch01-orders-idor): intentional missing ownership check on order receipt lookup.
          (db
            .prepare(
              'SELECT o.id, o.user_id, o.total, o.status, o.note_kind, o.note, u.display AS customer FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?',
            )
            .get(id) as any)
        : (db
            .prepare(
              'SELECT o.id, o.user_id, o.total, o.status, o.note_kind, o.note, u.display AS customer FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ? AND o.user_id = ?',
            )
            .get(id, s.actor) as any);
    if (!o) return void res.status(404).send('Order not found');
    const note = o.note_kind === 'flag' ? flagFor(secret, s.tenant) : o.note;

    const body = `
      <p><a href="${escHtml(basePath)}/orders">← Back to orders</a></p>
      <div class="panel">
        <h2>Order Receipt #${o.id}</h2>
        <table class="table">
          <tbody>
            <tr><th>Customer</th><td>${escHtml(o.customer)}</td></tr>
            <tr><th>Total</th><td><strong>${fmtPrice(o.total)}</strong></td></tr>
            <tr><th>Status</th><td><span class="badge">${escHtml(o.status)}</span></td></tr>
            <tr><th>Delivery Note</th><td>${o.note_kind === 'flag' ? `<span class="badge-flag">${escHtml(note)}</span>` : escHtml(note)}</td></tr>
          </tbody>
        </table>
      </div>`;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'orders',
        actor,
        body,
      }),
    );
  });

  // Cart Add Helper
  router.post('/cart/add', needTenant, needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const productId = Number(req.body?.productId);
    const qty = Math.max(1, Math.min(20, Number(req.body?.qty ?? 1) || 1));
    const prod = db.prepare('SELECT id, price FROM products WHERE id = ?').get(productId) as
      { id: number; price: number } | undefined;
    if (prod) {
      db.prepare(
        'INSERT INTO cart_items(user_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, product_id) DO UPDATE SET qty = qty + excluded.qty, unit_price = excluded.unit_price',
      ).run(s.actor, prod.id, qty, prod.price);
    }
    res.redirect(`${basePath}/checkout`);
  });

  // Standard JSON API endpoints (preserving full backwards compatibility with ch01-orders-idor tests)
  router.post('/api/login', needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const { username, password } = req.body ?? {};
    const u = db
      .prepare('SELECT id, username, role FROM users WHERE username = ? AND password = ?')
      .get(username, password) as { id: number; username: string; role: string } | undefined;
    if (!u) return void res.status(401).json({ error: 'Invalid credentials' });
    setSess(res, { ...s, actor: u.id });
    res.json(u);
  });

  router.get('/api/orders', needTenant, needActor, (req, res) => {
    const { db, s } = req as LabReq;
    res.json(
      db.prepare('SELECT id, total, status FROM orders WHERE user_id = ? ORDER BY id').all(s.actor),
    );
  });

  router.get('/api/orders/:id', needTenant, needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const o =
      spec.id === 'ch01-orders-idor'
        ? // VULN(ch01-orders-idor): checks order existence without verifying ownership.
          (db
            .prepare(
              'SELECT o.id, o.total, o.status, o.note_kind, o.note, u.display AS customer FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?',
            )
            .get(Number(req.params.id)) as any)
        : (db
            .prepare(
              'SELECT o.id, o.total, o.status, o.note_kind, o.note, u.display AS customer FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ? AND o.user_id = ?',
            )
            .get(Number(req.params.id), s.actor) as any);
    if (!o) return void res.status(404).json({ error: 'Order not found' });
    const note = o.note_kind === 'flag' ? flagFor(secret, s.tenant) : o.note;
    res.json({ id: o.id, customer: o.customer, total: o.total, status: o.status, note });
  });

  router.post('/api/reset', needTenant, (req, res) => {
    const { s } = req as LabReq;
    tenants.reset(s.tenant);
    setSess(res, { tenant: s.tenant });
    res.json({ ok: true });
  });

  for (const mod of enabledModules) mod.registerRoutes(router as any, { needTenant, needActor });

  return { router, theme, tenants };
}
