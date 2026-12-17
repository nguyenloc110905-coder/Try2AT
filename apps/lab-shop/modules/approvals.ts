import type express from 'express';
import type { Db } from '../tenant.ts';
import type { ModuleRouteDeps } from './wallet.ts';

/**
 * MOD-009..MOD-018: Multi-level Approval Workflow module.
 * Supports configurable approval tiers, pending queue filtering, temporary delegation
 * with audit log, approval history, pending count badges, strict RBAC, and per-tenant isolation.
 */

export class ApprovalError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApprovalError';
  }
}

export interface ApprovalRequestRow {
  id: number;
  tenant_id: string;
  order_id: number;
  requester_id: number;
  amount: number;
  current_level: number;
  required_levels: number;
  status: 'pending' | 'approved' | 'rejected';
  note: string;
  created_at: number;
  updated_at: number;
}

export interface ApprovalStepRow {
  id: number;
  tenant_id: string;
  request_id: number;
  level: number;
  approver_id: number;
  delegated_for: number | null;
  decision: 'approved' | 'rejected';
  comment: string;
  decided_at: number;
}

export const APPROVALS_SCHEMA = `
CREATE TABLE IF NOT EXISTS approval_configs (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  tenant_id TEXT NOT NULL DEFAULT '',
  required_levels INTEGER NOT NULL DEFAULT 2 CHECK (required_levels BETWEEN 1 AND 5),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS approval_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  order_id INTEGER NOT NULL,
  requester_id INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  current_level INTEGER NOT NULL DEFAULT 1,
  required_levels INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS approval_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  request_id INTEGER NOT NULL REFERENCES approval_requests(id),
  level INTEGER NOT NULL,
  approver_id INTEGER NOT NULL,
  delegated_for INTEGER DEFAULT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  comment TEXT NOT NULL DEFAULT '',
  decided_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS approval_delegations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL DEFAULT '',
  delegator_id INTEGER NOT NULL,
  delegate_id INTEGER NOT NULL,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_approval_requests_tenant ON approval_requests(tenant_id, status, current_level);
CREATE INDEX IF NOT EXISTS idx_approval_steps_req ON approval_steps(tenant_id, request_id, id ASC);
CREATE INDEX IF NOT EXISTS idx_approval_delegations_delegate ON approval_delegations(tenant_id, delegate_id, level, expires_at);
`;

export function migrateApprovals(db: Db): void {
  db.exec(APPROVALS_SCHEMA);
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL);',
  );
  db.prepare('INSERT OR IGNORE INTO schema_migrations(name, applied_at) VALUES (?, ?)').run(
    'approvals_v1',
    Date.now(),
  );
}

function getUserRole(db: Db, userId: number): string | null {
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as
    { role: string } | undefined;
  return row?.role ?? null;
}

function isApproverRole(role: string | null): boolean {
  return role === 'admin' || role === 'staff' || role === 'approver' || role === 'merchant';
}

/** MOD-010: Configure approval levels without touching code (admin-only). */
export function configureApprovalLevels(
  db: Db,
  actorId: number,
  levels: number,
  tenantId = '',
): { requiredLevels: number } {
  const role = getUserRole(db, actorId);
  if (role !== 'admin') throw new ApprovalError(403, 'Only admins may change approval levels.');
  if (!Number.isInteger(levels) || levels < 1 || levels > 5) {
    throw new ApprovalError(400, 'requiredLevels must be an integer between 1 and 5.');
  }
  const now = Date.now();
  db.prepare(
    `INSERT INTO approval_configs(id, tenant_id, required_levels, updated_at) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET tenant_id = excluded.tenant_id, required_levels = excluded.required_levels, updated_at = excluded.updated_at`,
  ).run(tenantId, levels, now);
  return { requiredLevels: levels };
}

export function getRequiredApprovalLevels(db: Db): number {
  const row = db.prepare('SELECT required_levels FROM approval_configs WHERE id = 1').get() as
    { required_levels: number } | undefined;
  return row?.required_levels ?? 2;
}

/** MOD-011: Submit an order into the approval workflow at level 1. */
export function submitForApproval(
  db: Db,
  requesterId: number,
  orderId: number,
  amount: number,
  note = '',
  tenantId = '',
): ApprovalRequestRow {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new ApprovalError(400, 'Invalid orderId.');
  }
  if (!Number.isInteger(amount) || amount < 0) {
    throw new ApprovalError(400, 'Invalid amount.');
  }
  const required = getRequiredApprovalLevels(db);
  const now = Date.now();
  const info = db
    .prepare(
      `INSERT INTO approval_requests(tenant_id, order_id, requester_id, amount, current_level, required_levels, status, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, 'pending', ?, ?, ?)`,
    )
    .run(tenantId, orderId, requesterId, amount, required, String(note).slice(0, 300), now, now);
  return db
    .prepare('SELECT * FROM approval_requests WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as ApprovalRequestRow;
}

