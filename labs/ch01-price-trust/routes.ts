import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { getWalletState } from '../../apps/lab-shop/modules/wallet.ts';
import { escHtml, fmtPrice } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  // Replace raw JSON `/api/wallet` nav link with rendered HTML `/wallet` page while keeping `GET /api/wallet` intact.
  ctx.extraNav = ctx.extraNav.map((item) =>
    item.key === 'wallet' ? { ...item, href: `${ctx.basePath}/wallet` } : item,
  );

  const extraNav = [
    {
      href: `${ctx.basePath}/express-checkout`,
      label: 'Express Checkout',
      key: 'express-checkout',
    },
  ];

  router.get('/wallet', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const wallet = getWalletState(db, s.actor!);
    const recentOrders = db
      .prepare(
        'SELECT id, total, status, note, created_at FROM orders WHERE tenant_id = ? AND user_id = ? ORDER BY id DESC LIMIT 10',
      )
      .all(s.tenant, s.actor) as {
      id: number;
      total: number;
      status: string;
      note: string;
      created_at: number;
    }[];

    const ledgerRows =
      wallet.transactions.length > 0
        ? wallet.transactions
            .slice(0, 15)
            .map(
              (tx) => `
                <tr>
                  <td><span class="badge">${escHtml(tx.kind)}</span></td>
                  <td><strong>${fmtPrice(tx.amount)}</strong></td>
                  <td>${fmtPrice(tx.balance_after)}</td>
                  <td>${escHtml(tx.note || 'Wallet transaction')}</td>
                </tr>`,
            )
            .join('')
        : recentOrders.length > 0
          ? recentOrders
              .map(
                (o) => `
                  <tr>
                    <td><span class="badge">order #${o.id}</span></td>
                    <td><strong>-${fmtPrice(o.total)}</strong></td>
                    <td><span class="badge badge-ok">${escHtml(o.status)}</span></td>
                    <td>${escHtml(o.note || 'Store credit purchase')}</td>
                  </tr>`,
              )
              .join('')
          : '<tr><td colspan="4" style="color:var(--muted)">No recent wallet ledger activity yet.</td></tr>';

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.35rem">MiniMart Store Wallet</h2>
            <p style="margin:0;color:var(--muted)">Signed in as <strong>${escHtml(actor?.display ?? '')}</strong> (<code>${escHtml(actor?.username ?? '')}</code>)</p>
          </div>
          <div style="text-align:right">
            <div style="font-size:0.78rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.05em">Available Store Credit</div>
            <div class="price" style="font-size:1.55rem">${fmtPrice(actor?.balance ?? 0)}</div>
          </div>
        </div>
        <div style="margin-top:1rem;display:flex;gap:0.65rem;flex-wrap:wrap">
          <a class="btn" href="${escHtml(ctx.basePath)}/">Browse Shop</a>
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/cart">View Cart</a>
          <a class="btn btn-secondary" href="${escHtml(ctx.basePath)}/express-checkout">Express Checkout</a>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-top:0">Recent Wallet Ledger</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Amount</th>
              <th>Balance / Status</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>${ledgerRows}</tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'wallet',
        topicLabel: 'Business Logic',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  router.get('/express-checkout', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const products = db
      .prepare(
        'SELECT id, name, category, price, sku FROM products WHERE tenant_id = ? ORDER BY id ASC',
      )
      .all(s.tenant) as {
      id: number;
      name: string;
      category: string;
      price: number;
      sku: string;
    }[];
    const flagship = products.find((p) => p.id === 1) ?? products[0];
    const err = typeof req.query.err === 'string' ? req.query.err : '';

    const catalogRows = products
      .map(
        (p) => `
          <tr>
            <td><strong>${escHtml(p.name)}</strong> <span style="color:var(--muted)">(${escHtml(p.sku)})</span></td>
            <td>${escHtml(p.category)}</td>
            <td>${fmtPrice(p.price)}</td>
            <td>
              <form method="post" action="${escHtml(ctx.basePath)}/express-checkout/confirm" style="display:inline-flex;gap:0.4rem;align-items:center">
                <input type="hidden" name="productId" value="${p.id}" />
                <input type="hidden" name="qty" value="1" />
                <input type="hidden" name="unitPrice" value="${p.price}" />
                <button class="btn" type="submit">Buy Now</button>
              </form>
            </td>
          </tr>`,
      )
      .join('');

    const body = `
      <div class="panel">
        <h2>MiniMart Express Checkout</h2>
        ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
        <p style="color:var(--muted)">Available store credit: <strong>${fmtPrice(actor?.balance ?? 0)}</strong></p>
        ${
          flagship
            ? `<p>Flagship item: <strong>${escHtml(flagship.name)}</strong> — listed at <strong>${fmtPrice(flagship.price)}</strong>.</p>`
            : ''
        }
        <table class="table">
          <thead><tr><th>Product</th><th>Category</th><th>Unit Price</th><th>Action</th></tr></thead>
          <tbody>${catalogRows}</tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'express-checkout',
        topicLabel: 'Business Logic',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch01-price-trust): /express-checkout/confirm trusts client-submitted unitPrice instead of reading authoritative catalog pricing from the database.
  router.post('/express-checkout/confirm', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const wantsJson = Boolean(
      req.headers.accept?.includes('application/json') || req.is('application/json'),
    );
    const productId = Number(req.body?.productId);
    const qty = Number(req.body?.qty ?? 1);

    if (
      !actor ||
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !Number.isInteger(qty) ||
      qty < 1 ||
      qty > 10
    ) {
      return wantsJson
        ? void res.status(400).json({ error: 'Invalid product or quantity.' })
        : void res.redirect(`${ctx.basePath}/express-checkout?err=Invalid+product+or+quantity`);
    }

    const prod = db
      .prepare('SELECT id, name, price FROM products WHERE tenant_id = ? AND id = ?')
      .get(s.tenant, productId) as { id: number; name: string; price: number } | undefined;
    if (!prod) {
      return wantsJson
        ? void res.status(404).json({ error: 'Product not found.' })
        : void res.redirect(`${ctx.basePath}/express-checkout?err=Product+not+found`);
    }

    const rawUnitPrice = req.body?.unitPrice;
    const submittedPrice =
      rawUnitPrice === undefined || rawUnitPrice === null || rawUnitPrice === ''
        ? prod.price
        : Number(rawUnitPrice);

    if (!Number.isInteger(submittedPrice) || submittedPrice < 1) {
      return wantsJson
        ? void res.status(400).json({ error: 'Unit price must be a positive integer in cents.' })
        : void res.redirect(`${ctx.basePath}/express-checkout?err=Unit+price+must+be+positive`);
    }

    const total = qty * submittedPrice;
    if (actor.balance < total) {
      return wantsJson
        ? void res.status(400).json({
            error: 'Insufficient store credit for this purchase.',
            balance: actor.balance,
            required: total,
          })
        : void res.redirect(
            `${ctx.basePath}/express-checkout?err=Insufficient+store+credit+for+this+order`,
          );
    }

    // Keep balance and order ledger consistent inside a transaction so resets always restore clean state.
    const orderId = db.transaction(() => {
      db.prepare('UPDATE users SET balance = balance - ? WHERE tenant_id = ? AND id = ?').run(
        total,
        s.tenant,
        actor.id,
      );
      const info = db
        .prepare(
          'INSERT INTO orders(tenant_id, user_id, total, status, note_kind, note, payment_method, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .run(
          s.tenant,
          actor.id,
          total,
          'paid',
          'text',
          `Express Checkout: ${qty}x ${prod.name}`,
          'wallet',
          Date.now(),
        );
      return Number(info.lastInsertRowid);
    })();

    const priceTampered = prod.id === 1 && submittedPrice < prod.price;
    const flag = priceTampered ? flagFor(ctx.secret, s.tenant) : null;
    const updatedActor = ctx.loadActor(db, s.actor);

    if (wantsJson) {
      return void res.json({
        ok: true,
        orderId,
        product: prod.name,
        charged: total,
        remainingBalance: updatedActor?.balance ?? 0,
        ...(flag ? { flag } : {}),
      });
    }

    const body = `
      ${
        flag
          ? `<div class="alert alert-ok"><strong>Flagship Order Confirmed With Client-Supplied Price!</strong><div style="margin-top:0.5rem"><span class="badge-flag">${escHtml(flag)}</span></div></div>`
          : `<div class="alert alert-ok"><strong>Order #${orderId} Confirmed</strong> — Charged ${fmtPrice(total)} for ${escHtml(prod.name)}.</div>`
      }
      <div class="panel">
        <h2>Receipt Summary</h2>
        <p>Item: <strong>${escHtml(prod.name)}</strong> (qty ${qty})</p>
        <p>Charged: <strong>${fmtPrice(total)}</strong> · Remaining credit: <strong>${fmtPrice(updatedActor?.balance ?? 0)}</strong></p>
        <a class="btn" href="${escHtml(ctx.basePath)}/express-checkout">Back to Express Checkout</a>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'express-checkout',
        topicLabel: 'Business Logic',
        actor: updatedActor,
        db,
        session: s,
        body,
      }),
    );
  });

  return { extraNav, topicLabel: 'Business Logic' };
}
