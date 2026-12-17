# Chapter 1 Capstone — Official Post-Solve Walkthrough

## Overview

The Chapter 1 Capstone combines three foundational server-side authorization and business-logic concepts into a strict three-stage dependency chain inside a single isolated tenant database:

1. **Stage 1 — Unguarded Internal Catalog Diagnostics Route (Vertical Access Control + Metadata Discovery)**
2. **Stage 2 — Peer Order Record Lookup Missing Owner Verification (Horizontal IDOR / BOLA)**
3. **Stage 3 — Settlement Confirmation Omitting Prior Approval State Check (Workflow State-Machine Bypass)**

Every intermediate identifier (the internal catalog path suffix, peer order ID, catalog audit reference, and release voucher) is deterministically derived from the active tenant secret and learner ID so intermediate values cannot be reused across accounts.

## Step-by-Step Reasoning

### Stage 1: Locate the Internal Catalog Diagnostics Route

- Sign in as `alice` / `alice123` and inspect HTTP response headers on authenticated pages (or `/robots.txt`).
- Responses include an internal diagnostics header (`X-Ops-Manifest`) pointing to a tenant-specific internal catalog path `/internal-catalog-<hex>`.
- Requesting that path reveals an internal operations view that omits server-side role verification (`role === 'admin'`).
- The response exposes two Stage 1 outputs:
  - `pendingPeerOrderId`: a non-sequential, per-tenant derived order ID belonging to a seeded peer merchant (`marcus`).
  - `auditRef`: a per-tenant catalog audit token required by the fulfillment lookup endpoint.

### Stage 2: Read the Peer Fulfillment Order Record

- Use the `pendingPeerOrderId` and `auditRef` from Stage 1 to query `/fulfillment/orders/<pendingPeerOrderId>?auditRef=<auditRef>` (or `/api/fulfillment/orders/<pendingPeerOrderId>?auditRef=<auditRef>`).
- The fulfillment endpoint validates `auditRef` (preventing Stage 1 from being skipped) and confirms the order belongs to the active tenant, but omits verifying that `order.user_id === session.actor`.
- Reading Marcus's fulfillment record discloses the per-tenant `releaseVoucher` and references the `/settlement/finalize` action.

### Stage 3: Complete Settlement Finalization Without Prior Approval

- Attempting `POST /settlement/approve` as `alice` fails with `403` because approval requires an administrator role.
- However, `POST /settlement/finalize` checks the Stage 1 `orderId` and Stage 2 `releaseVoucher` (preventing Stage 2 from being skipped), while omitting verification that `settlement_approved` was set by `/settlement/approve`.
- Submitting `{ orderId, releaseVoucher, confirm: true }` to `POST /settlement/finalize` completes the order settlement and outputs the tenant-bound flag.

## Defensive Remediation Checklist

1. **Enforce role checks centrally on every internal and diagnostics route** (`requireRole('admin')`) rather than relying on obscured paths or omitting middleware.
2. **Bind every record read to the authenticated actor** (`WHERE id = ? AND user_id = ? AND tenant_id = ?`) unless an explicit admin permission check succeeds.
3. **Model multi-step workflows as explicit server-side state machines**: verify the persisted order/settlement status equals `'approved'` before permitting `'finalized'`, and record state transitions atomically inside a database transaction.
