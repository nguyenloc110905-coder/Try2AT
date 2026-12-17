/**
 * HRP-002 / HRP-006..025 / HRP-029 / HRP-032 / HRP-033 / HRP-036:
 * Tenant-isolated Corporate HR Portal data store.
 *
 * Security invariant:
 * - Every table/collection is partitioned by `tenantId`.
 * - No method ever accepts or returns rows belonging to a different tenant.
 */
import { createHash } from 'node:crypto';
import { safeEqual } from '../../core/crypto.ts';
import { hasHrPermission, normalizeHrRole, type FullEmployeeProfile, type HrRole } from './rbac.ts';

export class HrError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Department {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  costCenter: string;
  parentDepartmentId: string | null;
  headEmployeeId: string | null;
}

export interface Employee extends FullEmployeeProfile {
  passwordHash?: string;
}

export interface AttendanceRecord {
  id: number;
  tenantId: string;
  employeeId: string;
  date: string;
  checkInAt: number;
  checkOutAt?: number;
  workMinutes?: number;
  note?: string;
}

export interface MonthlyTimesheet {
  tenantId: string;
  employeeId: string;
  employeeName: string;
  month: string;
  totalDays: number;
  totalMinutes: number;
  totalHours: number;
  overtimeMinutes: number;
  records: AttendanceRecord[];
}

export type RequestType = 'leave' | 'business_trip' | 'procurement';
export type RequestStatus =
  'draft' | 'pending' | 'returned' | 'approved' | 'rejected' | 'cancelled';

