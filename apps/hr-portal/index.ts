/**
 * HRP-001..HRP-045:
 * Production-grade, tenant-isolated Corporate Internal HR Portal application.
 *
 * Features:
 * - Cookie-based signed sessions binding `(tenantId, employeeId, role)` — tenant NEVER read from request params
 * - Four-role RBAC (`employee`, `manager`, `hr_staff`, `hr_admin`) enforced on every API & SSR route
 * - Org tree queries, field-level profile visibility, monthly timesheets, subordinate timesheet checks
 * - Leave, business trip, and procurement requests with multi-level org-tree approval & time-bound delegation
 * - Payslip confidentiality, safe report template engine, isolated PDF worker export
 * - Mock in-instance OIDC/SSO IdP with strict signature, issuer, audience, nonce, and replay checks
 * - Structured JSON request logging (with secret/cookie redaction) & `/healthz`
 * - Clean toggleable flaw hooks (`HrFlawHooks`) — ALL disabled by default for secure baseline
 */
import express from 'express';
import { randomBytes } from 'node:crypto';
import { parseCookies } from '@try2at/shared';
import { redactSecrets, sign, verify } from '../../core/crypto.ts';
import {
  ALLOWED_REPORT_TEMPLATES,
  buildPdfDocument,
  renderPdfIsolated,
  renderReportTemplate,
  type ReportTemplateId,
} from './pdf.ts';
import {
  HR_ROLES,
  HR_ROLE_PERMISSIONS,
  hasHrPermission,
  normalizeHrRole,
  projectEmployeeProfile,
  type HrPermission,
  type HrRole,
} from './rbac.ts';
import { seedCorporateHrTenant } from './seed.ts';
import {
  DEFAULT_SSO_AUDIENCE,
  DEFAULT_SSO_ISSUER,
  MockSsoIdp,
  issueSsoAssertion,
  verifySsoAssertion,
} from './sso.ts';
import {
  HrError,
  HrStore,
  type AttendanceRecord,
  type Employee,
  type RequestStatus,
  type RequestType,
} from './store.ts';
import {
  HR_INTRANET_THEME,
  renderApprovalQueueView,
  renderDashboardView,
  renderDirectoryView,
  renderDocumentsView,
  renderProfileView,
  renderTimesheetView,
} from './views.ts';

export {
  ALLOWED_REPORT_TEMPLATES,
  DEFAULT_SSO_AUDIENCE,
  DEFAULT_SSO_ISSUER,
  HR_INTRANET_THEME,
  HR_ROLES,
  HR_ROLE_PERMISSIONS,
  HrError,
  HrStore,
  MockSsoIdp,
  buildPdfDocument,
  hasHrPermission,
  issueSsoAssertion,
  normalizeHrRole,
  projectEmployeeProfile,
  renderPdfIsolated,
  renderReportTemplate,
  seedCorporateHrTenant,
  verifySsoAssertion,
};
export type { AttendanceRecord, Employee, HrPermission, HrRole, ReportTemplateId };

export interface HrSessionClaims {
  sid: string;
  tenantId: string;
  employeeId: string;
  role: HrRole;
  exp?: number;
}

export interface HrFlawHooks {
  /** Lab-only hook: skip RBAC permission guard (DEFAULT: false). */
  bypassRbacCheck?: boolean;
  /** Lab-only hook: skip SSO signature verification (DEFAULT: false). */
  skipSsoSignatureVerify?: boolean;
  /** Lab-only hook: skip SSO issuer/audience check (DEFAULT: false). */
  skipSsoIssuerVerify?: boolean;
  /** Lab-only hook: allow external URI references inside PDF export (DEFAULT: false). */
  allowPdfExternalReferences?: boolean;
}

export interface HrStructuredLog {
  ts: string;
  service: 'hr-portal';
  tenantId: string | null;
  actorId: string | null;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}