/** MOD-013: Time-limited approval delegation recording delegator -> delegate for a level. */
export function delegateApproval(
  db: Db,
  delegatorId: number,
  delegateId: number,
  level: number,
  expiresAt: number,
  tenantId = '',
): { id: number; delegatorId: number; delegateId: number; level: number; expiresAt: number } {
  const role = getUserRole(db, delegatorId);
  if (!isApproverRole(role)) {
    throw new ApprovalError(403, 'Only approvers or admins may delegate approval authority.');
  }
  if (!Number.isInteger(delegateId) || delegateId <= 0 || delegateId === delegatorId) {
    throw new ApprovalError(400, 'Invalid delegateId.');
  }
  if (!Number.isInteger(level) || level < 1 || level > 5) {
    throw new ApprovalError(400, 'Invalid approval level.');
  }
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new ApprovalError(400, 'Delegation expiry must be in the future.');
  }
  const now = Date.now();
  const info = db
    .prepare(
      'INSERT INTO approval_delegations(tenant_id, delegator_id, delegate_id, level, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(tenantId, delegatorId, delegateId, level, expiresAt, now);
  return { id: Number(info.lastInsertRowid), delegatorId, delegateId, level, expiresAt };
}

/** MOD-012 / MOD-013 / MOD-017: Approve or reject a pending request (with delegation check & audit log). */
export function decideApproval(
  db: Db,
  actorId: number,
  requestId: number,
  decision: 'approved' | 'rejected',
  comment = '',
  now = Date.now(),
  tenantId = '',
): { request: ApprovalRequestRow; step: ApprovalStepRow } {
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new ApprovalError(400, 'Decision must be "approved" or "rejected".');
  }
  const reqRow = db.prepare('SELECT * FROM approval_requests WHERE id = ?').get(requestId) as
    ApprovalRequestRow | undefined;
  if (!reqRow) throw new ApprovalError(404, 'Approval request not found.');
  if (reqRow.status !== 'pending') {
    throw new ApprovalError(400, `Approval request is already ${reqRow.status}.`);
  }

  const role = getUserRole(db, actorId);
  let delegatedFor: number | null = null;
  if (!isApproverRole(role)) {
    const del = db
      .prepare(
        'SELECT delegator_id FROM approval_delegations WHERE delegate_id = ? AND level = ? AND expires_at > ? ORDER BY id DESC LIMIT 1',
      )
      .get(actorId, reqRow.current_level, now) as { delegator_id: number } | undefined;
    if (!del) {
      throw new ApprovalError(403, 'Forbidden: approver role or active delegation required.');
    }
    delegatedFor = del.delegator_id;
  }

  return db.transaction(() => {
    const stepInfo = db
      .prepare(
        `INSERT INTO approval_steps(tenant_id, request_id, level, approver_id, delegated_for, decision, comment, decided_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        tenantId || reqRow.tenant_id,
        requestId,
        reqRow.current_level,
        actorId,
        delegatedFor,
        decision,
        String(comment).slice(0, 400),
        now,
      );

    let nextStatus: 'pending' | 'approved' | 'rejected' = 'pending';
    let nextLevel = reqRow.current_level;
    if (decision === 'rejected') {
      nextStatus = 'rejected';
    } else if (reqRow.current_level >= reqRow.required_levels) {
      nextStatus = 'approved';
    } else {
      nextLevel = reqRow.current_level + 1;
    }

    db.prepare(
      'UPDATE approval_requests SET current_level = ?, status = ?, updated_at = ? WHERE id = ?',
    ).run(nextLevel, nextStatus, now, requestId);

    const request = db
      .prepare('SELECT * FROM approval_requests WHERE id = ?')
      .get(requestId) as ApprovalRequestRow;
    const step = db
      .prepare('SELECT * FROM approval_steps WHERE id = ?')
      .get(Number(stepInfo.lastInsertRowid)) as ApprovalStepRow;
    return { request, step };
  })();
}

/** MOD-014: Full approval audit history for an order/request. */
export function getApprovalHistory(
  db: Db,
  actorId: number,
  requestId: number,
): { request: ApprovalRequestRow; steps: ApprovalStepRow[] } {
  const reqRow = db.prepare('SELECT * FROM approval_requests WHERE id = ?').get(requestId) as
    ApprovalRequestRow | undefined;
  if (!reqRow) throw new ApprovalError(404, 'Approval request not found.');
  const role = getUserRole(db, actorId);
  if (reqRow.requester_id !== actorId && !isApproverRole(role)) {
    throw new ApprovalError(403, 'Forbidden: cannot inspect another user’s approval history.');
  }
  const steps = db
    .prepare('SELECT * FROM approval_steps WHERE request_id = ? ORDER BY id ASC')
    .all(requestId) as ApprovalStepRow[];
  return { request: reqRow, steps };
}

/** MOD-015: Filterable approver queue by level and status. */
export function listApprovalQueue(
  db: Db,
  actorId: number,
  filter: { level?: number; status?: string } = {},
): ApprovalRequestRow[] {
  const role = getUserRole(db, actorId);
  if (!isApproverRole(role)) {
    throw new ApprovalError(403, 'Forbidden: approver queue requires approver or admin role.');
  }
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (filter.level !== undefined && Number.isInteger(filter.level)) {
    clauses.push('current_level = ?');
    params.push(filter.level);
  }
  if (filter.status) {
    clauses.push('status = ?');
    params.push(filter.status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db
    .prepare(`SELECT * FROM approval_requests ${where} ORDER BY id DESC LIMIT 100`)
    .all(...params) as ApprovalRequestRow[];
}

/** MOD-016: Pending approval count notification badge for approvers. */
export function countPendingApprovals(db: Db, level?: number): number {
  if (level !== undefined && Number.isInteger(level)) {
    const row = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM approval_requests WHERE status = 'pending' AND current_level = ?",
      )
      .get(level) as { cnt: number };
    return row.cnt;
  }
  const row = db
    .prepare("SELECT COUNT(*) AS cnt FROM approval_requests WHERE status = 'pending'")
    .get() as { cnt: number };
  return row.cnt;
}

export const approvalsModule = {
  name: 'approvals',
  dependencies: [] as readonly string[],
  tables: [
    'approval_configs',
    'approval_requests',
    'approval_steps',
    'approval_delegations',
  ] as readonly string[],
  graphqlFields: ['approvalQueue', 'pendingApprovalCount', 'approvalHistory'] as readonly string[],
  navItem: { href: '/api/approvals/queue', label: 'Approvals', key: 'approvals' },
  migrate: migrateApprovals,
  registerRoutes(app: express.Express, { needTenant, needActor }: ModuleRouteDeps): void {
    app.get('/api/approvals/queue', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        const level = req.query.level ? Number(req.query.level) : undefined;
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        res.json({ requests: listApprovalQueue(db, s.actor, { level, status }) });
      } catch (err) {
        if (err instanceof ApprovalError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/approvals/pending-count', needTenant, needActor, (req, res) => {
      const { db } = req as express.Request & { db: Db };
      const level = req.query.level ? Number(req.query.level) : undefined;
      res.json({ pending: countPendingApprovals(db, level) });
    });

    app.post('/api/approvals', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { orderId, amount, note } = (req.body ?? {}) as {
          orderId?: unknown;
          amount?: unknown;
          note?: string;
        };
        res
          .status(201)
          .json(
            submitForApproval(
              db,
              s.actor,
              Number(orderId),
              Number(amount),
              note ?? '',
              s.tenant ?? '',
            ),
          );
      } catch (err) {
        if (err instanceof ApprovalError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/approvals/:id/decide', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { decision, comment } = (req.body ?? {}) as {
          decision?: 'approved' | 'rejected';
          comment?: string;
        };
        res.json(
          decideApproval(
            db,
            s.actor,
            Number(req.params.id),
            decision as 'approved' | 'rejected',
            comment ?? '',
            Date.now(),
            s.tenant ?? '',
          ),
        );
      } catch (err) {
        if (err instanceof ApprovalError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.get('/api/approvals/:id/history', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number } };
      try {
        res.json(getApprovalHistory(db, s.actor, Number(req.params.id)));
      } catch (err) {
        if (err instanceof ApprovalError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.post('/api/approvals/delegations', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { delegateId, level, expiresAt } = (req.body ?? {}) as {
          delegateId?: unknown;
          level?: unknown;
          expiresAt?: unknown;
        };
        res
          .status(201)
          .json(
            delegateApproval(
              db,
              s.actor,
              Number(delegateId),
              Number(level),
              Number(expiresAt),
              s.tenant ?? '',
            ),
          );
      } catch (err) {
        if (err instanceof ApprovalError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });

    app.put('/api/admin/approvals/config', needTenant, needActor, (req, res) => {
      const { db, s } = req as express.Request & { db: Db; s: { actor: number; tenant?: string } };
      try {
        const { requiredLevels } = (req.body ?? {}) as { requiredLevels?: unknown };
        res.json(configureApprovalLevels(db, s.actor, Number(requiredLevels), s.tenant ?? ''));
      } catch (err) {
        if (err instanceof ApprovalError)
          return void res.status(err.status).json({ error: err.message });
        throw err;
      }
    });
  },
};