export interface LeavePayload {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export interface BusinessTripPayload {
  destination: string;
  purpose: string;
  startDate: string;
  endDate: string;
  estimatedBudget: number;
}

export interface ProcurementItem {
  description: string;
  qty: number;
  unitPrice: number;
}

export interface ProcurementPayload {
  vendor: string;
  costCenter: string;
  justification: string;
  items: ProcurementItem[];
  totalAmount: number;
}

export interface ApprovalStep {
  stepIndex: number;
  approverId: string;
  approverRoleLabel: string;
  status: 'pending' | 'approved' | 'rejected' | 'returned';
  actedBy?: string;
  actedAsDelegateFor?: string;
  comment?: string;
  actedAt?: number;
}

export interface HrRequest {
  id: number;
  tenantId: string;
  employeeId: string;
  type: RequestType;
  title: string;
  status: RequestStatus;
  payload: LeavePayload | BusinessTripPayload | ProcurementPayload;
  approvalChain: ApprovalStep[];
  currentStepIndex: number;
  createdAt: number;
  updatedAt: number;
}

export interface ApprovalDelegation {
  id: number;
  tenantId: string;
  delegatorId: string;
  delegateId: string;
  startsAt: number;
  endsAt: number;
  reason: string;
  active: boolean;
  createdAt: number;
}

export interface HrDocument {
  id: number;
  tenantId: string;
  ownerEmployeeId: string | null;
  category: 'payslip' | 'policy' | 'handbook' | 'contract';
  title: string;
  period: string;
  summary: string;
  confidential: boolean;
  createdAt: number;
}

export interface HrAnnouncement {
  id: number;
  tenantId: string;
  tag: string;
  title: string;
  body: string;
  publishedAt: string;
}

export interface HrNotification {
  id: number;
  tenantId: string;
  recipientEmployeeId: string;
  kind:
    | 'approval_required'
    | 'request_approved'
    | 'request_rejected'
    | 'request_returned'
    | 'delegation';
  title: string;
  body: string;
  relatedRequestId?: number;
  read: boolean;
  createdAt: number;
}

export interface HrAuditEntry {
  id: number;
  tenantId: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: string;
  ts: number;
}

export interface HrDateRangeReport {
  tenantId: string;
  from: string;
  to: string;
  headcount: number;
  departments: number;
  attendanceEntries: number;
  totalAttendanceHours: number;
  requestsTotal: number;
  requestsByType: Record<RequestType, number>;
  requestsByStatus: Record<string, number>;
  procurementApprovedTotal: number;
}

export interface EmployeeInput {
  id: string;
  name: string;
  department: string;
  role?: HrRole;
  tenantId?: string;
  employeeCode?: string;
  email?: string;
  departmentId?: string;
  title?: string;
  location?: string;
  managerId?: string | null;
  status?: 'active' | 'on_leave' | 'inactive';
  bio?: string;
  phone?: string;
  startDate?: string;
  salaryBand?: string;
  taxId?: string;
  bankAccountLast4?: string;
  password?: string;
}

const DEFAULT_TENANT = 'default';
const MAX_IMPORT_ROWS = 200;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function hashHrPassword(password: string, salt = 'meridian-hr-v1'): string {
  return createHash('sha256').update(`${salt}:${password}`, 'utf8').digest('hex');
}

function isoDateFromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export class HrStore {
  private readonly departments = new Map<string, Department>();
  private readonly employees = new Map<string, Employee>();
  private readonly attendance: AttendanceRecord[] = [];
  private readonly requests: HrRequest[] = [];
  private readonly delegations: ApprovalDelegation[] = [];
  private readonly documents: HrDocument[] = [];
  private readonly announcements: HrAnnouncement[] = [];
  private readonly notifications: HrNotification[] = [];
  private readonly auditLogs: HrAuditEntry[] = [];
  private seq = 0;

  private nextId(): number {
    return ++this.seq;
  }

  private empKey(tenantId: string, employeeId: string): string {
    return `${tenantId}::${employeeId}`;
  }

  private deptKey(tenantId: string, departmentId: string): string {
    return `${tenantId}::${departmentId}`;
  }

  recordAudit(
    tenantId: string,
    actorId: string,
    action: string,
    targetType: string,
    targetId: string,
    detail: string,
  ): HrAuditEntry {
    const entry: HrAuditEntry = {
      id: this.nextId(),
      tenantId,
      actorId,
      action,
      targetType,
      targetId,
      detail,
      ts: Date.now(),
    };
    this.auditLogs.push(entry);
    return entry;
  }

  listAuditLogs(tenantId = DEFAULT_TENANT): HrAuditEntry[] {
    return this.auditLogs.filter((a) => a.tenantId === tenantId).reverse();
  }

  // ---------- Departments (HRP-006) ----------

  upsertDepartment(dept: Department): Department {
    this.departments.set(this.deptKey(dept.tenantId, dept.id), { ...dept });
    return dept;
  }

  getDepartment(id: string, tenantId = DEFAULT_TENANT): Department | null {
    return this.departments.get(this.deptKey(tenantId, id)) ?? null;
  }

  listDepartments(tenantId = DEFAULT_TENANT): Department[] {
    return [...this.departments.values()].filter((d) => d.tenantId === tenantId);
  }

  // ---------- Employees & Directory (HRP-006 / HRP-022 / HRP-024) ----------

  upsertEmployee(input: EmployeeInput): Employee {
    const tenantId = input.tenantId ?? DEFAULT_TENANT;
    const deptId =
      input.departmentId ?? `dept-${input.department.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    if (!this.departments.has(this.deptKey(tenantId, deptId))) {
      this.upsertDepartment({
        id: deptId,
        tenantId,
        code: input.department.slice(0, 4).toUpperCase(),
        name: input.department,
        costCenter: `CC-${deptId.slice(-4).toUpperCase()}`,
        parentDepartmentId: null,
        headEmployeeId: null,
      });
    }

    const existing = this.employees.get(this.empKey(tenantId, input.id));
    const emp: Employee = {
      id: input.id,
      tenantId,
      employeeCode: input.employeeCode ?? existing?.employeeCode ?? `EMP-${input.id.toUpperCase()}`,
      name: input.name,
      email:
        input.email ??
        existing?.email ??
        `${input.id.toLowerCase().replace(/[^a-z0-9._-]/g, '')}@meridian.corp`,
      departmentId: deptId,
      department: input.department,
      title: input.title ?? existing?.title ?? 'Staff Member',
      location: input.location ?? existing?.location ?? 'San Francisco, CA',
      managerId: input.managerId !== undefined ? input.managerId : (existing?.managerId ?? null),
      role: normalizeHrRole(input.role ?? existing?.role ?? 'employee'),
      status: input.status ?? existing?.status ?? 'active',
      bio: input.bio ?? existing?.bio ?? '',
      phone: input.phone ?? existing?.phone ?? '+1 (415) 555-0100',
      startDate: input.startDate ?? existing?.startDate ?? '2024-01-15',
      salaryBand: input.salaryBand ?? existing?.salaryBand ?? 'L4 ($110k-$130k)',
      taxId: input.taxId ?? existing?.taxId ?? 'SYN-000-0000',
      bankAccountLast4: input.bankAccountLast4 ?? existing?.bankAccountLast4 ?? '4242',
      passwordHash: input.password
        ? hashHrPassword(input.password)
        : (existing?.passwordHash ?? hashHrPassword('meridian2026')),
    };

    this.employees.set(this.empKey(tenantId, emp.id), emp);
    return emp;
  }

  getEmployee(id: string, tenantId = DEFAULT_TENANT): Employee | null {
    return this.employees.get(this.empKey(tenantId, id)) ?? null;
  }

  findEmployeeByEmail(email: string, tenantId = DEFAULT_TENANT): Employee | null {
    const target = email.trim().toLowerCase();
    for (const emp of this.employees.values()) {
      if (emp.tenantId === tenantId && emp.email.toLowerCase() === target) {
        return emp;
      }
    }
    return null;
  }

  authenticateEmployee(
    emailOrId: string,
    password: string,
    tenantId = DEFAULT_TENANT,
  ): Employee | null {
    const emp =
      this.findEmployeeByEmail(emailOrId, tenantId) ?? this.getEmployee(emailOrId.trim(), tenantId);
    if (!emp || !emp.passwordHash || emp.status === 'inactive') return null;
    const candidateHash = hashHrPassword(password);
    return safeEqual(emp.passwordHash, candidateHash) ? emp : null;
  }

  listEmployees(
    tenantId = DEFAULT_TENANT,
    filter?: { q?: string; department?: string; title?: string },
  ): Employee[] {
    let list = [...this.employees.values()].filter((e) => e.tenantId === tenantId);
    if (filter?.department) {
      const deptLower = filter.department.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.department.toLowerCase() === deptLower || e.departmentId.toLowerCase() === deptLower,
      );
    }
    if (filter?.title) {
      const titleLower = filter.title.trim().toLowerCase();
      list = list.filter((e) => e.title.toLowerCase().includes(titleLower));
    }
    if (filter?.q) {
      const qLower = filter.q.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(qLower) ||
          e.email.toLowerCase().includes(qLower) ||
          e.department.toLowerCase().includes(qLower) ||
          e.title.toLowerCase().includes(qLower) ||
          e.employeeCode.toLowerCase().includes(qLower),
      );
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  updateEmployeeProfile(
    tenantId: string,
    actor: Employee,
    targetId: string,
    patch: Partial<{
      name: string;
      department: string;
      title: string;
      location: string;
      managerId: string | null;
      role: HrRole;
      status: 'active' | 'on_leave' | 'inactive';
      bio: string;
      phone: string;
      salaryBand: string;
    }>,
  ): Employee {
    const target = this.getEmployee(targetId, tenantId);
    if (!target) throw new HrError(404, 'Không tìm thấy nhân viên.');

    const isSelf = actor.id === targetId;
    const canManage = hasHrPermission(actor.role, 'hr:manage_employees');
    if (!isSelf && !canManage) {
      throw new HrError(403, 'Không có quyền cập nhật hồ sơ nhân viên này.');
    }

    // Self-edit is limited to bio & phone only
    if (!canManage) {
      if (
        patch.department !== undefined ||
        patch.title !== undefined ||
        patch.managerId !== undefined ||
        patch.role !== undefined ||
        patch.status !== undefined ||
        patch.salaryBand !== undefined
      ) {
        throw new HrError(403, 'Nhân viên chỉ được tự cập nhật bio và số điện thoại.');
      }
    }

    if (patch.role !== undefined && patch.role !== target.role) {
      if (!hasHrPermission(actor.role, 'hr:change_roles')) {
        throw new HrError(403, 'Chỉ hr_admin được phép thay đổi vai trò nhân viên.');
      }
      target.role = normalizeHrRole(patch.role);
    }

    if (patch.name !== undefined && patch.name.trim())
      target.name = patch.name.trim().slice(0, 100);
    if (patch.department !== undefined && patch.department.trim()) {
      target.department = patch.department.trim().slice(0, 60);
      target.departmentId = `dept-${target.department.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    }
    if (patch.title !== undefined && patch.title.trim())
      target.title = patch.title.trim().slice(0, 100);
    if (patch.location !== undefined) target.location = patch.location.trim().slice(0, 80);
    if (patch.managerId !== undefined) {
      if (patch.managerId === target.id) {
        throw new HrError(400, 'Nhân viên không thể tự làm quản lý của chính mình.');
      }
      if (patch.managerId !== null && !this.getEmployee(patch.managerId, tenantId)) {
        throw new HrError(400, 'Quản lý chỉ định không tồn tại trong cùng tenant.');
      }
      target.managerId = patch.managerId;
    }
    if (patch.status !== undefined) target.status = patch.status;
    if (patch.bio !== undefined) target.bio = patch.bio.trim().slice(0, 500);
    if (patch.phone !== undefined) target.phone = patch.phone.trim().slice(0, 40);
    if (patch.salaryBand !== undefined && canManage) {
      target.salaryBand = patch.salaryBand.trim().slice(0, 60);
    }

    this.recordAudit(
      tenantId,
      actor.id,
      'employee.update',
      'employee',
      target.id,
      JSON.stringify(patch),
    );
    return target;
  }

  // ---------- Org Tree Queries (HRP-009) ----------

  getManager(employeeId: string, tenantId = DEFAULT_TENANT): Employee | null {
    const emp = this.getEmployee(employeeId, tenantId);
    if (!emp || !emp.managerId) return null;
    return this.getEmployee(emp.managerId, tenantId);
  }

  /** Ordered chain of managers from direct manager up to executive root (cycle-safe). */
  getAncestors(employeeId: string, tenantId = DEFAULT_TENANT): Employee[] {
    const chain: Employee[] = [];
    const seen = new Set<string>([employeeId]);
    let current = this.getManager(employeeId, tenantId);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      chain.push(current);
      current = current.managerId ? this.getEmployee(current.managerId, tenantId) : null;
    }
    return chain;
  }

