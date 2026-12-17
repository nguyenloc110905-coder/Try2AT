import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml, fmtPrice, renderPage } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    {
      href: `${ctx.basePath}/express-checkout`,
      label: 'Express Checkout',
      key: 'express-checkout',
    },
  ];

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
      renderPage({
        basePath: ctx.basePath,
        labId: ctx.spec.id,
        labTitle: ctx.spec.title,
        topicLabel: 'Business Logic',
        theme: ctx.theme,
        actor,
        activeNav: 'express-checkout',
        extraNav,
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
      renderPage({
        basePath: ctx.basePath,
        labId: ctx.spec.id,
        labTitle: ctx.spec.title,
        topicLabel: 'Business Logic',
        theme: ctx.theme,
        actor: updatedActor,
        activeNav: 'express-checkout',
        extraNav,
        body,
      }),
    );
  });

  return { extraNav, topicLabel: 'Business Logic' };
}