export interface CreateHrAppOptions {
  store?: HrStore;
  ssoSecret?: string;
  sessionSecret?: string;
  cookieName?: string;
  /** Automatically seed `default` tenant if empty (defaults to false when caller provides custom store). */
  autoSeedDefault?: boolean;
  /** Optional log sink for capstone step grading & telemetry tests (HRP-039). */
  logSink?: (entry: HrStructuredLog) => void;
  /** Toggleable flaw hooks for future Chapter 3 HR labs (ALL false by default). */
  flaws?: HrFlawHooks;
}

interface HrAuthRequest extends express.Request {
  hrSession?: HrSessionClaims;
  hrActor?: Employee;
}

/** HRP-027: Backward-compatible helper generating a valid `%PDF-1.4` attendance report. */
export function renderAttendancePdf(records: readonly AttendanceRecord[]): Buffer {
  const lines = records.map(
    (r) => `${r.id} | ${r.employeeId} | in:${r.checkInAt} | out:${r.checkOutAt ?? '-'}`,
  );
  const body = renderReportTemplate('attendance_summary', {
    period: records[0]?.date?.slice(0, 7) ?? 'All',
    department: 'All Departments',
    count: records.length,
    totalHours:
      Math.round((records.reduce((acc, r) => acc + (r.workMinutes ?? 0), 0) / 60) * 100) / 100,
    rows: lines.join('\n') || 'No attendance records.',
  });
  return buildPdfDocument(`Attendance Report (${records.length} entries)`, body);
}

const SAFE_TENANT_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

