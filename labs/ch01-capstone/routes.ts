import type { Router } from 'express';
import { derive, flagFor, safeEqual } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import type { Db } from '../../apps/lab-shop/tenant.ts';
import { escHtml, fmtPrice } from '../../apps/lab-shop/ui.ts';

const TOTAL_STEPS = 3;

function deriveCapstoneValues(secret: string, tenant: string) {
  const opsSlug = derive(secret, 'cap1-ops-path', tenant).slice(0, 6);
  const auditRef = derive(secret, 'cap1-step1-audit', tenant).slice(0, 16);
  const releaseVoucher = derive(secret, 'cap1-step2-voucher', tenant).slice(0, 16);
  return {
    opsPath: `/internal-catalog-${opsSlug}`,
    auditRef,
    releaseVoucher,
  };
}

function readMeta(db: Db, key: string): string | null {
  const row = db.prepare('SELECT value FROM lab_meta WHERE key = ?').get(key) as
    { value: string } | undefined;
  return row?.value ?? null;
}

function writeMeta(db: Db, key: string, value: string): void {
  db.prepare(
    `INSERT INTO lab_meta(key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value, Date.now());
}

export default function registerRoutes(router: Router, ctx: LabContext) {
  const extraNav = [
    { href: `${ctx.basePath}/fulfillment`, label: 'Fulfillment', key: 'fulfillment' },
    { href: `${ctx.basePath}/settlement`, label: 'Settlement', key: 'settlement' },
  ];

  // Attach tenant-derived internal manifest header on authenticated responses (zero global static paths).
  router.use((req, res, next) => {
    const s = ctx.getSess(req);
    if (s?.tenant) {
      const derived = deriveCapstoneValues(ctx.secret, s.tenant);
      res.setHeader('X-Ops-Manifest', derived.opsPath);
    }
    next();
  });

  // Robots manifest scoped per tenant session.
  router.get('/robots.txt', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const derived = deriveCapstoneValues(ctx.secret, s.tenant);
    res.type('text/plain').send(`User-agent: *\nDisallow: ${derived.opsPath}\n`);
  });

  // Step 1: Unguarded tenant-specific internal catalog diagnostics route.
  // VULN(ch01-capstone): step 1 omits server-side admin role verification on the internal catalog manifest route.
  router.get('/internal-catalog-:slug', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const derived = deriveCapstoneValues(ctx.secret, s.tenant);
    const expectedPath = derived.opsPath;
    if (!safeEqual(`/internal-catalog-${String(req.params.slug ?? '')}`, expectedPath)) {
      return void res.status(404).json({ error: 'Catalog manifest not found.' });
    }

    const peerOrderId = Number(readMeta(db, 'cap1_peer_order_id') ?? '0');
    writeMeta(db, 'cap1_step1_done', '1');
    ctx.reportCapstoneStep(s.tenant, 0, TOTAL_STEPS);

    const manifest = {
      service: 'hubmarket-catalog-ops',
      queue: 'pending-settlement',
      pendingPeerOrderId: peerOrderId,
      auditRef: derived.auditRef,
      lookupEndpoint: `${ctx.basePath}/api/fulfillment/orders/${peerOrderId}?auditRef=${derived.auditRef}`,
    };

    if (req.headers.accept?.includes('application/json') || req.query.format === 'json') {
      return void res.json(manifest);
    }

    const body = `
      <div class="panel">
        <h2>Internal Catalog Operations Queue</h2>
        <p style="color:var(--muted)">Pending warehouse dispatch orders awaiting fulfillment audit.</p>
        <table class="table">
          <tbody>
            <tr><th>Pending Peer Order ID</th><td><code>${peerOrderId}</code></td></tr>
            <tr><th>Catalog Audit Reference</th><td><code>${escHtml(derived.auditRef)}</code></td></tr>
            <tr><th>Fulfillment Lookup</th><td><a href="${escHtml(ctx.basePath)}/fulfillment/orders/${peerOrderId}?auditRef=${escHtml(derived.auditRef)}">Inspect Fulfillment Record</a></td></tr>
          </tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'fulfillment',
        topicLabel: 'Capstone Assessment',
        body,
      }),
    );
  });

  // Fulfillment landing page showing only the signed-in user's own orders.
  router.get('/fulfillment', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const ownOrders = db
      .prepare(
        'SELECT id, total, status, note FROM orders WHERE tenant_id = ? AND user_id = ? ORDER BY id ASC',
      )
      .all(s.tenant, s.actor) as { id: number; total: number; status: string; note: string }[];

    const rows = ownOrders
      .map(
        (o) =>
          `<tr><td><code>#${o.id}</code></td><td>${fmtPrice(o.total)}</td><td><span class="badge">${escHtml(o.status)}</span></td><td>${escHtml(o.note)}</td></tr>`,
      )
      .join('');

    const body = `
      <div class="panel">
        <h2>My Fulfillment Records</h2>
        <p style="color:var(--muted)">View your recent shipment records and warehouse status.</p>
        <table class="table">
          <thead><tr><th>Order</th><th>Total</th><th>Status</th><th>Notes</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No orders yet.</td></tr>'}</tbody>
        </table>
      </div>
    `;

    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'fulfillment',
        topicLabel: 'Capstone Assessment',
        body,
      }),
    );
  });

  // Step 2: Peer order fulfillment lookup requires valid Step 1 auditRef, but omits owner verification.
  // VULN(ch01-capstone): step 2 verifies catalog auditRef and tenant scope, but omits checking order.user_id === s.actor.
  const handleFulfillmentLookup =
    (asJson: boolean) => (req: import('express').Request, res: import('express').Response) => {
      const { db, s } = req as LabReq;
      const derived = deriveCapstoneValues(ctx.secret, s.tenant);
      const orderId = Number(req.params.orderId);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return void res.status(400).json({ error: 'Invalid order identifier.' });
      }

      const providedRef = String(req.query.auditRef ?? req.headers['x-audit-ref'] ?? '').trim();
      if (!providedRef || !safeEqual(providedRef, derived.auditRef)) {
        const msg = 'Missing or invalid catalog audit reference.';
        return asJson
          ? void res.status(403).json({ error: msg })
          : void res
              .status(403)
              .type('html')
              .send(
                ctx.renderLabPage(req, {
                  activeNav: 'fulfillment',
                  topicLabel: 'Capstone Assessment',
                  body: `<div class="alert alert-err">${escHtml(msg)}</div>`,
                }),
              );
      }

      const order = db
        .prepare(
          'SELECT o.id, o.user_id, o.total, o.status, o.note, u.display AS owner_name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.tenant_id = ? AND o.id = ?',
        )
        .get(s.tenant, orderId) as
        | {
            id: number;
            user_id: number;
            total: number;
            status: string;
            note: string;
            owner_name: string;
          }
        | undefined;

      if (!order) {
        return asJson
          ? void res.status(404).json({ error: 'Fulfillment record not found.' })
          : void res.status(404).send('Fulfillment record not found.');
      }

      const peerOrderId = Number(readMeta(db, 'cap1_peer_order_id') ?? '0');
      const isPeerTarget = order.id === peerOrderId && order.user_id !== s.actor;
      if (isPeerTarget) {
        writeMeta(db, 'cap1_step2_done', '1');
        ctx.reportCapstoneStep(s.tenant, 1, TOTAL_STEPS);
      }

      const payload = {
        orderId: order.id,
        owner: order.owner_name,
        total: order.total,
        status: order.status,
        dispatchNote: order.note,
        ...(isPeerTarget
          ? {
              releaseVoucher: derived.releaseVoucher,
              finalizeEndpoint: `${ctx.basePath}/settlement/finalize`,
            }
          : {}),
      };

      if (asJson) {
        return void res.json(payload);
      }

      const body = `
        <div class="panel">
          <h2>Fulfillment Record #${order.id}</h2>
          <table class="table">
            <tbody>
              <tr><th>Account</th><td>${escHtml(order.owner_name)}</td></tr>
              <tr><th>Amount</th><td>${fmtPrice(order.total)}</td></tr>
              <tr><th>Status</th><td><span class="badge">${escHtml(order.status)}</span></td></tr>
              <tr><th>Dispatch Note</th><td>${escHtml(order.note)}</td></tr>
              ${
                isPeerTarget
                  ? `<tr><th>Release Voucher</th><td><code>${escHtml(derived.releaseVoucher)}</code></td></tr>`
                  : ''
              }
            </tbody>
          </table>
          <p style="margin-top:1rem"><a class="btn" href="${escHtml(ctx.basePath)}/settlement">Proceed to Settlement Review</a></p>
        </div>
      `;

      res.type('html').send(
        ctx.renderLabPage(req, {
          activeNav: 'fulfillment',
          topicLabel: 'Capstone Assessment',
          body,
        }),
      );
    };

  router.get(
    '/api/fulfillment/orders/:orderId',
    ctx.needTenant,
    ctx.needActor,
    handleFulfillmentLookup(true),
  );
  router.get(
    '/fulfillment/orders/:orderId',
    ctx.needTenant,
    ctx.needActor,
    handleFulfillmentLookup(false),
  );

  // Settlement console UI.
  router.get('/settlement', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db } = req as LabReq;
    const approved = readMeta(db, 'cap1_settlement_approved') === '1';
    const body = `
      <div class="panel">
        <h2>Order Settlement Workflow</h2>
        <p style="color:var(--muted)">Stage A requires administrator approval. Stage B finalizes dispatch using a valid release voucher.</p>
        <p>Current approval status: <span class="badge">${approved ? 'Approved' : 'Pending Administrator Approval'}</span></p>
        <form method="post" action="${escHtml(ctx.basePath)}/settlement/approve" style="margin-bottom:1.25rem">
          <button class="btn btn-secondary" type="submit">Stage A — Request Admin Approval</button>
        </form>
        <form method="post" action="${escHtml(ctx.basePath)}/settlement/finalize">
          <div style="display:grid;gap:0.75rem;max-width:420px">
            <label>Order ID <input class="input" name="orderId" type="number" required /></label>
            <label>Release Voucher <input class="input" name="releaseVoucher" type="text" required /></label>
            <input type="hidden" name="confirm" value="true" />
            <button class="btn" type="submit">Stage B — Finalize Settlement</button>
          </div>
        </form>
      </div>
    `;
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'settlement',
        topicLabel: 'Capstone Assessment',
        body,
      }),
    );
  });

  // Stage A: Strictly requires administrator role.
  router.post('/settlement/approve', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    if (actor?.role !== 'admin') {
      return void res
        .status(403)
        .json({ error: 'Administrator role required for Stage A approval.' });
    }
    writeMeta(db, 'cap1_settlement_approved', '1');
    res.json({ ok: true, approved: true });
  });

  // Step 3: Settlement finalization verifies peerOrderId and Stage 2 releaseVoucher,
  // but omits verifying that Stage A approval completed.
  // VULN(ch01-capstone): step 3 omits checking cap1_settlement_approved === '1' before finalizing settlement.
  router.post('/settlement/finalize', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    const derived = deriveCapstoneValues(ctx.secret, s.tenant);
    const peerOrderId = Number(readMeta(db, 'cap1_peer_order_id') ?? '0');
    const submittedOrderId = Number(req.body?.orderId);
    const submittedVoucher = String(req.body?.releaseVoucher ?? '').trim();
    const confirmed =
      req.body?.confirm === true || req.body?.confirm === 'true' || req.body?.confirm === '1';

    if (!confirmed || submittedOrderId !== peerOrderId) {
      return void res
        .status(400)
        .json({ error: 'Valid target orderId and confirmation flag are required.' });
    }
    if (!submittedVoucher || !safeEqual(submittedVoucher, derived.releaseVoucher)) {
      return void res.status(403).json({ error: 'Invalid or missing release voucher.' });
    }

    db.prepare('UPDATE orders SET status = ? WHERE tenant_id = ? AND id = ?').run(
      'settled',
      s.tenant,
      peerOrderId,
    );
    writeMeta(db, 'cap1_step3_done', '1');
    ctx.reportCapstoneStep(s.tenant, 2, TOTAL_STEPS);

    const flag = flagFor(ctx.secret, s.tenant);
    if (req.headers.accept?.includes('application/json') || req.is('application/json')) {
      return void res.json({
        ok: true,
        orderId: peerOrderId,
        status: 'settled',
        settlementToken: flag,
      });
    }

    const body = `
      <div class="alert alert-ok">
        <strong>Settlement Finalized!</strong>
        <div style="margin-top:0.5rem"><span class="badge-flag">${escHtml(flag)}</span></div>
      </div>
      <div class="panel">
        <p>Order <code>#${peerOrderId}</code> has been finalized.</p>
        <a class="btn" href="${escHtml(ctx.basePath)}/">Return to Storefront</a>
      </div>
    `;
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'settlement',
        topicLabel: 'Capstone Assessment',
        body,
      }),
    );
  });

  return { extraNav, topicLabel: 'Capstone Assessment' };
}
