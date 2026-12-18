import type { Request, Response, Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import { getDemoUserCredentials, type LabContext, type LabReq } from './context.ts';
import {
  MAX_UPLOAD_BYTES,
  ORDER_TRANSITIONS,
  RepoError,
  TenantRepo,
  normalizeShopRole,
  type RepoUser,
} from './tenant-repo.ts';
import { renderHeroIllustration, renderProductArt } from './artwork.ts';
import { escHtml, fmtPrice } from './ui.ts';

function renderStars(avg: number): string {
  const rounded = Math.max(0, Math.min(5, Math.round(avg)));
  return '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
}

function handleApiError(res: Response, err: unknown): void {
  if (err instanceof RepoError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  throw err;
}

function parseOptionalCents(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.floor(n);
}

function toSafeActor(u: RepoUser | null) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    display: u.display,
    role: u.role,
    balance: u.balance,
  };
}

/**
 * Register complete, hardened commercial storefront routes (SSR + REST + GraphQL + Admin)
 * backed strictly by `req.repo` (`TenantRepo`).
 */
export function registerShopRoutes(router: Router, ctx: LabContext): void {
  const { spec, secret, basePath, theme, tenants, getSess, setSess, needTenant, needActor } = ctx;

  /* ------------------------------------------------------------------------ */
  /* 1. Storefront Home (SHP-019, SHP-020, SHP-021)                           */
  /* ------------------------------------------------------------------------ */
  router.get('/', (req, res) => {
    const s = getSess(req);
    const db = s ? tenants.open(s.tenant) : null;
    const repo = s && db ? new TenantRepo(db, s.tenant) : null;
    const actor = repo && s?.actor ? repo.getUserById(s.actor) : null;

    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const minPrice = parseOptionalCents(req.query.minPrice);
    const maxPrice = parseOptionalCents(req.query.maxPrice);
    const rawSort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'id';
    const sort = (
      ['newest', 'price_asc', 'price_desc', 'rating', 'id'].includes(rawSort) ? rawSort : 'id'
    ) as 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'id';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(24, Math.max(1, Number(req.query.pageSize ?? 12) || 12));

    const catalog = repo
      ? repo.listProducts({ category, q, minPrice, maxPrice, sort, page, pageSize })
      : { items: [], categories: [], total: 0, page: 1, pageSize, totalPages: 1 };

    const buildCatalogUrl = (overrides: Record<string, string | number | undefined>) => {
      const params = new URLSearchParams();
      const merged: Record<string, string | number | undefined> = {
        category: category || undefined,
        q: q || undefined,
        minPrice,
        maxPrice,
        sort: sort !== 'id' ? sort : undefined,
        page: page > 1 ? page : undefined,
        ...overrides,
      };
      for (const [k, v] of Object.entries(merged)) {
        if (v !== undefined && v !== '') params.set(k, String(v));
      }
      const qs = params.toString();
      return `${basePath}/${qs ? `?${qs}` : ''}`;
    };

    const catPills = [
      `<a class="cat-pill ${!category ? 'active' : ''}" href="${escHtml(buildCatalogUrl({ category: undefined, page: undefined }))}">All</a>`,
      ...catalog.categories.map(
        (c) =>
          `<a class="cat-pill ${category === c ? 'active' : ''}" href="${escHtml(buildCatalogUrl({ category: c, page: undefined }))}">${escHtml(c)}</a>`,
      ),
    ].join('');

    const cards =
      catalog.items.length > 0
        ? catalog.items
            .map((p) => {
              const stockBadge =
                p.stock <= 0
                  ? '<span class="badge" style="color:var(--err)">Out of stock</span>'
                  : p.stock <= 5
                    ? `<span class="badge badge-warn">Only ${p.stock} left</span>`
                    : `<span class="badge badge-ok">In stock (${p.stock})</span>`;
              const ratingHtml =
                (p.review_count ?? 0) > 0
                  ? `<div style="font-size:0.8rem;color:var(--warn)" title="${p.avg_rating}/5">${renderStars(p.avg_rating ?? 0)} <span style="color:var(--muted)">(${p.review_count})</span></div>`
                  : `<div style="font-size:0.78rem;color:var(--muted)">No reviews yet</div>`;
              const artHtml = renderProductArt(theme.id ?? 'minimart', p.name, p.category, p.id);
              return `<article class="card">
                <div class="card-art">${artHtml}</div>
                <div class="card-body">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem">
                    <span class="card-cat">${escHtml(p.category)}</span>
                    ${stockBadge}
                  </div>
                  <h3 class="card-title">${escHtml(p.name)}</h3>
                  ${ratingHtml}
                  <p class="card-desc">${escHtml(p.description)}</p>
                  <div class="card-foot">
                    <span class="price">${fmtPrice(p.price)}</span>
                    <a class="btn" href="${escHtml(basePath)}/product/${p.id}">View details</a>
                  </div>
                </div>
              </article>`;
            })
            .join('')
        : `<div class="panel">
            <h2>${q || category ? 'No matching products found' : `Welcome to ${escHtml(theme.brand)}`}</h2>
            <p>${q || category ? 'Try adjusting your search or filter criteria.' : escHtml(theme.tagline)}</p>
            <p>${q || category ? `<a class="btn btn-secondary" href="${escHtml(basePath)}/">Reset Filters</a>` : `Sign in on the <a href="${escHtml(basePath)}/account">My Account</a> page to browse your orders and customer workspace.`}</p>
          </div>`;

    const paginationHtml =
      catalog.totalPages > 1
        ? `<nav class="panel" aria-label="Catalog pagination" style="margin-top:1.25rem;display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap">
            <span style="font-size:0.86rem;color:var(--muted)">Showing page ${catalog.page} of ${catalog.totalPages} (${catalog.total} products)</span>
            <div style="display:flex;gap:0.5rem">
              ${catalog.page > 1 ? `<a class="btn btn-secondary" href="${escHtml(buildCatalogUrl({ page: catalog.page - 1 }))}">← Previous</a>` : ''}
              ${catalog.page < catalog.totalPages ? `<a class="btn btn-secondary" href="${escHtml(buildCatalogUrl({ page: catalog.page + 1 }))}">Next →</a>` : ''}
            </div>
          </nav>`
        : '';

    const sortOptions: [string, string][] = [
      ['id', 'Featured'],
      ['newest', 'Newest'],
      ['price_asc', 'Price: Low to High'],
      ['price_desc', 'Price: High to Low'],
      ['rating', 'Top Rated'],
    ];

    const body = `
      <section class="hero">
        <div class="hero-content">
          <h1>${escHtml(theme.brand)}</h1>
          <p>${escHtml(theme.tagline)}</p>
          <form class="search-bar" method="get" action="${escHtml(basePath)}/" style="margin-top:0.65rem">
            ${category ? `<input type="hidden" name="category" value="${escHtml(category)}" />` : ''}
            <input type="search" name="q" value="${escHtml(q)}" placeholder="${escHtml(theme.copy?.searchPlaceholder ?? 'Search catalog...')}" aria-label="Search catalog" />
            <select name="sort" aria-label="Sort products">
              ${sortOptions.map(([v, lbl]) => `<option value="${v}"${sort === v ? ' selected' : ''}>${lbl}</option>`).join('')}
            </select>
            <button class="btn" type="submit">Search</button>
          </form>
        </div>
        <div class="hero-visual" aria-hidden="true">${renderHeroIllustration(theme.id ?? 'minimart')}</div>
      </section>
      <div class="trust-bar" aria-label="Storefront highlights">
        <div class="trust-item"><span class="trust-dot">✓</span><div><strong>Fast Fulfillment</strong><small>Same-day dispatch on in-stock items</small></div></div>
        <div class="trust-item"><span class="trust-dot">★</span><div><strong>Verified Reviews</strong><small>Authentic customer ratings &amp; feedback</small></div></div>
        <div class="trust-item"><span class="trust-dot">↺</span><div><strong>30-Day Returns</strong><small>Hassle-free order exchange policy</small></div></div>
        <div class="trust-item"><span class="trust-dot">⛨</span><div><strong>Buyer Protection</strong><small>Encrypted checkout &amp; order tracking</small></div></div>
      </div>
      ${catalog.categories.length ? `<div class="cats" role="navigation" aria-label="Categories">${catPills}</div>` : ''}
      <section class="grid">${cards}</section>
      ${paginationHtml}
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'home',
        actor: toSafeActor(actor),
        db,
        session: s,
        body,
      }),
    );
  });

  /* ------------------------------------------------------------------------ */
  /* 2. Product Detail & Reviews (SHP-022, SHP-035, SHP-036, SHP-037)         */
  /* ------------------------------------------------------------------------ */
  router.get('/product/:id', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = s.actor ? repo.getUserById(s.actor) : null;
    const id = Number(req.params.id);
    const prod = repo.getProductById(id, { includeHidden: actor?.role === 'admin' });
    if (!prod) return void res.status(404).send('Product not found');

    const revSummary = repo.listProductReviews(id);
    const csrf = ctx.csrfTokenFor(s);
    const errMsg = typeof req.query.err === 'string' ? req.query.err : '';

    const revHtml = revSummary.reviews.length
      ? revSummary.reviews
          .map((r) => {
            const isOwner = actor && r.user_id === actor.id;
            const imgHtml = r.image_file_id
              ? `<div style="margin-top:0.5rem"><img src="${escHtml(basePath)}/uploads/${r.image_file_id}" alt="Review photo" style="max-width:220px;border-radius:8px;border:1px solid var(--border)" /></div>`
              : '';
            const deleteBtn =
              isOwner || actor?.role === 'admin'
                ? `<form method="post" action="${escHtml(basePath)}/product/${prod.id}/reviews/${r.id}/delete" style="display:inline;margin-left:0.5rem">
                    <input type="hidden" name="_csrf" value="${escHtml(csrf)}" />
                    <button class="btn btn-secondary" type="submit" style="padding:0.2rem 0.5rem;font-size:0.75rem">Delete</button>
                  </form>`
                : '';
            return `<div style="padding:0.75rem 0;border-bottom:1px solid var(--border)">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
                <span><strong>${escHtml(r.author)}</strong> · <span style="color:var(--warn)">${renderStars(r.rating)}</span></span>
                <span>${deleteBtn}</span>
              </div>
              <p style="margin:0.3rem 0 0">${escHtml(r.body)}</p>
              ${imgHtml}
            </div>`;
          })
          .join('')
      : '<p style="color:var(--muted)">No customer reviews yet. Be the first to share feedback.</p>';

    const body = `
      <p><a href="${escHtml(basePath)}/">← Back to catalog</a></p>
      ${errMsg ? `<div class="alert alert-err">${escHtml(errMsg)}</div>` : ''}
      <div class="panel two-col">
        <div class="card-art" style="height:260px;border-radius:10px;border:1px solid var(--border)">
          ${renderProductArt(theme.id ?? 'minimart', prod.name, prod.category, prod.id)}
        </div>
        <div>
          <span class="card-cat">${escHtml(prod.category)}</span>
          <h1 style="margin:0.25rem 0 0.5rem">${escHtml(prod.name)}</h1>
          <div style="margin-bottom:0.5rem;font-size:0.9rem;color:var(--warn)">
            ${revSummary.count > 0 ? `${renderStars(revSummary.average)} <strong style="color:var(--fg)">${revSummary.average}/5</strong> <span style="color:var(--muted)">(${revSummary.count} reviews)</span>` : '<span style="color:var(--muted)">No ratings yet</span>'}
          </div>
          <div class="price" style="font-size:1.5rem;margin-bottom:0.75rem">${fmtPrice(prod.price)}</div>
          <p>${escHtml(prod.description)}</p>
          <table class="table" style="margin:0.85rem 0">
            <tbody>
              <tr><th>SKU</th><td><code>${escHtml(prod.sku || `SKU-${prod.id}`)}</code></td></tr>
              <tr><th>Category</th><td>${escHtml(prod.category)}</td></tr>
              <tr><th>Availability</th><td>${prod.stock > 0 ? `<span class="badge badge-ok">In stock (${prod.stock})</span>` : '<span class="badge" style="color:var(--err)">Out of stock</span>'}</td></tr>
            </tbody>
          </table>
          <form method="post" action="${escHtml(basePath)}/cart/add" style="margin-top:1rem;display:flex;gap:0.65rem;align-items:center">
            <input type="hidden" name="productId" value="${prod.id}" />
            <input type="number" name="qty" value="1" min="1" max="${Math.max(1, prod.stock)}" style="width:72px;padding:0.45rem;border:1px solid var(--border);border-radius:7px" ${prod.stock <= 0 ? 'disabled' : ''} />
            <button class="btn" type="submit" ${prod.stock <= 0 ? 'disabled' : ''}>${escHtml(theme.copy?.addToCart ?? 'Add to cart')}</button>
          </form>
        </div>
      </div>
      <div class="panel">
        <h2>Customer Reviews (${revSummary.count})</h2>
        ${revHtml}
        <form method="post" action="${escHtml(basePath)}/product/${prod.id}/reviews" style="margin-top:1.1rem">
          <input type="hidden" name="_csrf" value="${escHtml(csrf)}" />
          <div class="form-row">
            <label for="rev-author">Name</label>
            <input id="rev-author" name="author" value="${escHtml(actor?.display ?? 'Guest Shopper')}" required />
          </div>
          <div class="form-row">
            <label for="rev-rating">Rating</label>
            <select id="rev-rating" name="rating">
              <option value="5">5 Stars — Excellent</option>
              <option value="4">4 Stars — Good</option>
              <option value="3">3 Stars — Average</option>
              <option value="2">2 Stars — Fair</option>
              <option value="1">1 Star — Poor</option>
            </select>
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
        actor: toSafeActor(actor),
        body,
      }),
    );
  });

  router.post('/product/:id/reviews', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    const id = Number(req.params.id);
    const author = String(req.body?.author ?? 'Anonymous').slice(0, 60);
    const body = String(req.body?.body ?? '').slice(0, 1000);
    const rating = Math.max(1, Math.min(5, Math.trunc(Number(req.body?.rating ?? 5) || 5)));
    try {
      if (body.trim()) {
        repo.createReview(id, { userId: s.actor ?? null, author, rating, body });
      }
      res.redirect(`${basePath}/product/${id}`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Unable to save review.';
      res.redirect(`${basePath}/product/${id}?err=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/product/:id/reviews/:rid/edit', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const id = Number(req.params.id);
    const rid = Number(req.params.rid);
    try {
      const rating = req.body?.rating !== undefined ? Number(req.body.rating) : undefined;
      const body = typeof req.body?.body === 'string' ? req.body.body : undefined;
      repo.updateReview(rid, s.actor!, { rating, body });
      if (req.is('application/json') || req.headers.accept?.includes('application/json')) {
        return void res.json({ ok: true });
      }
      res.redirect(`${basePath}/product/${id}`);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/product/:id/reviews/:rid/delete', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const id = Number(req.params.id);
    const rid = Number(req.params.rid);
    const actor = repo.getUserById(s.actor!);
    try {
      repo.deleteReview(rid, s.actor!, normalizeShopRole(actor?.role) === 'admin');
      if (req.is('application/json') || req.headers.accept?.includes('application/json')) {
        return void res.json({ ok: true });
      }
      res.redirect(`${basePath}/product/${id}`);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  /* ------------------------------------------------------------------------ */
  /* 3. Authorized Image Uploads (SHP-038..042, TEN-017)                      */
  /* ------------------------------------------------------------------------ */
  router.post('/api/uploads', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    // SHP-040: Reject oversized Content-Length before reading/decoding full payload
    const declaredLen = Number(req.headers['content-length'] ?? 0);
    if (declaredLen > MAX_UPLOAD_BYTES * 2) {
      return void res.status(413).json({ error: 'Uploaded file exceeds maximum allowed size.' });
    }
    try {
      const filename = String(req.body?.filename ?? 'upload.png').slice(0, 120);
      const b64 = typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';
      const isPrivate = Boolean(req.body?.isPrivate);
      const data = Buffer.from(b64, 'base64');
      const stored = repo.storeUploadedImage(s.actor!, {
        originalFilename: filename,
        data,
        isPrivate,
      });
      res.status(201).json({
        id: stored.id,
        url: `${basePath}/uploads/${stored.id}`,
        contentType: stored.content_type,
        sizeBytes: stored.size_bytes,
        isPrivate: Boolean(stored.is_private),
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/uploads/:id', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = s.actor ? repo.getUserById(s.actor) : null;
    const isAdmin = normalizeShopRole(actor?.role) === 'admin';
    try {
      const file = repo.getUploadedFile(Number(req.params.id), s.actor, isAdmin);
      if (!file) return void res.status(404).json({ error: 'File not found.' });
      const buf = Buffer.from(file.content_base64, 'base64');
      res.setHeader('Content-Type', file.content_type);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${file.storage_key.replace(/"/g, '')}"`,
      );
      res.send(buf);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  /* ------------------------------------------------------------------------ */
  /* 4. Shopping Cart SSR (SHP-023, SHP-024, SHP-025)                         */
  /* ------------------------------------------------------------------------ */
  router.get('/cart', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const cart = repo.getCart(s.actor!);
    const err = typeof req.query.err === 'string' ? req.query.err : '';
    const msg = typeof req.query.msg === 'string' ? req.query.msg : '';

    const rowsHtml = cart.items.length
      ? cart.items
          .map(
            (it) => `<tr>
              <td><a href="${escHtml(basePath)}/product/${it.product_id}"><strong>${escHtml(it.name)}</strong></a><div style="font-size:0.78rem;color:var(--muted)">${escHtml(it.category)} · ${it.stock} in stock</div></td>
              <td>${fmtPrice(it.price)}</td>
              <td>
                <form method="post" action="${escHtml(basePath)}/cart/update" style="display:flex;gap:0.4rem;align-items:center;margin:0">
                  <input type="hidden" name="productId" value="${it.product_id}" />
                  <input type="number" name="qty" value="${it.qty}" min="0" max="${it.stock}" style="width:68px;padding:0.35rem;border:1px solid var(--border);border-radius:6px" />
                  <button class="btn btn-secondary" type="submit" style="padding:0.35rem 0.65rem">Update</button>
                </form>
              </td>
              <td><strong>${fmtPrice(it.subtotal)}</strong></td>
              <td>
                <form method="post" action="${escHtml(basePath)}/cart/remove" style="margin:0">
                  <input type="hidden" name="productId" value="${it.product_id}" />
                  <button class="btn btn-secondary" type="submit" style="padding:0.35rem 0.65rem">Remove</button>
                </form>
              </td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="5" style="color:var(--muted)">Your cart is empty. Browse the catalog to add items.</td></tr>';

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:0.75rem">
          <h2 style="margin:0">Shopping Cart (${cart.itemCount})</h2>
          <a class="btn btn-secondary" href="${escHtml(basePath)}/">Continue Shopping</a>
        </div>
        ${msg ? `<div class="alert alert-ok">${escHtml(msg)}</div>` : ''}
        ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
        <table class="table">
          <thead><tr><th>Item</th><th>Unit Price</th><th>Quantity</th><th>Subtotal</th><th>Action</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${
          cart.items.length
            ? `<div style="margin-top:1.25rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem">
                <div style="font-size:1.15rem">Estimated Total: <strong>${fmtPrice(cart.total)}</strong></div>
                <a class="btn" href="${escHtml(basePath)}/checkout">Proceed to Checkout →</a>
              </div>`
            : ''
        }
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'cart',
        actor: toSafeActor(actor),
        body,
      }),
    );
  });

  router.post('/cart/add', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const productId = Number(req.body?.productId);
    const qty = Math.max(1, Math.min(50, Math.trunc(Number(req.body?.qty ?? 1) || 1)));
    try {
      repo.addToCart(s.actor!, productId, qty);
      if (spec.id === 'ch01-checkout-workflow') {
        return void res.redirect(`${basePath}/checkout`);
      }
      res.redirect(`${basePath}/cart?msg=Added+to+cart`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Unable to add item to cart.';
      if (req.is('application/json') && !req.headers.accept?.includes('text/html')) {
        return void res.status(err instanceof RepoError ? err.status : 400).json({ error: msg });
      }
      res.redirect(`${basePath}/cart?err=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/cart/update', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const productId = Number(req.body?.productId);
    const qty = Math.trunc(Number(req.body?.qty ?? 0));
    try {
      repo.updateCartQty(s.actor!, productId, qty);
      res.redirect(`${basePath}/cart?msg=Cart+updated`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Unable to update cart.';
      res.redirect(`${basePath}/cart?err=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/cart/remove', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const productId = Number(req.body?.productId);
    repo.removeCartItem(s.actor!, productId);
    res.redirect(`${basePath}/cart?msg=Item+removed`);
  });

  /* ------------------------------------------------------------------------ */
  /* 5. Multi-Step Checkout Wizard (SHP-026..030)                             */
  /* ------------------------------------------------------------------------ */
  router.get('/checkout', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const cart = repo.getCart(s.actor!);
    const step = Math.max(1, Math.min(3, Number(req.query.step ?? s.checkoutStep ?? 1) || 1));
    const err = typeof req.query.err === 'string' ? req.query.err : '';
    const data = s.checkoutData ?? {};

    let discount = 0;
    let couponNote = '';
    if (data.couponCode && cart.total > 0) {
      try {
        const preview = repo.previewCoupon(data.couponCode, cart.total, s.actor!);
        discount = preview.discount;
        couponNote = `Coupon ${preview.code} applied (-${fmtPrice(discount)})`;
      } catch (e) {
        couponNote = e instanceof RepoError ? e.message : 'Invalid coupon';
      }
    }

    const stepsBar = `<div style="display:flex;gap:0.65rem;margin-bottom:1.1rem;flex-wrap:wrap">
      <a class="badge ${step === 1 ? 'badge-ok' : ''}" href="${escHtml(basePath)}/checkout?step=1">1. Shipping Address</a>
      <a class="badge ${step === 2 ? 'badge-ok' : ''}" href="${escHtml(basePath)}/checkout?step=2">2. Payment &amp; Coupon</a>
      <a class="badge ${step === 3 ? 'badge-ok' : ''}" href="${escHtml(basePath)}/checkout?step=3">3. Confirm Order</a>
    </div>`;

    let stepBody = '';
    if (cart.items.length === 0) {
      stepBody = `<p style="color:var(--muted)">Your cart is empty.</p><a class="btn" href="${escHtml(basePath)}/">Browse Catalog</a>`;
    } else if (step === 1) {
      stepBody = `<form method="post" action="${escHtml(basePath)}/checkout/step">
        <input type="hidden" name="currentStep" value="1" />
        <div class="form-row">
          <label for="addr">Shipping Address</label>
          <input id="addr" name="address" value="${escHtml(data.address ?? '')}" placeholder="123 Nguyen Trai, District 1, HCMC" required minlength="5" />
        </div>
        <button class="btn" type="submit">Continue to Payment →</button>
      </form>`;
    } else if (step === 2) {
      const pm = data.paymentMethod ?? 'cod';
      stepBody = `<form method="post" action="${escHtml(basePath)}/checkout/step">
        <input type="hidden" name="currentStep" value="2" />
        <div class="form-row">
          <label for="pm">Payment Method (Simulated)</label>
          <select id="pm" name="paymentMethod">
            <option value="cod"${pm === 'cod' ? ' selected' : ''}>Cash on Delivery (COD)</option>
            <option value="mock_card"${pm === 'mock_card' ? ' selected' : ''}>Simulated Card Payment</option>
            <option value="wallet"${pm === 'wallet' ? ' selected' : ''}>Store Wallet Balance</option>
          </select>
        </div>
        <div class="form-row">
          <label for="cp">Promo / Coupon Code (Optional)</label>
          <input id="cp" name="couponCode" value="${escHtml(data.couponCode ?? '')}" placeholder="e.g. SAVE10" />
        </div>
        <div style="display:flex;gap:0.65rem">
          <a class="btn btn-secondary" href="${escHtml(basePath)}/checkout?step=1">← Back</a>
          <button class="btn" type="submit">Review Order →</button>
        </div>
      </form>`;
    } else {
      stepBody = `<table class="table" style="margin-bottom:1rem">
        <tbody>
          <tr><th>Shipping Address</th><td>${escHtml(data.address || '(Not provided)')}</td></tr>
          <tr><th>Payment Method</th><td><code>${escHtml(data.paymentMethod || 'cod')}</code></td></tr>
          <tr><th>Subtotal</th><td>${fmtPrice(cart.total)}</td></tr>
          ${discount > 0 ? `<tr><th>Discount</th><td>-${fmtPrice(discount)} (${escHtml(couponNote)})</td></tr>` : ''}
          <tr><th>Final Total</th><td><strong>${fmtPrice(Math.max(0, cart.total - discount))}</strong></td></tr>
        </tbody>
      </table>
      <form method="post" action="${escHtml(basePath)}/checkout/complete" style="display:flex;gap:0.65rem;flex-wrap:wrap">
        <a class="btn btn-secondary" href="${escHtml(basePath)}/checkout?step=2">← Back</a>
        <button class="btn" type="submit">Place Order</button>
      </form>`;
    }

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'cart',
        actor: toSafeActor(actor),
        body: `<div class="panel"><h2>Checkout</h2>${stepsBar}${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}${stepBody}</div>`,
      }),
    );
  });

  router.post('/checkout/step', needTenant, needActor, (req, res) => {
    const { s } = req as LabReq;
    const currentStep = Number(req.body?.currentStep ?? 1);
    const nextData = { ...(s.checkoutData ?? {}) };
    if (currentStep === 1) {
      const address = String(req.body?.address ?? '').trim();
      if (address.length < 5) {
        return void res.redirect(`${basePath}/checkout?step=1&err=Address+is+too+short`);
      }
      nextData.address = address;
      setSess(res, { ...s, checkoutStep: 2, checkoutData: nextData });
      return void res.redirect(`${basePath}/checkout?step=2`);
    }
    if (currentStep === 2) {
      nextData.paymentMethod = String(req.body?.paymentMethod ?? 'cod').trim();
      nextData.couponCode = String(req.body?.couponCode ?? '').trim();
      setSess(res, { ...s, checkoutStep: 3, checkoutData: nextData });
      return void res.redirect(`${basePath}/checkout?step=3`);
    }
    res.redirect(`${basePath}/checkout?step=1`);
  });

  router.post('/checkout/complete', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const data = s.checkoutData ?? {};
    const address = String(req.body?.address ?? data.address ?? '').trim();
    const paymentMethod = String(req.body?.paymentMethod ?? data.paymentMethod ?? 'cod').trim();
    const couponCode = String(req.body?.couponCode ?? data.couponCode ?? '').trim() || undefined;
    try {
      const result = repo.checkoutOrder(s.actor!, { address, paymentMethod, couponCode });
      setSess(res, { ...s, checkoutStep: undefined, checkoutData: undefined });
      res.redirect(`${basePath}/orders/${result.orderId}`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Checkout failed.';
      res.redirect(`${basePath}/checkout?step=3&err=${encodeURIComponent(msg)}`);
    }
  });

  /* ------------------------------------------------------------------------ */
  /* 6. Account, Registration, Login, Profile & Password (SHP-013..018)       */
  /* ------------------------------------------------------------------------ */
  router.get('/register', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = s.actor ? repo.getUserById(s.actor) : null;
    const err = typeof req.query.err === 'string' ? req.query.err : '';
    const body = `<div class="panel" style="max-width:480px;margin:0 auto">
      <h2>Create Customer Account</h2>
      ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
      <form method="post" action="${escHtml(basePath)}/register">
        <div class="form-row"><label for="r-u">Username</label><input id="r-u" name="username" required minlength="3" /></div>
        <div class="form-row"><label for="r-d">Display Name</label><input id="r-d" name="display" required /></div>
        <div class="form-row"><label for="r-e">Email</label><input id="r-e" name="email" type="email" required /></div>
        <div class="form-row"><label for="r-p">Password</label><input id="r-p" name="password" type="password" required minlength="6" /></div>
        <button class="btn" type="submit" style="width:100%">Create Account</button>
      </form>
      <p style="margin-top:0.85rem;font-size:0.88rem;color:var(--muted)">Already registered? <a href="${escHtml(basePath)}/account">Sign in</a></p>
    </div>`;
    res
      .type('html')
      .send(ctx.renderLabPage(req, { activeNav: 'account', actor: toSafeActor(actor), body }));
  });

  router.post('/register', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      const created = repo.registerUser({
        username: String(req.body?.username ?? ''),
        password: String(req.body?.password ?? ''),
        display: String(req.body?.display ?? ''),
        email: String(req.body?.email ?? ''),
      });
      setSess(res, { ...s, actor: created.id });
      res.redirect(`${basePath}/account?msg=Account+created`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Registration failed.';
      res.redirect(`${basePath}/register?err=${encodeURIComponent(msg)}`);
    }
  });

  router.get('/account', needTenant, (req, res) => {
    const { db, repo, s } = req as LabReq;
    const actor = s.actor ? repo.getUserById(s.actor) : null;
    const msg = typeof req.query.msg === 'string' ? req.query.msg : '';
    const err = typeof req.query.err === 'string' ? req.query.err : '';
    const csrf = ctx.csrfTokenFor(s);
    const demoCreds = getDemoUserCredentials(db);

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
            <a class="btn btn-secondary" href="${escHtml(basePath)}/cart">View Cart</a>
            ${normalizeShopRole(actor.role) === 'admin' ? `<a class="btn btn-secondary" href="${escHtml(basePath)}/admin">Admin Console</a>` : ''}
            <form method="post" action="${escHtml(basePath)}/logout" style="margin:0"><button class="btn btn-secondary" type="submit">Sign Out</button></form>
          </div>
        </div>
        <div class="two-col">
          <div class="panel">
            <h2>Update Profile</h2>
            <form method="post" action="${escHtml(basePath)}/account/profile">
              <input type="hidden" name="_csrf" value="${escHtml(csrf)}" />
              <div class="form-row"><label for="prof-display">Display Name</label><input id="prof-display" name="display" value="${escHtml(actor.display)}" required /></div>
              <div class="form-row"><label for="prof-email">Email</label><input id="prof-email" name="email" type="email" value="${escHtml(actor.email)}" required /></div>
              <button class="btn" type="submit">Save Profile</button>
            </form>
          </div>
          <div class="panel">
            <h2>Change Password</h2>
            <form method="post" action="${escHtml(basePath)}/account/password">
              <input type="hidden" name="_csrf" value="${escHtml(csrf)}" />
              <div class="form-row"><label for="cur-pw">Current Password</label><input id="cur-pw" name="currentPassword" type="password" required /></div>
              <div class="form-row"><label for="new-pw">New Password</label><input id="new-pw" name="newPassword" type="password" required minlength="6" /></div>
              <button class="btn btn-secondary" type="submit">Update Password</button>
            </form>
          </div>
        </div>`
      : `
        <div class="panel" style="max-width:460px;margin:0 auto">
          <h2>Sign In to ${escHtml(theme.brand)}</h2>
          ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
          <p style="color:var(--muted);font-size:0.9rem">${spec.examOnly ? 'Exam candidate credentials:' : 'Demo credentials:'} <code>${escHtml(demoCreds.username)}</code> / <code>${escHtml(demoCreds.password)}</code></p>
          <form method="post" action="${escHtml(basePath)}/login">
            <div class="form-row">
              <label for="u">Username</label>
              <input id="u" name="username" value="${escHtml(demoCreds.username)}" placeholder="${escHtml(demoCreds.username)}" required />
            </div>
            <div class="form-row">
              <label for="p">Password</label>
              <input id="p" name="password" type="password" value="${escHtml(demoCreds.password)}" placeholder="${escHtml(demoCreds.password)}" required />
            </div>
            <button class="btn" type="submit" style="width:100%">Sign In</button>
          </form>
          <p style="margin-top:0.85rem;font-size:0.88rem;color:var(--muted)">New customer? <a href="${escHtml(basePath)}/register">Create an account</a></p>
        </div>`;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'account',
        actor: toSafeActor(actor),
        body,
      }),
    );
  });

  router.post('/account/profile', needTenant, needActor, ctx.requireCsrf, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      repo.updateUserProfile(s.actor!, {
        display: req.body?.display,
        email: req.body?.email,
      });
      res.redirect(`${basePath}/account?msg=Profile+updated`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Unable to update profile.';
      res.redirect(`${basePath}/account?err=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/account/password', needTenant, needActor, ctx.requireCsrf, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      repo.changeUserPassword(
        s.actor!,
        String(req.body?.currentPassword ?? ''),
        String(req.body?.newPassword ?? ''),
      );
      res.redirect(`${basePath}/account?msg=Password+changed`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Unable to change password.';
      res.redirect(`${basePath}/account?err=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/login', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    const { username, password } = req.body ?? {};
    try {
      const u = repo.authenticateUser(String(username ?? ''), String(password ?? ''));
      if (!u) return void res.redirect(`${basePath}/account?err=Invalid+username+or+password`);
      setSess(res, { ...s, actor: u.id });
      res.redirect(`${basePath}/account?msg=Signed+in+successfully`);
    } catch (err) {
      const msg = err instanceof RepoError ? err.message : 'Sign-in failed.';
      res.redirect(`${basePath}/account?err=${encodeURIComponent(msg)}`);
    }
  });

  router.post('/logout', needTenant, (req, res) => {
    const { s } = req as LabReq;
    setSess(res, { tenant: s.tenant });
    res.redirect(`${basePath}/account`);
  });

  /* ------------------------------------------------------------------------ */
  /* 7. Orders SSR (SHP-031, SHP-032, SHP-033, SHP-034)                       */
  /* ------------------------------------------------------------------------ */
  router.get('/orders', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const paged = repo.listOrdersForUser(s.actor!, { page, pageSize: 10 });

    const trs = paged.orders.length
      ? paged.orders
          .map(
            (o) => `<tr>
              <td><strong>#${o.order_number || o.id}</strong> <span style="color:var(--muted);font-size:0.8rem">(ID ${o.id})</span></td>
              <td>${fmtPrice(o.total)}</td>
              <td><span class="badge">${escHtml(o.status)}</span></td>
              <td><a href="${escHtml(basePath)}/orders/${o.id}">View receipt →</a></td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="4" style="color:var(--muted)">No orders placed yet.</td></tr>';

    const body = `
      <div class="panel">
        <h2>My Orders (${paged.total})</h2>
        <table class="table">
          <thead><tr><th>Order</th><th>Total</th><th>Status</th><th>Receipt</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>
      </div>`;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'orders',
        actor: toSafeActor(actor),
        body,
      }),
    );
  });

  router.get('/orders/:id', needTenant, needActor, (req, res) => {
    const { db, repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const id = Number(req.params.id);
    const isAdmin = normalizeShopRole(actor?.role) === 'admin';

    let orderDetail =
      spec.id === 'ch01-orders-idor'
        ? // VULN(ch01-orders-idor): intentional missing ownership check on order receipt lookup.
          repo.getOrderDetail(id, s.actor!, { isAdmin: true })
        : repo.getOrderDetail(id, s.actor!, { isAdmin });

    // Preserve legacy direct lookup fallback for seeded rows in ch01-orders-idor
    if (!orderDetail && spec.id === 'ch01-orders-idor') {
      const raw = db
        .prepare(
          'SELECT o.id, o.user_id, o.total, o.status, o.note_kind, o.note, u.display AS customer FROM orders o JOIN users u ON u.id = o.user_id WHERE o.tenant_id = ? AND o.id = ?',
        )
        .get(s.tenant, id) as
        | {
            id: number;
            user_id: number;
            total: number;
            status: string;
            note_kind: string | null;
            note: string | null;
            customer: string;
          }
        | undefined;
      if (raw) {
        orderDetail = {
          order: {
            ...raw,
            order_number: raw.id,
            shipping_address: '',
            payment_method: 'cod',
            coupon_code: '',
            discount_applied: 0,
            created_at: 0,
          },
          items: [],
          history: [],
        };
      }
    }

    if (!orderDetail) return void res.status(404).send('Order not found');
    const o = orderDetail.order;
    const note = o.note_kind === 'flag' ? flagFor(secret, s.tenant) : (o.note ?? '');
    const canCancel =
      (o.user_id === s.actor || isAdmin) &&
      (ORDER_TRANSITIONS[o.status] ?? []).includes('cancelled');

    const itemsRows = orderDetail.items.length
      ? `<table class="table" style="margin-top:1rem">
          <thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Subtotal</th></tr></thead>
          <tbody>${orderDetail.items.map((it) => `<tr><td>${escHtml(it.name)}</td><td>${it.qty}</td><td>${fmtPrice(it.unit_price)}</td><td>${fmtPrice(it.qty * it.unit_price)}</td></tr>`).join('')}</tbody>
        </table>`
      : '';

    const historyHtml = orderDetail.history.length
      ? `<div style="margin-top:1rem"><h3>Status History</h3><ul>${orderDetail.history
          .map(
            (h) =>
              `<li><code>${escHtml(h.from_status || 'created')}</code> → <code>${escHtml(h.to_status)}</code> (${escHtml(new Date(h.changed_at).toISOString())})</li>`,
          )
          .join('')}</ul></div>`
      : '';

    const body = `
      <p><a href="${escHtml(basePath)}/orders">← Back to orders</a></p>
      <div class="panel">
        <h2>Order Receipt #${o.order_number || o.id}</h2>
        <table class="table">
          <tbody>
            <tr><th>Customer</th><td>${escHtml(o.customer)}</td></tr>
            <tr><th>Total</th><td><strong>${fmtPrice(o.total)}</strong></td></tr>
            <tr><th>Status</th><td><span class="badge">${escHtml(o.status)}</span></td></tr>
            ${o.shipping_address ? `<tr><th>Shipping Address</th><td>${escHtml(o.shipping_address)}</td></tr>` : ''}
            ${o.coupon_code ? `<tr><th>Coupon</th><td><code>${escHtml(o.coupon_code)}</code> (-${fmtPrice(o.discount_applied)})</td></tr>` : ''}
            <tr><th>Delivery Note</th><td>${o.note_kind === 'flag' ? `<span class="badge-flag">${escHtml(note)}</span>` : escHtml(note)}</td></tr>
          </tbody>
        </table>
        ${itemsRows}
        ${historyHtml}
        ${
          canCancel
            ? `<form method="post" action="${escHtml(basePath)}/orders/${o.id}/cancel" style="margin-top:1rem">
                <button class="btn btn-secondary" type="submit">Cancel Order</button>
              </form>`
            : ''
        }
      </div>`;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'orders',
        actor: toSafeActor(actor),
        body,
      }),
    );
  });

  router.post('/orders/:id/cancel', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const isAdmin = normalizeShopRole(actor?.role) === 'admin';
    try {
      repo.cancelOrder(Number(req.params.id), s.actor!, { isAdmin });
      res.redirect(`${basePath}/orders/${Number(req.params.id)}`);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  /* ------------------------------------------------------------------------ */
  /* 8. Admin Area (SHP-043..048)                                             */
  /* ------------------------------------------------------------------------ */
  const requireAdmin = ctx.requireRole('admin');

  router.get('/admin', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const products = repo.listProducts({ includeHidden: true, pageSize: 48 }).items;
    const orders = repo.listAllOrders({ limit: 50 });
    const users = repo.listUsers();
    const coupons = repo.listCoupons();
    const revenue = repo.getDailyRevenueReport();
    const csrf = ctx.csrfTokenFor(s);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem">
          <div>
            <h2 style="margin:0">Store Administration</h2>
            <p style="margin:0.2rem 0 0;color:var(--muted);font-size:0.88rem">Total Orders: ${revenue.totalOrders} · Total Revenue: <strong>${fmtPrice(revenue.totalRevenue)}</strong></p>
          </div>
          <a class="btn btn-secondary" href="${escHtml(basePath)}/admin/revenue.csv">Export Revenue CSV</a>
        </div>
      </div>
      <div class="panel">
        <h2>Products (${products.length})</h2>
        <table class="table">
          <thead><tr><th>ID</th><th>Name</th><th>Price</th><th>Stock</th><th>Status</th></tr></thead>
          <tbody>${products.map((p) => `<tr><td>#${p.id}</td><td>${escHtml(p.name)}</td><td>${fmtPrice(p.price)}</td><td>${p.stock}</td><td>${p.released ? 'Visible' : 'Hidden'}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="panel">
        <h2>Recent Orders (${orders.length})</h2>
        <table class="table">
          <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>${orders.map((o) => `<tr><td>#${o.order_number || o.id}</td><td>${escHtml(o.customer)}</td><td>${fmtPrice(o.total)}</td><td><span class="badge">${escHtml(o.status)}</span></td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="two-col">
        <div class="panel">
          <h2>Users (${users.length})</h2>
          <table class="table">
            <thead><tr><th>Username</th><th>Role</th><th>Locked</th></tr></thead>
            <tbody>${users.map((u) => `<tr><td><code>${escHtml(u.username)}</code></td><td>${escHtml(u.role)}</td><td>${u.locked ? 'Yes' : 'No'}</td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="panel">
          <h2>Coupons (${coupons.length})</h2>
          <form method="post" action="${escHtml(basePath)}/admin/coupons" style="margin-bottom:0.85rem">
            <input type="hidden" name="_csrf" value="${escHtml(csrf)}" />
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
              <input name="code" placeholder="CODE20" required style="padding:0.4rem;border:1px solid var(--border);border-radius:6px" />
              <input name="discountPercent" type="number" min="1" max="100" value="10" style="width:72px;padding:0.4rem;border:1px solid var(--border);border-radius:6px" />
              <button class="btn" type="submit">Create Coupon</button>
            </div>
          </form>
          <table class="table">
            <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Active</th></tr></thead>
            <tbody>${coupons.map((c) => `<tr><td><code>${escHtml(c.code)}</code></td><td>${c.discount ? `${c.discount}%` : fmtPrice(c.discount_amount)}</td><td>${c.used_count}</td><td>${c.active ? 'Yes' : 'No'}</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </div>`;

    res
      .type('html')
      .send(ctx.renderLabPage(req, { activeNav: 'admin', actor: toSafeActor(actor), body }));
  });

  router.get('/admin/revenue.csv', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    const rep = repo.getDailyRevenueReport();
    const lines = [
      'day,order_count,revenue_cents',
      ...rep.byDay.map((d) => `${d.day},${d.orderCount},${d.revenue}`),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="revenue-report.csv"');
    res.send(lines.join('\n'));
  });

  router.post(
    '/admin/coupons',
    needTenant,
    needActor,
    requireAdmin,
    ctx.requireCsrf,
    (req, res) => {
      const { repo } = req as LabReq;
      try {
        const created = repo.createCoupon({
          code: String(req.body?.code ?? ''),
          discountPercent: Number(req.body?.discountPercent ?? 0) || 0,
          discountAmount: Number(req.body?.discountAmount ?? 0) || 0,
          singleUse: req.body?.singleUse !== 'false' && req.body?.singleUse !== false,
        });
        if (req.is('application/json') || req.headers.accept?.includes('application/json')) {
          return void res.status(201).json(created);
        }
        res.redirect(`${basePath}/admin`);
      } catch (err) {
        handleApiError(res, err);
      }
    },
  );

  router.post('/api/admin/products', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    try {
      res.status(201).json(
        repo.createProduct({
          name: String(req.body?.name ?? ''),
          category: typeof req.body?.category === 'string' ? req.body.category : undefined,
          price: Number(req.body?.price),
          stock: req.body?.stock !== undefined ? Number(req.body.stock) : undefined,
          description: typeof req.body?.description === 'string' ? req.body.description : undefined,
          sku: typeof req.body?.sku === 'string' ? req.body.sku : undefined,
          released: req.body?.released !== false,
        }),
      );
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/api/admin/products/:id', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    try {
      res.json(
        repo.updateProduct(Number(req.params.id), {
          name: typeof req.body?.name === 'string' ? req.body.name : undefined,
          category: typeof req.body?.category === 'string' ? req.body.category : undefined,
          price: req.body?.price !== undefined ? Number(req.body.price) : undefined,
          stock: req.body?.stock !== undefined ? Number(req.body.stock) : undefined,
          description: typeof req.body?.description === 'string' ? req.body.description : undefined,
          released: typeof req.body?.released === 'boolean' ? req.body.released : undefined,
        }),
      );
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/api/admin/orders', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json({ orders: repo.listAllOrders({ status }) });
  });

  router.post('/api/admin/orders/:id/status', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    try {
      res.json(repo.transitionOrderStatus(Number(req.params.id), String(req.body?.status ?? '')));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/api/admin/users', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    res.json({ users: repo.listUsers() });
  });

  router.patch('/api/admin/users/:id', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    try {
      res.json(
        repo.adminUpdateUser(Number(req.params.id), {
          role: typeof req.body?.role === 'string' ? req.body.role : undefined,
          locked: typeof req.body?.locked === 'boolean' ? req.body.locked : undefined,
        }),
      );
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/admin/coupons', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    try {
      res.status(201).json(
        repo.createCoupon({
          code: String(req.body?.code ?? ''),
          discountPercent: Number(req.body?.discountPercent ?? 0) || 0,
          discountAmount: Number(req.body?.discountAmount ?? 0) || 0,
          singleUse: req.body?.singleUse !== false,
        }),
      );
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/api/admin/coupons/:code', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    try {
      res.json(
        repo.updateCoupon(String(req.params.code), {
          discountPercent:
            req.body?.discountPercent !== undefined ? Number(req.body.discountPercent) : undefined,
          discountAmount:
            req.body?.discountAmount !== undefined ? Number(req.body.discountAmount) : undefined,
          singleUse: typeof req.body?.singleUse === 'boolean' ? req.body.singleUse : undefined,
          active: typeof req.body?.active === 'boolean' ? req.body.active : undefined,
        }),
      );
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/api/admin/revenue', needTenant, needActor, requireAdmin, (req, res) => {
    const { repo } = req as LabReq;
    res.json(repo.getDailyRevenueReport());
  });

  /* ------------------------------------------------------------------------ */
  /* 9. Standard JSON REST APIs (SHP-049..052, backwards-compatible!)         */
  /* ------------------------------------------------------------------------ */
  router.post('/api/register', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      const created = repo.registerUser({
        username: String(req.body?.username ?? ''),
        password: String(req.body?.password ?? ''),
        display: typeof req.body?.display === 'string' ? req.body.display : undefined,
        email: typeof req.body?.email === 'string' ? req.body.email : undefined,
      });
      setSess(res, { ...s, actor: created.id });
      res.status(201).json({
        id: created.id,
        username: created.username,
        display: created.display,
        email: created.email,
        role: created.role,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/login', needTenant, (req, res) => {
    const { repo, s } = req as LabReq;
    const { username, password } = req.body ?? {};
    try {
      const u = repo.authenticateUser(String(username ?? ''), String(password ?? ''));
      if (!u) return void res.status(401).json({ error: 'Invalid credentials' });
      setSess(res, { ...s, actor: u.id });
      res.json({ id: u.id, username: u.username, role: u.role });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/logout', needTenant, (req, res) => {
    const { s } = req as LabReq;
    setSess(res, { tenant: s.tenant });
    res.json({ ok: true });
  });

  router.get('/api/products', needTenant, (req, res) => {
    const { repo } = req as LabReq;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const minPrice = parseOptionalCents(req.query.minPrice);
    const maxPrice = parseOptionalCents(req.query.maxPrice);
    const sort =
      typeof req.query.sort === 'string' &&
      ['newest', 'price_asc', 'price_desc', 'rating', 'id'].includes(req.query.sort)
        ? (req.query.sort as 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'id')
        : 'id';
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 12;
    res.json(repo.listProducts({ category, q, minPrice, maxPrice, sort, page, pageSize }));
  });

  router.get('/api/products/:id', needTenant, (req, res) => {
    const { repo } = req as LabReq;
    const prod = repo.getProductById(Number(req.params.id));
    if (!prod) return void res.status(404).json({ error: 'Product not found' });
    const reviews = repo.listProductReviews(prod.id);
    res.json({ ...prod, reviews: reviews.reviews, averageRating: reviews.average });
  });

  router.get('/api/cart', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    res.json(repo.getCart(s.actor!));
  });

  router.post('/api/cart/items', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      res
        .status(201)
        .json(repo.addToCart(s.actor!, Number(req.body?.productId), Number(req.body?.qty ?? 1)));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/api/cart/items/:productId', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      res.json(repo.updateCartQty(s.actor!, Number(req.params.productId), Number(req.body?.qty)));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete('/api/cart/items/:productId', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    res.json(repo.removeCartItem(s.actor!, Number(req.params.productId)));
  });

  router.get('/api/orders', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const paged = repo.listOrdersForUser(s.actor!, {
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 50,
    });
    if (req.query.paged === '1') {
      return void res.json(paged);
    }
    // Preserve exact backwards-compatible array format for existing ch01-orders-idor tests!
    res.json(
      paged.orders
        .slice()
        .sort((a, b) => a.id - b.id)
        .map((o) => ({ id: o.id, total: o.total, status: o.status })),
    );
  });

  router.post('/api/orders', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      const order = repo.checkoutOrder(s.actor!, {
        address: String(req.body?.address ?? ''),
        paymentMethod: String(req.body?.paymentMethod ?? 'cod'),
        couponCode: typeof req.body?.couponCode === 'string' ? req.body.couponCode : undefined,
      });
      res.status(201).json(order);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/api/orders/:id', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const isAdmin = normalizeShopRole(actor?.role) === 'admin';
    const detail =
      spec.id === 'ch01-orders-idor'
        ? // VULN(ch01-orders-idor): checks order existence without verifying ownership.
          repo.getOrderDetail(Number(req.params.id), s.actor!, { isAdmin: true })
        : repo.getOrderDetail(Number(req.params.id), s.actor!, { isAdmin });
    if (!detail) return void res.status(404).json({ error: 'Order not found' });
    const o = detail.order;
    const note = o.note_kind === 'flag' ? flagFor(secret, s.tenant) : o.note;
    res.json({
      id: o.id,
      orderNumber: o.order_number,
      customer: o.customer,
      total: o.total,
      status: o.status,
      note,
      items: detail.items,
      history: detail.history,
    });
  });

  router.post('/api/orders/:id/cancel', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const actor = repo.getUserById(s.actor!);
    const isAdmin = normalizeShopRole(actor?.role) === 'admin';
    try {
      res.json(repo.cancelOrder(Number(req.params.id), s.actor!, { isAdmin }));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  /** SHP-052: Profile REST API with strict field allowlist (mass-assignment hardened). */
  router.get('/api/profile', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    const u = repo.getUserById(s.actor!);
    if (!u) return void res.status(404).json({ error: 'User not found' });
    res.json({
      id: u.id,
      username: u.username,
      display: u.display,
      email: u.email,
      role: u.role,
      balance: u.balance,
    });
  });

  router.patch('/api/profile', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      const updated = repo.updateUserProfile(
        s.actor!,
        (req.body ?? {}) as Record<string, unknown>,
        { rejectUnknownFields: true },
      );
      res.json({
        id: updated.id,
        username: updated.username,
        display: updated.display,
        email: updated.email,
        role: updated.role,
        balance: updated.balance,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/coupons/preview', needTenant, needActor, (req, res) => {
    const { repo, s } = req as LabReq;
    try {
      const cart = repo.getCart(s.actor!);
      const subtotal = req.body?.subtotal !== undefined ? Number(req.body.subtotal) : cart.total;
      res.json(repo.previewCoupon(String(req.body?.code ?? ''), subtotal, s.actor!));
    } catch (err) {
      handleApiError(res, err);
    }
  });

  /* ------------------------------------------------------------------------ */
  /* 10. GraphQL API (SHP-053, SHP-054, SHP-055, TEN-041)                     */
  /* ------------------------------------------------------------------------ */
  router.post('/api/graphql', needTenant, (req: Request, res: Response) => {
    const { repo, s } = req as LabReq;
    const actor = s.actor ? repo.getUserById(s.actor) : null;
    const query = typeof req.body?.query === 'string' ? req.body.query : '';
    const variables =
      req.body?.variables && typeof req.body.variables === 'object'
        ? (req.body.variables as Record<string, unknown>)
        : {};
    const result = repo.executeGraphQL(query, variables, actor, { allowIntrospection: false });
    const hasIntrospectionErr = result.errors?.some((e) =>
      e.message.toLowerCase().includes('introspection'),
    );
    res.status(hasIntrospectionErr ? 400 : 200).json(result);
  });

  router.post('/api/reset', needTenant, (req, res) => {
    const { s } = req as LabReq;
    tenants.reset(s.tenant);
    setSess(res, { tenant: s.tenant });
    res.json({ ok: true });
  });
}