export function createHrApp(
  storeOrOpts: HrStore | CreateHrAppOptions = new HrStore(),
  legacySsoSecret?: string,
) {
  const opts: CreateHrAppOptions =
    storeOrOpts instanceof HrStore
      ? { store: storeOrOpts, ssoSecret: legacySsoSecret }
      : storeOrOpts;

  const store = opts.store ?? new HrStore();
  const ssoSecret =
    opts.ssoSecret ?? process.env.HR_SSO_SECRET ?? 'dev-hr-sso-secret-0123456789abcdef';
  const sessionSecret =
    opts.sessionSecret ?? process.env.HR_SESSION_SECRET ?? `${ssoSecret}:session`;
  const cookieName = opts.cookieName ?? 'hr_session';
  const flaws: HrFlawHooks = opts.flaws ?? {};
  const idp = new MockSsoIdp(ssoSecret);
  const revokedSids = new Set<string>();

  if (opts.autoSeedDefault) {
    seedCorporateHrTenant(store, 'default');
  }

  const app = express();
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: false }));

  // Helper: read and verify signed session cookie
  function readSession(req: express.Request): HrSessionClaims | null {
    const cookies = parseCookies(req.headers.cookie);
    const raw = cookies[cookieName];
    const parsed = verify<Record<string, unknown>>(sessionSecret, raw);
    if (!parsed) return null;
    if (
      typeof parsed.sid !== 'string' ||
      typeof parsed.tenantId !== 'string' ||
      typeof parsed.employeeId !== 'string' ||
      revokedSids.has(parsed.sid)
    ) {
      return null;
    }
    return {
      sid: parsed.sid,
      tenantId: parsed.tenantId,
      employeeId: parsed.employeeId,
      role: normalizeHrRole(parsed.role),
      exp: parsed.exp,
    };
  }

  function writeSession(
    res: express.Response,
    claims: Omit<HrSessionClaims, 'sid' | 'exp'>,
  ): string {
    const sid = randomBytes(12).toString('hex');
    const token = sign(sessionSecret, { sid, ...claims }, 8 * 3600);
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800`,
    );
    return sid;
  }

  function clearSession(req: express.Request, res: express.Response): void {
    const cur = readSession(req);
    if (cur) revokedSids.add(cur.sid);
    res.setHeader('Set-Cookie', `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  }

  // Attach optional session context early so structured logs include tenant/actor
  app.use((req, _res, next) => {
    const hrReq = req as HrAuthRequest;
    const sess = readSession(req);
    if (sess) {
      const emp = store.getEmployee(sess.employeeId, sess.tenantId);
      if (emp && emp.status !== 'inactive') {
        hrReq.hrSession = sess;
        hrReq.hrActor = emp;
      }
    }
    next();
  });

  /** HRP-039: Structured JSON request logging (never logs cookies, tokens, or secrets). */
  app.use((req, res, next) => {
    const start = performance.now();
    res.on('finish', () => {
      const hrReq = req as HrAuthRequest;
      const entry: HrStructuredLog = {
        ts: new Date().toISOString(),
        service: 'hr-portal',
        tenantId: hrReq.hrSession?.tenantId ?? null,
        actorId: hrReq.hrActor?.id ?? null,
        method: req.method,
        path: redactSecrets(req.path, [ssoSecret, sessionSecret]),
        status: res.statusCode,
        durationMs: Math.round(performance.now() - start),
      };
      if (opts.logSink) {
        opts.logSink(entry);
      } else if (process.env.NODE_ENV !== 'test') {
        console.log(JSON.stringify(entry));
      }
    });
    next();
  });

  const requireAuth: express.RequestHandler = (req, res, next) => {
    const hrReq = req as HrAuthRequest;
    if (!hrReq.hrSession || !hrReq.hrActor) {
      return void res.status(401).json({ error: 'Yêu cầu đăng nhập phiên HR hợp lệ.' });
    }
    next();
  };

  const requirePerm =
    (perm: HrPermission): express.RequestHandler =>
    (req, res, next) => {
      const hrReq = req as HrAuthRequest;
      if (!hrReq.hrSession || !hrReq.hrActor) {
        return void res.status(401).json({ error: 'Yêu cầu đăng nhập phiên HR hợp lệ.' });
      }
      if (!flaws.bypassRbacCheck && !hasHrPermission(hrReq.hrActor.role, perm)) {
        return void res.status(403).json({ error: `Thiếu quyền "${perm}" cho thao tác này.` });
      }
      next();
    };

  function handleHrError(res: express.Response, err: unknown): void {
    if (err instanceof HrError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(400).json({ error: err instanceof Error ? err.message : 'Yêu cầu không hợp lệ.' });
  }

  // ---------- Health & Discovery ----------

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, service: 'hr-portal', theme: HR_INTRANET_THEME.id });
  });

  app.get('/.well-known/openid-configuration', (_req, res) => {
    res.json(idp.getDiscoveryMetadata());
  });

  // ---------- Auth & Sessions (HRP-012) ----------

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body ?? {}) as {
      email?: string;
      employeeId?: string;
      password?: string;
      tenantId?: string;
    };
    const tenantId =
      typeof body.tenantId === 'string' && SAFE_TENANT_RE.test(body.tenantId)
        ? body.tenantId
        : 'default';
    const identifier = String(body.email ?? body.employeeId ?? '').trim();
    const password = String(body.password ?? '');
    if (!identifier || !password) {
      return void res.status(400).json({ error: 'Thiếu email/mã nhân viên hoặc mật khẩu.' });
    }
    const emp = store.authenticateEmployee(identifier, password, tenantId);
    if (!emp) {
      return void res.status(401).json({ error: 'Thông tin đăng nhập không chính xác.' });
    }
    writeSession(res, { tenantId: emp.tenantId, employeeId: emp.id, role: emp.role });
    store.recordAudit(emp.tenantId, emp.id, 'auth.login', 'session', emp.id, 'Password login');
    res.json({
      ok: true,
      user: projectEmployeeProfile(emp, { id: emp.id, tenantId: emp.tenantId, role: emp.role }),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const hrReq = req as HrAuthRequest;
    if (hrReq.hrSession && hrReq.hrActor) {
      store.recordAudit(
        hrReq.hrSession.tenantId,
        hrReq.hrActor.id,
        'auth.logout',
        'session',
        hrReq.hrSession.sid,
        'User logout',
      );
    }
    clearSession(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const { hrActor, hrSession } = req as HrAuthRequest;
    res.json({
      tenantId: hrSession!.tenantId,
      user: projectEmployeeProfile(hrActor!, {
        id: hrActor!.id,
        tenantId: hrSession!.tenantId,
        role: hrActor!.role,
      }),
    });
  });

  // ---------- Mock Enterprise SSO / OIDC IdP (HRP-030 / HRP-031 / HRP-043) ----------

  app.post('/sso/authorize', (req, res) => {
    const body = (req.body ?? {}) as {
      tenantId?: string;
      sub?: string;
      email?: string;
      redirectUri?: string;
      state?: string;
      nonce?: string;
    };
    const tenantId =
      typeof body.tenantId === 'string' && SAFE_TENANT_RE.test(body.tenantId)
        ? body.tenantId
        : 'default';
    const emp =
      (body.sub ? store.getEmployee(body.sub, tenantId) : null) ??
      (body.email ? store.findEmployeeByEmail(body.email, tenantId) : null);
    if (!emp)
      return void res.status(404).json({ error: 'Không tìm thấy tài khoản SSO trong tenant.' });
    try {
      const rec = idp.issueAuthCode({
        tenantId,
        sub: emp.id,
        email: emp.email,
        role: emp.role,
        redirectUri: String(body.redirectUri ?? '/api/sso/callback'),
        state: String(body.state ?? ''),
        nonce: body.nonce ? String(body.nonce) : undefined,
      });
      res.json({ code: rec.code, state: rec.state, nonce: rec.nonce });
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.post('/sso/token', (req, res) => {
    const body = (req.body ?? {}) as {
      code?: string;
      redirectUri?: string;
      sub?: string;
      email?: string;
      role?: HrRole;
      tenantId?: string;
    };
    if (body.code) {
      const exchanged = idp.exchangeCodeForAssertion(
        String(body.code),
        String(body.redirectUri ?? '/api/sso/callback'),
      );
      if (!exchanged)
        return void res.status(400).json({ error: 'Mã uỷ quyền SSO không hợp lệ hoặc đã dùng.' });
      return void res.json(exchanged);
    }
    if (!body.sub || !body.email) {
      return void res.status(400).json({ error: 'Thiếu sub hoặc email.' });
    }
    const tenantId =
      typeof body.tenantId === 'string' && SAFE_TENANT_RE.test(body.tenantId)
        ? body.tenantId
        : 'default';
    res.json({
      assertion: issueSsoAssertion(ssoSecret, {
        sub: body.sub,
        email: body.email,
        role: normalizeHrRole(body.role),
        tenantId,
      }),
    });
  });

  app.post('/api/sso/callback', (req, res) => {
    const { assertion, expectedNonce } = (req.body ?? {}) as {
      assertion?: string;
      expectedNonce?: string;
    };
    const claims = assertion
      ? idp.verifyAndConsumeAssertion(assertion, {
          expectedNonce,
          skipSignatureVerify: flaws.skipSsoSignatureVerify,
          skipIssuerVerify: flaws.skipSsoIssuerVerify,
        })
      : null;
    if (!claims) return void res.status(401).json({ error: 'Assertion SSO không hợp lệ.' });

    const tenantId = claims.tenantId ?? 'default';
    const emp =
      store.getEmployee(claims.sub, tenantId) ?? store.findEmployeeByEmail(claims.email, tenantId);
    if (emp) {
      writeSession(res, { tenantId: emp.tenantId, employeeId: emp.id, role: emp.role });
      store.recordAudit(
        emp.tenantId,
        emp.id,
        'auth.sso_login',
        'session',
        emp.id,
        'OIDC SSO callback',
      );
    }
    res.json({ ok: true, user: claims });
  });

  // ---------- Directory, Profiles & Org Tree (HRP-009 / HRP-022 / HRP-023 / HRP-024 / HRP-032) ----------

  app.get('/api/hr/departments', requirePerm('directory:read'), (req, res) => {
    const { hrSession } = req as HrAuthRequest;
    res.json({ departments: store.listDepartments(hrSession!.tenantId) });
  });

  app.get('/api/hr/employees', requirePerm('directory:read'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const department = typeof req.query.department === 'string' ? req.query.department : undefined;
    const title = typeof req.query.title === 'string' ? req.query.title : undefined;

    const list = store.listEmployees(hrSession!.tenantId, { q, department, title }).map((e) =>
      projectEmployeeProfile(e, {
        id: hrActor!.id,
        tenantId: hrSession!.tenantId,
        role: hrActor!.role,
      }),
    );
    res.json({ employees: list });
  });

  app.get('/api/hr/employees/:id', requirePerm('profile:read_public'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const emp = store.getEmployee(String(req.params.id), hrSession!.tenantId);
    if (!emp) return void res.status(404).json({ error: 'Không tìm thấy nhân viên.' });
    res.json({
      employee: projectEmployeeProfile(emp, {
        id: hrActor!.id,
        tenantId: hrSession!.tenantId,
        role: hrActor!.role,
      }),
      org: {
        manager: store.getManager(emp.id, hrSession!.tenantId)?.id ?? null,
        directReports: store.getDirectReports(emp.id, hrSession!.tenantId).map((r) => r.id),
        peers: store.getPeers(emp.id, hrSession!.tenantId).map((p) => p.id),
      },
    });
  });

  app.post('/api/hr/employees', requirePerm('hr:manage_employees'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const id = String(body.id ?? '').trim();
      const name = String(body.name ?? '').trim();
      const department = String(body.department ?? 'General').trim();
      const requestedRole = normalizeHrRole(body.role);
      if (requestedRole === 'hr_admin' && !hasHrPermission(hrActor!.role, 'hr:change_roles')) {
        throw new HrError(403, 'Chỉ hr_admin được phép tạo tài khoản hr_admin.');
      }
      if (!id || !name) throw new HrError(400, 'Thiếu id hoặc name.');
      const created = store.upsertEmployee({
        id,
        tenantId: hrSession!.tenantId,
        name,
        department,
        title: typeof body.title === 'string' ? body.title : undefined,
        location: typeof body.location === 'string' ? body.location : undefined,
        managerId: typeof body.managerId === 'string' ? body.managerId : null,
        role: requestedRole,
      });
      store.recordAudit(
        hrSession!.tenantId,
        hrActor!.id,
        'employee.create',
        'employee',
        created.id,
        created.department,
      );
      res.status(201).json({
        employee: projectEmployeeProfile(created, {
          id: hrActor!.id,
          tenantId: hrSession!.tenantId,
          role: hrActor!.role,
        }),
      });
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.patch('/api/hr/employees/:id', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const updated = store.updateEmployeeProfile(
        hrSession!.tenantId,
        hrActor!,
        String(req.params.id),
        (req.body ?? {}) as Record<string, unknown>,
      );
      res.json({
        employee: projectEmployeeProfile(updated, {
          id: hrActor!.id,
          tenantId: hrSession!.tenantId,
          role: hrActor!.role,
        }),
      });
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/api/hr/org/tree', requirePerm('directory:read'), (req, res) => {
    const { hrSession } = req as HrAuthRequest;
    const employees = store.listEmployees(hrSession!.tenantId);
    res.json({
      nodes: employees.map((e) => ({
        id: e.id,
        name: e.name,
        title: e.title,
        department: e.department,
        managerId: e.managerId,
        directReportCount: store.getDirectReports(e.id, hrSession!.tenantId).length,
      })),
    });
  });

  // ---------- Structured Import (HRP-029) ----------

  app.post('/api/hr/import', requirePerm('hr:import_data'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const body = (req.body ?? {}) as { rows?: unknown[]; csv?: string };
      const result =
        typeof body.csv === 'string'
          ? store.importEmployeesFromCsv(body.csv, hrSession!.tenantId)
          : store.importEmployees(body.rows ?? [], hrSession!.tenantId);
      store.recordAudit(
        hrSession!.tenantId,
        hrActor!.id,
        'employee.import',
        'batch',
        'import',
        `imported=${result.imported}`,
      );
      res.json(result);
    } catch (err) {
      handleHrError(res, err);
    }
  });

  // ---------- Attendance & Monthly Timesheet (HRP-013 / HRP-014 / HRP-015) ----------

  app.post('/api/hr/attendance/checkin', requirePerm('attendance:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const { note } = (req.body ?? {}) as { note?: string };
      // Bound strictly to authenticated employee (cannot clock in for another employee)
      res.status(201).json(store.checkIn(hrActor!.id, Date.now(), hrSession!.tenantId, note));
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.post('/api/hr/attendance/checkout', requirePerm('attendance:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      res.json(store.checkOut(hrActor!.id, Date.now(), hrSession!.tenantId));
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/api/hr/attendance/monthly', requirePerm('attendance:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const month =
        typeof req.query.month === 'string'
          ? req.query.month
          : new Date().toISOString().slice(0, 7);
      const targetId =
        typeof req.query.employeeId === 'string' && req.query.employeeId.trim()
          ? req.query.employeeId.trim()
          : hrActor!.id;
      const sheet = store.getMonthlyTimesheet(targetId, month, hrSession!.tenantId, hrActor!);
      res.json(sheet);
    } catch (err) {
      handleHrError(res, err);
    }
  });

  // ---------- Requests, Approvals & Delegations (HRP-016..021 / HRP-033) ----------

  app.get('/api/hr/requests', requirePerm('requests:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const type = req.query.type as RequestType | undefined;
    const status = req.query.status as RequestStatus | undefined;
    const mineOnly = req.query.mine === '1';
    res.json({
      requests: store.listRequestsForViewer(hrSession!.tenantId, hrActor!, {
        type,
        status,
        mineOnly,
      }),
    });
  });

  app.post('/api/hr/requests', requirePerm('requests:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const type = String(body.type ?? 'leave') as RequestType;
      if (type === 'leave') {
        const created = store.createLeaveRequest(hrSession!.tenantId, hrActor!.id, {
          leaveType: String(body.leaveType ?? 'Annual Leave'),
          startDate: String(body.startDate ?? ''),
          endDate: String(body.endDate ?? ''),
          reason: String(body.reason ?? ''),
        });
        return void res.status(201).json(created);
      }
      if (type === 'business_trip') {
        const created = store.createBusinessTripRequest(hrSession!.tenantId, hrActor!.id, {
          destination: String(body.destination ?? ''),
          purpose: String(body.purpose ?? ''),
          startDate: String(body.startDate ?? ''),
          endDate: String(body.endDate ?? ''),
          estimatedBudget: Number(body.estimatedBudget ?? 0),
        });
        return void res.status(201).json(created);
      }
      if (type === 'procurement') {
        const created = store.createProcurementRequest(hrSession!.tenantId, hrActor!.id, {
          vendor: String(body.vendor ?? ''),
          costCenter: String(body.costCenter ?? ''),
          justification: String(body.justification ?? ''),
          items: Array.isArray(body.items)
            ? (body.items as { description: string; qty: number; unitPrice: number }[])
            : [],
        });
        return void res.status(201).json(created);
      }
      throw new HrError(400, 'Loại đơn từ không hỗ trợ.');
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.patch('/api/hr/requests/:id', requirePerm('requests:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const updated = store.updateOwnRequest(
        hrSession!.tenantId,
        hrActor!.id,
        Number(req.params.id),
        (req.body ?? {}) as {
          title?: string;
          reason?: string;
          startDate?: string;
          endDate?: string;
        },
      );
      res.json(updated);
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.post('/api/hr/requests/:id/cancel', requirePerm('requests:self'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      res.json(store.cancelOwnRequest(hrSession!.tenantId, hrActor!.id, Number(req.params.id)));
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/api/hr/approvals', requirePerm('requests:approve_subordinates'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const type =
      typeof req.query.type === 'string' && req.query.type
        ? (req.query.type as RequestType)
        : undefined;
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? (req.query.status as RequestStatus)
        : undefined;
    res.json({
      queue: store.getApprovalQueue(hrSession!.tenantId, hrActor!.id, { type, status }),
    });
  });

  app.post('/api/hr/approvals/:id/decision', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const { action, comment } = (req.body ?? {}) as {
        action?: 'approve' | 'reject' | 'return';
        comment?: string;
      };
      if (action !== 'approve' && action !== 'reject' && action !== 'return') {
        throw new HrError(400, 'Hành động duyệt phải là approve, reject hoặc return.');
      }
      const updated = store.actOnRequest({
        tenantId: hrSession!.tenantId,
        actorId: hrActor!.id,
        requestId: Number(req.params.id),
        action,
        comment,
      });
      res.json(updated);
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.post('/api/hr/delegations', requirePerm('requests:delegate'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const body = (req.body ?? {}) as {
        delegateId?: string;
        startsAt?: number;
        endsAt?: number;
        reason?: string;
      };
      const del = store.createDelegation({
        tenantId: hrSession!.tenantId,
        delegatorId: hrActor!.id,
        delegateId: String(body.delegateId ?? ''),
        startsAt: Number(body.startsAt ?? Date.now()),
        endsAt: Number(body.endsAt ?? Date.now() + 86_400_000),
        reason: String(body.reason ?? ''),
      });
      res.status(201).json(del);
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/api/hr/notifications', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    res.json({ notifications: store.listNotifications(hrActor!.id, hrSession!.tenantId) });
  });

  app.post('/api/hr/notifications/:id/read', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      res.json(store.markNotificationRead(Number(req.params.id), hrActor!.id, hrSession!.tenantId));
    } catch (err) {
      handleHrError(res, err);
    }
  });

  // ---------- Documents, Payslips & Isolated PDF Reports (HRP-025..028 / HRP-041 / HRP-042) ----------

  app.get('/api/hr/documents', requirePerm('documents:read_public'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    res.json({ documents: store.listDocumentsForViewer(hrSession!.tenantId, hrActor!, category) });
  });

  app.get(
    '/api/hr/documents/:id/pdf',
    requirePerm('documents:read_own_payslip'),
    async (req, res) => {
      const { hrSession, hrActor } = req as HrAuthRequest;
      try {
        const doc = store.getDocumentForViewer(
          Number(req.params.id),
          hrSession!.tenantId,
          hrActor!,
        );
        if (!doc) return void res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
        const owner = doc.ownerEmployeeId
          ? store.getEmployee(doc.ownerEmployeeId, hrSession!.tenantId)
          : null;
        const rendered = renderReportTemplate('payslip_statement', {
          employeeName: owner?.name ?? 'All Employees',
          employeeCode: owner?.employeeCode ?? 'COMPANY',
          period: doc.period,
          department: owner?.department ?? 'Corporate',
          salaryBand: owner ? owner.salaryBand : 'N/A',
          summary: doc.summary,
        });
        const pdf = await renderPdfIsolated(doc.title, rendered, {
          allowExternalReferences: flaws.allowPdfExternalReferences,
        });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="hr-doc-${doc.id}.pdf"`);
        res.send(pdf);
      } catch (err) {
        handleHrError(res, err);
      }
    },
  );

  app.get('/api/hr/reports/summary', requirePerm('reports:generate'), (req, res) => {
    const { hrSession } = req as HrAuthRequest;
    try {
      const from = typeof req.query.from === 'string' ? req.query.from : '2026-01-01';
      const to = typeof req.query.to === 'string' ? req.query.to : '2026-12-31';
      res.json(store.generateReport(hrSession!.tenantId, from, to));
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/api/hr/reports/attendance.pdf', requirePerm('reports:export_pdf'), async (req, res) => {
    const { hrSession } = req as HrAuthRequest;
    try {
      const templateId =
        typeof req.query.template === 'string' ? req.query.template : 'attendance_summary';
      const records = store.listAttendance(undefined, hrSession!.tenantId);
      const rendered = renderReportTemplate(templateId, {
        period: typeof req.query.month === 'string' ? req.query.month : 'All',
        department: 'All Departments',
        count: records.length,
        totalHours:
          Math.round((records.reduce((a, r) => a + (r.workMinutes ?? 0), 0) / 60) * 100) / 100,
        rows:
          records
            .map((r) => `${r.id} | ${r.employeeId} | ${r.date} | ${r.workMinutes ?? 0}m`)
            .join('\n') || 'No records.',
      });
      const pdf = await renderPdfIsolated('Meridian Attendance Report', rendered, {
        allowExternalReferences: flaws.allowPdfExternalReferences,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="attendance.pdf"');
      res.send(pdf);
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/api/hr/audit', requirePerm('hr:manage_employees'), (req, res) => {
    const { hrSession } = req as HrAuthRequest;
    res.json({ logs: store.listAuditLogs(hrSession!.tenantId) });
  });

  // ---------- Server-Rendered Intranet Pages (HRP-004 / HRP-014 / HRP-021..024) ----------

  app.get('/', (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    if (!hrSession || !hrActor) {
      return void res
        .status(401)
        .type('html')
        .send('<h1>Meridian People HRIS</h1><p>Sign in via POST /api/auth/login or SSO.</p>');
    }
    res.type('html').send(
      renderDashboardView({
        actor: hrActor,
        headcount: store.listEmployees(hrSession.tenantId).length,
        departments: store.listDepartments(hrSession.tenantId).length,
        pendingApprovals: store.getApprovalQueue(hrSession.tenantId, hrActor.id, {
          status: 'pending',
        }).length,
        announcements: store.listAnnouncements(hrSession.tenantId),
        notifications: store.listNotifications(hrActor.id, hrSession.tenantId),
      }),
    );
  });

  app.get('/directory', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const department = typeof req.query.department === 'string' ? req.query.department : '';
    res.type('html').send(
      renderDirectoryView({
        actor: hrActor!,
        employees: store.listEmployees(hrSession!.tenantId, { q, department }),
        q,
        department,
      }),
    );
  });

  app.get('/employees/:id', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const emp = store.getEmployee(String(req.params.id), hrSession!.tenantId);
    if (!emp) return void res.status(404).type('html').send('<h1>Employee not found</h1>');
    const manager = store.getManager(emp.id, hrSession!.tenantId);
    res.type('html').send(
      renderProfileView({
        actor: hrActor!,
        profile: projectEmployeeProfile(emp, {
          id: hrActor!.id,
          tenantId: hrSession!.tenantId,
          role: hrActor!.role,
        }),
        managerName: manager ? manager.name : 'Executive Board',
        directReports: store.getDirectReports(emp.id, hrSession!.tenantId),
      }),
    );
  });

  app.get('/attendance', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    try {
      const month =
        typeof req.query.month === 'string'
          ? req.query.month
          : new Date().toISOString().slice(0, 7);
      const targetId =
        typeof req.query.employeeId === 'string' && req.query.employeeId.trim()
          ? req.query.employeeId.trim()
          : hrActor!.id;
      const timesheet = store.getMonthlyTimesheet(targetId, month, hrSession!.tenantId, hrActor!);
      res.type('html').send(renderTimesheetView({ actor: hrActor!, timesheet }));
    } catch (err) {
      handleHrError(res, err);
    }
  });

  app.get('/approvals', requirePerm('requests:approve_subordinates'), (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
    const queue = store.getApprovalQueue(hrSession!.tenantId, hrActor!.id, {
      type: (typeFilter || undefined) as RequestType | undefined,
      status: (statusFilter || undefined) as RequestStatus | undefined,
    });
    res
      .type('html')
      .send(renderApprovalQueueView({ actor: hrActor!, queue, typeFilter, statusFilter }));
  });

  app.get('/documents', requireAuth, (req, res) => {
    const { hrSession, hrActor } = req as HrAuthRequest;
    res.type('html').send(
      renderDocumentsView({
        actor: hrActor!,
        documents: store.listDocumentsForViewer(hrSession!.tenantId, hrActor!),
      }),
    );
  });

  return app;
}