  getDirectReports(managerId: string, tenantId = DEFAULT_TENANT): Employee[] {
    return this.listEmployees(tenantId).filter((e) => e.managerId === managerId);
  }

  /** All direct and indirect subordinates beneath `managerId` in the org tree. */
  getSubtree(managerId: string, tenantId = DEFAULT_TENANT): Employee[] {
    const result: Employee[] = [];
    const visited = new Set<string>([managerId]);
    const queue: string[] = [managerId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const child of this.getDirectReports(curr, tenantId)) {
        if (!visited.has(child.id)) {
          visited.add(child.id);
          result.push(child);
          queue.push(child.id);
        }
      }
    }
    return result;
  }

  getPeers(employeeId: string, tenantId = DEFAULT_TENANT): Employee[] {
    const emp = this.getEmployee(employeeId, tenantId);
    if (!emp) return [];
    return this.listEmployees(tenantId).filter(
      (e) => e.id !== emp.id && e.department === emp.department,
    );
  }

  isManagerOf(managerId: string, targetEmployeeId: string, tenantId = DEFAULT_TENANT): boolean {
    if (managerId === targetEmployeeId) return false;
    return this.getAncestors(targetEmployeeId, tenantId).some((a) => a.id === managerId);
  }

  // ---------- Structured Data Import (HRP-029) ----------

  /** HRP-029: Strict JSON import rejecting prototype pollution, formula injection, and oversized batches. */
  importEmployees(rows: unknown[], tenantId = DEFAULT_TENANT): { imported: number } {
    if (!Array.isArray(rows)) throw new HrError(400, 'Dữ liệu nhập phải là mảng.');
    if (rows.length > MAX_IMPORT_ROWS) {
      throw new HrError(400, `Vượt quá giới hạn nhập tối đa ${MAX_IMPORT_ROWS} bản ghi mỗi lượt.`);
    }

    const validated: EmployeeInput[] = [];
    for (const r of rows) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) {
        throw new HrError(400, 'Bản ghi nhân viên không hợp lệ.');
      }
      for (const k of Object.keys(r)) {
        if (FORBIDDEN_KEYS.has(k)) {
          throw new HrError(400, 'Phát hiện thuộc tính bị cấm trong dữ liệu nhập.');
        }
      }
      const rec = r as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id.trim() : '';
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      const department = typeof rec.department === 'string' ? rec.department.trim() : 'General';
      const title = typeof rec.title === 'string' ? rec.title.trim() : 'Staff Member';
      const role = normalizeHrRole(rec.role);
      const managerId =
        typeof rec.managerId === 'string' && rec.managerId.trim() ? rec.managerId.trim() : null;

      if (!id || !name) throw new HrError(400, 'Thiếu id hoặc name trong bản ghi.');
      if (!/^[a-zA-Z0-9_-]{1,40}$/.test(id)) {
        throw new HrError(400, `Mã nhân viên "${id}" không hợp lệ.`);
      }
      if (
        FORMULA_PREFIX_RE.test(name) ||
        FORMULA_PREFIX_RE.test(department) ||
        FORMULA_PREFIX_RE.test(title)
      ) {
        throw new HrError(400, 'Dữ liệu chứa tiền tố công thức không an toàn.');
      }

      validated.push({
        id,
        tenantId,
        name: name.slice(0, 100),
        department: department.slice(0, 60),
        title: title.slice(0, 100),
        role,
        managerId,
      });
    }

    for (const emp of validated) {
      this.upsertEmployee(emp);
    }
    return { imported: validated.length };
  }

  /** HRP-029: Strict CSV import (`id,name,department,role,title`). */
  importEmployeesFromCsv(csvText: string, tenantId = DEFAULT_TENANT): { imported: number } {
    if (typeof csvText !== 'string' || !csvText.trim()) {
      throw new HrError(400, 'Nội dung CSV trống.');
    }
    const lines = csvText
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new HrError(400, 'CSV cần có dòng tiêu đề và ít nhất một bản ghi.');
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    if (!headers.includes('id') || !headers.includes('name')) {
      throw new HrError(400, 'CSV thiếu cột bắt buộc id hoặc name.');
    }
    const rows: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length !== headers.length) {
        throw new HrError(400, `Dòng CSV ${i + 1} không khớp số cột tiêu đề.`);
      }
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      rows.push(obj);
    }
    return this.importEmployees(rows, tenantId);
  }

  // ---------- Attendance & Monthly Timesheets (HRP-008 / HRP-013 / HRP-014 / HRP-015) ----------

  checkIn(
    employeeId: string,
    now = Date.now(),
    tenantId = DEFAULT_TENANT,
    note?: string,
  ): AttendanceRecord {
    if (!this.getEmployee(employeeId, tenantId)) {
      throw new HrError(404, 'Không tìm thấy nhân viên.');
    }
    const open = this.attendance.find(
      (a) => a.tenantId === tenantId && a.employeeId === employeeId && !a.checkOutAt,
    );
    if (open) throw new HrError(400, 'Nhân viên đang trong ca làm việc.');
    const rec: AttendanceRecord = {
      id: this.nextId(),
      tenantId,
      employeeId,
      date: isoDateFromMs(now),
      checkInAt: now,
      note: note?.trim().slice(0, 200),
    };
    this.attendance.push(rec);
    return rec;
  }

  checkOut(employeeId: string, now = Date.now(), tenantId = DEFAULT_TENANT): AttendanceRecord {
    const open = this.attendance.find(
      (a) => a.tenantId === tenantId && a.employeeId === employeeId && !a.checkOutAt,
    );
    if (!open) throw new HrError(400, 'Chưa có lượt vào ca để chấm ra.');
    if (now < open.checkInAt) throw new HrError(400, 'Thời điểm chấm ra không hợp lệ.');
    open.checkOutAt = now;
    open.workMinutes = Math.max(0, Math.round((now - open.checkInAt) / 60_000));
    return open;
  }

  listAttendance(employeeId?: string, tenantId = DEFAULT_TENANT): AttendanceRecord[] {
    return this.attendance.filter(
      (a) => a.tenantId === tenantId && (!employeeId || a.employeeId === employeeId),
    );
  }

  /** HRP-014 / HRP-015: Monthly timesheet summary with strict subordinate/RBAC checks when called by viewer. */
  getMonthlyTimesheet(
    employeeId: string,
    yearMonth: string,
    tenantId = DEFAULT_TENANT,
    viewer?: Employee,
  ): MonthlyTimesheet {
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      throw new HrError(400, 'Tháng bảng công phải theo định dạng YYYY-MM.');
    }
    const target = this.getEmployee(employeeId, tenantId);
    if (!target) throw new HrError(404, 'Không tìm thấy nhân viên.');

    if (viewer) {
      const isSelf = viewer.id === target.id;
      const canViewAll = hasHrPermission(viewer.role, 'attendance:read_all');
      const canViewSub =
        hasHrPermission(viewer.role, 'attendance:read_subordinates') &&
        this.isManagerOf(viewer.id, target.id, tenantId);
      if (!isSelf && !canViewAll && !canViewSub) {
        throw new HrError(
          403,
          'Chỉ quản lý trực tiếp hoặc bộ phận nhân sự mới xem được bảng công này.',
        );
      }
    }

    const records = this.listAttendance(employeeId, tenantId).filter((r) =>
      r.date.startsWith(yearMonth),
    );
    const days = new Set(records.map((r) => r.date));
    let totalMinutes = 0;
    let overtimeMinutes = 0;
    const perDayMinutes = new Map<string, number>();

    for (const r of records) {
      const mins =
        r.workMinutes ??
        (r.checkOutAt ? Math.max(0, Math.round((r.checkOutAt - r.checkInAt) / 60_000)) : 0);
      totalMinutes += mins;
      perDayMinutes.set(r.date, (perDayMinutes.get(r.date) ?? 0) + mins);
    }
    for (const dayMins of perDayMinutes.values()) {
      if (dayMins > 480) overtimeMinutes += dayMins - 480;
    }

    return {
      tenantId,
      employeeId: target.id,
      employeeName: target.name,
      month: yearMonth,
      totalDays: days.size,
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 100) / 100,
      overtimeMinutes,
      records,
    };
  }

  // ---------- Approval Delegations (HRP-020) ----------

  createDelegation(params: {
    tenantId: string;
    delegatorId: string;
    delegateId: string;
    startsAt: number;
    endsAt: number;
    reason: string;
  }): ApprovalDelegation {
    const delegator = this.getEmployee(params.delegatorId, params.tenantId);
    const delegate = this.getEmployee(params.delegateId, params.tenantId);
    if (!delegator || !delegate) {
      throw new HrError(404, 'Không tìm thấy người uỷ quyền hoặc người được uỷ quyền.');
    }
    if (!hasHrPermission(delegator.role, 'requests:delegate')) {
      throw new HrError(403, 'Vai trò hiện tại không có quyền uỷ quyền duyệt.');
    }
    if (params.delegatorId === params.delegateId) {
      throw new HrError(400, 'Không thể tự uỷ quyền cho chính mình.');
    }
    if (params.endsAt <= params.startsAt) {
      throw new HrError(400, 'Thời điểm kết thúc uỷ quyền phải sau thời điểm bắt đầu.');
    }

    const del: ApprovalDelegation = {
      id: this.nextId(),
      tenantId: params.tenantId,
      delegatorId: params.delegatorId,
      delegateId: params.delegateId,
      startsAt: params.startsAt,
      endsAt: params.endsAt,
      reason: params.reason.trim().slice(0, 200),
      active: true,
      createdAt: Date.now(),
    };
    this.delegations.push(del);
    this.recordAudit(
      params.tenantId,
      params.delegatorId,
      'delegation.create',
      'delegation',
      String(del.id),
      `Delegated approvals to ${params.delegateId} (${new Date(params.startsAt).toISOString()} -> ${new Date(params.endsAt).toISOString()})`,
    );
    this.notify(
      params.tenantId,
      params.delegateId,
      'delegation',
      `Approval delegation from ${delegator.name}`,
      `${delegator.name} delegated approval authority to you: ${del.reason || 'Out of office'}`,
    );
    return del;
  }

  listDelegations(tenantId = DEFAULT_TENANT): ApprovalDelegation[] {
    return this.delegations.filter((d) => d.tenantId === tenantId);
  }

  /** Return all delegator IDs for whom `delegateId` currently holds an active, unexpired delegation. */
  getActiveDelegatorIdsFor(
    delegateId: string,
    tenantId = DEFAULT_TENANT,
    now = Date.now(),
  ): string[] {
    return this.delegations
      .filter(
        (d) =>
          d.tenantId === tenantId &&
          d.delegateId === delegateId &&
          d.active &&
          d.startsAt <= now &&
          d.endsAt >= now,
      )
      .map((d) => d.delegatorId);
  }

  // ---------- Multi-level Requests & Workflows (HRP-007 / HRP-016..021 / HRP-033) ----------

  private buildApprovalChain(
    tenantId: string,
    employeeId: string,
    type: RequestType,
    amount = 0,
  ): ApprovalStep[] {
    const ancestors = this.getAncestors(employeeId, tenantId);
    const steps: ApprovalStep[] = [];

    // Level 1: Direct manager (if any)
    if (ancestors[0]) {
      steps.push({
        stepIndex: steps.length,
        approverId: ancestors[0].id,
        approverRoleLabel: 'Direct Manager',
        status: 'pending',
      });
    }

    // Level 2: Next-level director/VP for business trips, procurement >= 1000, or multi-level leave
    if (ancestors[1] && (type !== 'leave' || ancestors.length >= 2)) {
      if (type === 'business_trip' || type === 'procurement') {
        steps.push({
          stepIndex: steps.length,
          approverId: ancestors[1].id,
          approverRoleLabel: 'Department Director',
          status: 'pending',
        });
      }
    }

    // Level 3: HR / Admin final approval for high-value procurement (>= 2500) or if employee has no manager
    if (steps.length === 0 || (type === 'procurement' && amount >= 2500)) {
      const hrCandidates = this.listEmployees(tenantId).filter(
        (e) =>
          e.id !== employeeId &&
          (e.role === 'hr_admin' || e.role === 'hr_staff') &&
          !steps.some((s) => s.approverId === e.id),
      );
      // Prefer People Ops / HR department head (hr_admin) before falling back to executive or hr_staff
      const hrApprover =
        hrCandidates.find((e) => e.department === 'People Ops' && e.role === 'hr_admin') ??
        hrCandidates.find((e) => e.department === 'People Ops') ??
        hrCandidates[0];
      if (hrApprover) {
        steps.push({
          stepIndex: steps.length,
          approverId: hrApprover.id,
          approverRoleLabel: 'HR / Finance Review',
          status: 'pending',
        });
      }
    }

    return steps;
  }

  private notify(
    tenantId: string,
    recipientEmployeeId: string,
    kind: HrNotification['kind'],
    title: string,
    body: string,
    relatedRequestId?: number,
  ): HrNotification {
    const note: HrNotification = {
      id: this.nextId(),
      tenantId,
      recipientEmployeeId,
      kind,
      title,
      body,
      relatedRequestId,
      read: false,
      createdAt: Date.now(),
    };
    this.notifications.push(note);
    return note;
  }

  listNotifications(employeeId: string, tenantId = DEFAULT_TENANT): HrNotification[] {
    return this.notifications
      .filter((n) => n.tenantId === tenantId && n.recipientEmployeeId === employeeId)
      .reverse();
  }

  markNotificationRead(
    notificationId: number,
    employeeId: string,
    tenantId = DEFAULT_TENANT,
  ): HrNotification {
    const n = this.notifications.find(
      (item) =>
        item.id === notificationId &&
        item.tenantId === tenantId &&
        item.recipientEmployeeId === employeeId,
    );
    if (!n) throw new HrError(404, 'Không tìm thấy thông báo.');
    n.read = true;
    return n;
  }

  createLeaveRequest(tenantId: string, employeeId: string, payload: LeavePayload): HrRequest {
    const emp = this.getEmployee(employeeId, tenantId);
    if (!emp) throw new HrError(404, 'Không tìm thấy nhân viên.');
    if (!payload.startDate || !payload.endDate || payload.endDate < payload.startDate) {
      throw new HrError(400, 'Khoảng ngày nghỉ phép không hợp lệ.');
    }
    const chain = this.buildApprovalChain(tenantId, employeeId, 'leave');
    const now = Date.now();
    const req: HrRequest = {
      id: this.nextId(),
      tenantId,
      employeeId,
      type: 'leave',
      title: `${payload.leaveType}: ${payload.startDate} → ${payload.endDate}`,
      status: chain.length > 0 ? 'pending' : 'approved',
      payload: {
        leaveType: payload.leaveType.trim().slice(0, 60) || 'Annual Leave',
        startDate: payload.startDate.trim(),
        endDate: payload.endDate.trim(),
        reason: payload.reason.trim().slice(0, 500),
      },
      approvalChain: chain,
      currentStepIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.requests.push(req);
    if (chain[0]) {
      this.notify(
        tenantId,
        chain[0].approverId,
        'approval_required',
        `Leave request awaiting approval (#${req.id})`,
        `${emp.name} submitted ${req.title}`,
        req.id,
      );
    }
    return req;
  }

  createBusinessTripRequest(
    tenantId: string,
    employeeId: string,
    payload: BusinessTripPayload,
  ): HrRequest {
    const emp = this.getEmployee(employeeId, tenantId);
    if (!emp) throw new HrError(404, 'Không tìm thấy nhân viên.');
    if (!payload.destination.trim() || !payload.startDate || !payload.endDate) {
      throw new HrError(400, 'Thiếu thông tin điểm đến hoặc ngày công tác.');
    }
    if (payload.estimatedBudget < 0 || !Number.isFinite(payload.estimatedBudget)) {
      throw new HrError(400, 'Dự toán kinh phí công tác không hợp lệ.');
    }
    const chain = this.buildApprovalChain(
      tenantId,
      employeeId,
      'business_trip',
      payload.estimatedBudget,
    );
    const now = Date.now();
    const req: HrRequest = {
      id: this.nextId(),
      tenantId,
      employeeId,
      type: 'business_trip',
      title: `Business Trip: ${payload.destination.trim()} (${payload.startDate})`,
      status: chain.length > 0 ? 'pending' : 'approved',
      payload: {
        destination: payload.destination.trim().slice(0, 120),
        purpose: payload.purpose.trim().slice(0, 500),
        startDate: payload.startDate.trim(),
        endDate: payload.endDate.trim(),
        estimatedBudget: Math.round(payload.estimatedBudget * 100) / 100,
      },
      approvalChain: chain,
      currentStepIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.requests.push(req);
    if (chain[0]) {
      this.notify(
        tenantId,
        chain[0].approverId,
        'approval_required',
        `Business trip request awaiting approval (#${req.id})`,
        `${emp.name} requested travel to ${payload.destination}`,
        req.id,
      );
    }
    return req;
  }

  createProcurementRequest(
    tenantId: string,
    employeeId: string,
    payload: Omit<ProcurementPayload, 'totalAmount'>,
  ): HrRequest {
    const emp = this.getEmployee(employeeId, tenantId);
    if (!emp) throw new HrError(404, 'Không tìm thấy nhân viên.');
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new HrError(400, 'Đơn mua sắm cần ít nhất một hạng mục.');
    }
    let totalAmount = 0;
    const cleanItems: ProcurementItem[] = [];
    for (const item of payload.items) {
      if (!item.description?.trim() || item.qty <= 0 || item.unitPrice < 0) {
        throw new HrError(400, 'Hạng mục mua sắm không hợp lệ.');
      }
      totalAmount += item.qty * item.unitPrice;
      cleanItems.push({
        description: item.description.trim().slice(0, 140),
        qty: Math.round(item.qty),
        unitPrice: Math.round(item.unitPrice * 100) / 100,
      });
    }
    totalAmount = Math.round(totalAmount * 100) / 100;

    const chain = this.buildApprovalChain(tenantId, employeeId, 'procurement', totalAmount);
    const now = Date.now();
    const req: HrRequest = {
      id: this.nextId(),
      tenantId,
      employeeId,
      type: 'procurement',
      title: `Procurement: ${payload.vendor.trim() || 'Vendor'} ($${totalAmount.toFixed(2)})`,
      status: chain.length > 0 ? 'pending' : 'approved',
      payload: {
        vendor: payload.vendor.trim().slice(0, 100) || 'Approved Vendor',
        costCenter: payload.costCenter.trim().slice(0, 40) || 'CC-GEN',
        justification: payload.justification.trim().slice(0, 500),
        items: cleanItems,
        totalAmount,
      },
      approvalChain: chain,
      currentStepIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.requests.push(req);
    if (chain[0]) {
      this.notify(
        tenantId,
        chain[0].approverId,
        'approval_required',
        `Procurement request awaiting approval (#${req.id})`,
        `${emp.name} requested $${totalAmount.toFixed(2)} (${req.title})`,
        req.id,
      );
    }
    return req;
  }

  getRequest(requestId: number, tenantId = DEFAULT_TENANT): HrRequest | null {
    return this.requests.find((r) => r.id === requestId && r.tenantId === tenantId) ?? null;
  }

  updateOwnRequest(
    tenantId: string,
    employeeId: string,
    requestId: number,
    patch: { title?: string; reason?: string; startDate?: string; endDate?: string },
  ): HrRequest {
    const req = this.getRequest(requestId, tenantId);
    if (!req) throw new HrError(404, 'Không tìm thấy đơn từ.');
    if (req.employeeId !== employeeId) {
      throw new HrError(403, 'Chỉ người tạo đơn được phép chỉnh sửa đơn này.');
    }
    if (req.status !== 'pending' && req.status !== 'returned' && req.status !== 'draft') {
      throw new HrError(400, 'Chỉ sửa được đơn đang chờ duyệt hoặc bị trả lại.');
    }
    if (patch.title?.trim()) req.title = patch.title.trim().slice(0, 140);
    if (req.type === 'leave') {
      const lp = req.payload as LeavePayload;
      if (patch.reason !== undefined) lp.reason = patch.reason.trim().slice(0, 500);
      if (patch.startDate) lp.startDate = patch.startDate;
      if (patch.endDate) lp.endDate = patch.endDate;
    }
    // Resubmitting a returned request puts it back into pending at the returned step
    if (req.status === 'returned') {
      req.status = 'pending';
      const step = req.approvalChain[req.currentStepIndex];
      if (step) {
        step.status = 'pending';
        this.notify(
          tenantId,
          step.approverId,
          'approval_required',
          `Revised request resubmitted (#${req.id})`,
          `Request "${req.title}" was revised and resubmitted for approval.`,
          req.id,
        );
      }
    }
    req.updatedAt = Date.now();
    return req;
  }

  cancelOwnRequest(tenantId: string, employeeId: string, requestId: number): HrRequest {
    const req = this.getRequest(requestId, tenantId);
    if (!req) throw new HrError(404, 'Không tìm thấy đơn từ.');
    if (req.employeeId !== employeeId) {
      throw new HrError(403, 'Chỉ người tạo đơn được phép huỷ đơn này.');
    }
    if (req.status === 'approved' || req.status === 'cancelled') {
      throw new HrError(400, 'Không thể huỷ đơn đã hoàn tất hoặc đã huỷ.');
    }
    req.status = 'cancelled';
    req.updatedAt = Date.now();
    return req;
  }

  listRequestsForViewer(
    tenantId: string,
    viewer: Employee,
    filter?: { type?: RequestType; status?: RequestStatus; mineOnly?: boolean },
  ): HrRequest[] {
    const canViewAll = hasHrPermission(viewer.role, 'requests:read_all');
    const subordinateIds = new Set(this.getSubtree(viewer.id, tenantId).map((e) => e.id));
    const delegatedFor = new Set(this.getActiveDelegatorIdsFor(viewer.id, tenantId));

    return this.requests
      .filter((r) => {
        if (r.tenantId !== tenantId) return false;
        if (filter?.mineOnly && r.employeeId !== viewer.id) return false;
        if (filter?.type && r.type !== filter.type) return false;
        if (filter?.status && r.status !== filter.status) return false;
        if (canViewAll) return true;
        if (r.employeeId === viewer.id) return true;
        if (subordinateIds.has(r.employeeId)) return true;
        const step = r.approvalChain[r.currentStepIndex];
        if (step && (step.approverId === viewer.id || delegatedFor.has(step.approverId))) {
          return true;
        }
        return false;
      })
      .reverse();
  }

  /** HRP-021: Approval queue for manager/approver (including active delegations), filterable by type & status. */
  getApprovalQueue(
    tenantId: string,
    approverId: string,
    filter?: { type?: RequestType; status?: RequestStatus },
    now = Date.now(),
  ): HrRequest[] {
    const delegatedFor = new Set(this.getActiveDelegatorIdsFor(approverId, tenantId, now));
    return this.requests
      .filter((r) => {
        if (r.tenantId !== tenantId) return false;
        if (filter?.type && r.type !== filter.type) return false;
        if (filter?.status && r.status !== filter.status) return false;
        const step = r.approvalChain[r.currentStepIndex];
        if (!step) return false;
        return step.approverId === approverId || delegatedFor.has(step.approverId);
      })
      .reverse();
  }

  /** HRP-019 / HRP-020: Approve, reject, or return a request at the current step in the org-tree chain. */
  actOnRequest(params: {
    tenantId: string;
    actorId: string;
    requestId: number;
    action: 'approve' | 'reject' | 'return';
    comment?: string;
    now?: number;
  }): HrRequest {
    const now = params.now ?? Date.now();
    const req = this.getRequest(params.requestId, params.tenantId);
    if (!req) throw new HrError(404, 'Không tìm thấy đơn từ.');
    if (req.status !== 'pending') {
      throw new HrError(400, 'Đơn từ không ở trạng thái chờ duyệt.');
    }

    const step = req.approvalChain[req.currentStepIndex];
    if (!step) throw new HrError(400, 'Không có bước duyệt hợp lệ.');

    const delegatedFor = this.getActiveDelegatorIdsFor(params.actorId, params.tenantId, now);
    const isDirectApprover = step.approverId === params.actorId;
    const isDelegate = delegatedFor.includes(step.approverId);

    if (!isDirectApprover && !isDelegate) {
      throw new HrError(
        403,
        'Bạn không phải người duyệt (hoặc người được uỷ quyền hợp lệ) ở bước này.',
      );
    }

    step.actedBy = params.actorId;
    if (isDelegate && !isDirectApprover) {
      step.actedAsDelegateFor = step.approverId;
    }
    step.comment = params.comment?.trim().slice(0, 300);
    step.actedAt = now;

    if (params.action === 'approve') {
      step.status = 'approved';
      const nextStep = req.approvalChain[req.currentStepIndex + 1];
      if (nextStep) {
        req.currentStepIndex += 1;
        this.notify(
          params.tenantId,
          nextStep.approverId,
          'approval_required',
          `Escalated request awaiting approval (#${req.id})`,
          `Request "${req.title}" passed step ${step.stepIndex + 1} and requires your approval.`,
          req.id,
        );
      } else {
        req.status = 'approved';
        this.notify(
          params.tenantId,
          req.employeeId,
          'request_approved',
          `Request #${req.id} approved`,
          `Your request "${req.title}" has been fully approved.`,
          req.id,
        );
      }
    } else if (params.action === 'reject') {
      step.status = 'rejected';
      req.status = 'rejected';
      this.notify(
        params.tenantId,
        req.employeeId,
        'request_rejected',
        `Request #${req.id} rejected`,
        `Your request "${req.title}" was rejected: ${step.comment || 'No comment'}`,
        req.id,
      );
    } else {
      step.status = 'returned';
      req.status = 'returned';
      this.notify(
        params.tenantId,
        req.employeeId,
        'request_returned',
        `Request #${req.id} returned for revision`,
        `Your request "${req.title}" was returned: ${step.comment || 'Please update details'}`,
        req.id,
      );
    }

    req.updatedAt = now;
    this.recordAudit(
      params.tenantId,
      params.actorId,
      `request.${params.action}`,
      'request',
      String(req.id),
      isDelegate && !isDirectApprover
        ? `Acted as delegate for ${step.approverId} at step ${step.stepIndex}`
        : `Acted at step ${step.stepIndex}`,
    );
    return req;
  }

  // ---------- Documents & Payslips ----------

  addDocument(doc: Omit<HrDocument, 'id' | 'createdAt'> & { createdAt?: number }): HrDocument {
    const entry: HrDocument = {
      id: this.nextId(),
      tenantId: doc.tenantId,
      ownerEmployeeId: doc.ownerEmployeeId,
      category: doc.category,
      title: doc.title,
      period: doc.period,
      summary: doc.summary,
      confidential: doc.confidential,
      createdAt: doc.createdAt ?? Date.now(),
    };
    this.documents.push(entry);
    return entry;
  }

  listDocumentsForViewer(tenantId: string, viewer: Employee, category?: string): HrDocument[] {
    const canViewAllPayslips = hasHrPermission(viewer.role, 'documents:read_all_payslips');
    return this.documents
      .filter((d) => {
        if (d.tenantId !== tenantId) return false;
        if (category && d.category !== category) return false;
        if (!d.confidential) return true;
        return canViewAllPayslips || d.ownerEmployeeId === viewer.id;
      })
      .reverse();
  }

  getDocumentForViewer(docId: number, tenantId: string, viewer: Employee): HrDocument | null {
    const doc = this.documents.find((d) => d.id === docId && d.tenantId === tenantId);
    if (!doc) return null;
    if (!doc.confidential) return doc;
    const canViewAll = hasHrPermission(viewer.role, 'documents:read_all_payslips');
    if (canViewAll || doc.ownerEmployeeId === viewer.id) return doc;
    throw new HrError(403, 'Bạn không có quyền xem tài liệu/phiếu lương bảo mật này.');
  }

  // ---------- Announcements ----------

  addAnnouncement(a: Omit<HrAnnouncement, 'id'>): HrAnnouncement {
    const entry: HrAnnouncement = { id: this.nextId(), ...a };
    this.announcements.push(entry);
    return entry;
  }

  listAnnouncements(tenantId = DEFAULT_TENANT): HrAnnouncement[] {
    return this.announcements.filter((a) => a.tenantId === tenantId).reverse();
  }

  // ---------- Reporting (HRP-025) ----------

  generateReport(tenantId: string, from: string, to: string): HrDateRangeReport {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) {
      throw new HrError(400, 'Khoảng ngày báo cáo không hợp lệ (YYYY-MM-DD).');
    }

    const employees = this.listEmployees(tenantId);
    const departments = new Set(employees.map((e) => e.department));
    const att = this.listAttendance(undefined, tenantId).filter(
      (a) => a.date >= from && a.date <= to,
    );
    const totalMinutes = att.reduce((acc, r) => acc + (r.workMinutes ?? 0), 0);

    const fromMs = Date.parse(`${from}T00:00:00.000Z`);
    const toMs = Date.parse(`${to}T23:59:59.999Z`);
    const reqs = this.requests.filter(
      (r) => r.tenantId === tenantId && r.createdAt >= fromMs && r.createdAt <= toMs,
    );

    const requestsByType: Record<RequestType, number> = {
      leave: 0,
      business_trip: 0,
      procurement: 0,
    };
    const requestsByStatus: Record<string, number> = {};
    let procurementApprovedTotal = 0;

    for (const r of reqs) {
      requestsByType[r.type] += 1;
      requestsByStatus[r.status] = (requestsByStatus[r.status] ?? 0) + 1;
      if (r.type === 'procurement' && r.status === 'approved') {
        procurementApprovedTotal += (r.payload as ProcurementPayload).totalAmount;
      }
    }

    return {
      tenantId,
      from,
      to,
      headcount: employees.length,
      departments: departments.size,
      attendanceEntries: att.length,
      totalAttendanceHours: Math.round((totalMinutes / 60) * 100) / 100,
      requestsTotal: reqs.length,
      requestsByType,
      requestsByStatus,
      procurementApprovedTotal: Math.round(procurementApprovedTotal * 100) / 100,
    };
  }
}
