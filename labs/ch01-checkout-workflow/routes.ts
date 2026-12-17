import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { escHtml, fmtPrice, renderPage } from '../../apps/lab-shop/ui.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  // VULN(ch01-checkout-workflow): /checkout/confirm does not verify that payment authorization step completed.
  const extraNav = [{ href: `${ctx.basePath}/checkout`, label: 'Checkout', key: 'checkout' }];

  router.get('/checkout', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const items = db
      .prepare(
        'SELECT c.id, p.name, c.qty, c.unit_price FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?',
      )
      .all(s.actor) as { id: number; name: string; qty: number; unit_price: number }[];
    const total = items.reduce((sum, i) => sum + i.qty * i.unit_price, 0);
    const err = typeof req.query.err === 'string' ? req.query.err : '';

    const rows = items.length
      ? items
          .map(
            (i) =>
              `<tr><td>${escHtml(i.name)}</td><td>${i.qty}</td><td>${fmtPrice(i.unit_price)}</td><td>${fmtPrice(i.qty * i.unit_price)}</td></tr>`,
          )
          .join('')
      : '<tr><td colspan="4" style="color:var(--muted)">Your bag is empty. Add the Tailored Belgian Linen Coat from the storefront.</td></tr>';

    const body = `
      <div class="panel">
        <h2>Step 1 of 2 — Shopping Bag &amp; Payment Check</h2>
        ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}
        <p style="color:var(--muted)">Available store credit: <strong>${fmtPrice(actor?.balance ?? 0)}</strong></p>
        <table class="table" style="margin-bottom:1.1rem">
          <thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Subtotal</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="font-size:1.1rem"><strong>Total: ${fmtPrice(total)}</strong></p>
        <form method="post" action="${escHtml(ctx.basePath)}/checkout/pay">
          <button class="btn" type="submit" ${items.length === 0 ? 'disabled' : ''}>Authorize Store Credit → Step 2</button>
        </form>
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
        activeNav: 'checkout',
        extraNav,
        body,
      }),
    );
  });

  router.post('/checkout/pay', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const items = db
      .prepare('SELECT qty, unit_price FROM cart_items WHERE user_id = ?')
      .all(s.actor) as { qty: number; unit_price: number }[];
    const total = items.reduce((sum, i) => sum + i.qty * i.unit_price, 0);
    if (!actor || total <= 0) return void res.redirect(`${ctx.basePath}/checkout?err=Bag+is+empty`);
    if (actor.balance < total) {
      return void res.redirect(
        `${ctx.basePath}/checkout?err=Insufficient+store+credit+for+this+order`,
      );
    }
    db.prepare('UPDATE users SET balance = balance - ? WHERE id = ?').run(total, actor.id);
    ctx.setSess(res, { ...s, checkoutStep: 2 });
    res.redirect(`${ctx.basePath}/checkout/confirm`);
  });

  // Step 2 handler omits verifying that Step 1 payment authorization completed.
  router.get('/checkout/confirm', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    const items = db
      .prepare(
        'SELECT c.product_id, p.name, c.qty, c.unit_price FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.user_id = ?',
      )
      .all(s.actor) as { product_id: number; name: string; qty: number; unit_price: number }[];

    const hasPremiumCoat = items.some((i) => i.product_id === 1);
    const skippedPayment = s.checkoutStep !== 2;
    const flag = hasPremiumCoat && skippedPayment ? flagFor(ctx.secret, s.tenant) : null;

    if (items.length > 0) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(s.actor);
    }

    const body = `
      ${
        flag
          ? `<div class="alert alert-ok"><strong>Order Confirmed Without Step 1 Payment Check!</strong><div style="margin-top:0.5rem"><span class="badge-flag">${escHtml(flag)}</span></div></div>`
          : `<div class="panel"><h2>Order Confirmation</h2><p>Your confirmation page loaded. Add the flagship item (Tailored Belgian Linen Coat) to your bag and observe how Step 2 behaves without Step 1 completion.</p><a class="btn" href="${escHtml(ctx.basePath)}/">Return to Store</a></div>`
      }
    `;

    res.type('html').send(
      renderPage({
        basePath: ctx.basePath,
        labId: ctx.spec.id,
        labTitle: ctx.spec.title,
        topicLabel: 'Business Logic',
        theme: ctx.theme,
        actor,
        activeNav: 'checkout',
        extraNav,
        body,
      }),
    );
  });

  return { extraNav, topicLabel: 'Business Logic' };
}
