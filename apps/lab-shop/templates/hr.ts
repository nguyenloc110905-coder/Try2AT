import type { Router } from 'express';
import type { LabContext, LabReq } from '../context.ts';
import type { Db } from '../tenant.ts';
import {
  renderDepartmentBanner,
  renderEmployeeAvatar,
  renderHeroIllustration,
} from '../artwork.ts';
import { escHtml } from '../ui.ts';
import { buildPdfDocument } from '../../hr-portal/pdf.ts';

export interface HrEmployeeRow {
  id: number;
  tenant_id: string;
  employee_code: string;
  full_name: string;
  email: string;
  department: string;
  title: string;
  location: string;
  manager_name: string;
  phone: string;
  start_date: string;
  bio: string;
  status: string;
}

export interface HrDocumentRow {
  id: number;
  tenant_id: string;
  owner_employee_id: number | null;
  category: string;
  title: string;
  period: string;
  summary: string;
  confidential: number;
  created_at: number;
}

export interface HrLeaveRequestRow {
  id: number;
  tenant_id: string;
  employee_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  created_at: number;
}

export interface HrAttendanceRow {
  id: number;
  tenant_id: string;
  employee_name: string;
  work_date: string;
  check_in_at: number;
  check_out_at: number | null;
  note: string;
}

export const HR_SCHEMA = `
CREATE TABLE IF NOT EXISTS hr_employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  employee_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  department TEXT NOT NULL,
  title TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT 'San Francisco, CA',
  manager_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '2023-01-15',
  bio TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active'
);
CREATE TABLE IF NOT EXISTS hr_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  owner_employee_id INTEGER DEFAULT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  confidential INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hr_leave_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  reviewer_name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hr_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  work_date TEXT NOT NULL,
  check_in_at INTEGER NOT NULL,
  check_out_at INTEGER DEFAULT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_hr_employees_tenant ON hr_employees(tenant_id, department);
CREATE INDEX IF NOT EXISTS idx_hr_documents_tenant ON hr_documents(tenant_id, category);
CREATE INDEX IF NOT EXISTS idx_hr_leave_tenant ON hr_leave_requests(tenant_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_hr_attendance_tenant ON hr_attendance(tenant_id, id DESC);
`;

export function migrateHr(db: Db): void {
  db.exec(HR_SCHEMA);
}

const DEFAULT_EMPLOYEES: Omit<HrEmployeeRow, 'id' | 'tenant_id'>[] = [
  {
    employee_code: 'EMP-1001',
    full_name: 'Alice Nguyen',
    email: 'alice.nguyen@meridian.corp',
    department: 'Security',
    title: 'Senior Application Security Engineer',
    location: 'San Francisco, CA',
    manager_name: 'Marcus Vance',
    phone: '+1 (415) 555-0142',
    start_date: '2022-04-11',
    bio: 'Leads threat modeling, secure SDLC reviews, and internal red-team training across product teams.',
    status: 'Active',
  },
  {
    employee_code: 'EMP-1002',
    full_name: 'Marcus Vance',
    email: 'marcus.vance@meridian.corp',
    department: 'Engineering',
    title: 'VP of Platform Engineering',
    location: 'San Francisco, CA',
    manager_name: 'Executive Board',
    phone: '+1 (415) 555-0109',
    start_date: '2020-02-03',
    bio: 'Oversees core cloud infrastructure, reliability engineering, and developer experience.',
    status: 'Active',
  },
  {
    employee_code: 'EMP-1003',
    full_name: 'Elena Rostova',
    email: 'elena.rostova@meridian.corp',
    department: 'People Ops',
    title: 'Director of People Operations',
    location: 'New York, NY',
    manager_name: 'Executive Board',
    phone: '+1 (212) 555-0174',
    start_date: '2021-06-14',
    bio: 'Manages global benefits, onboarding programs, compensation bands, and workplace compliance.',
    status: 'Active',
  },
  {
    employee_code: 'EMP-1004',
    full_name: 'David Kim',
    email: 'david.kim@meridian.corp',
    department: 'Finance',
    title: 'Corporate Controller',
    location: 'Austin, TX',
    manager_name: 'Elena Rostova',
    phone: '+1 (512) 555-0188',
    start_date: '2021-10-01',
    bio: 'Responsible for payroll operations, quarterly audits, and enterprise vendor controls.',
    status: 'Active',
  },
  {
    employee_code: 'EMP-1005',
    full_name: 'Priya Patel',
    email: 'priya.patel@meridian.corp',
    department: 'Engineering',
    title: 'Staff Distributed Systems Engineer',
    location: 'Seattle, WA',
    manager_name: 'Marcus Vance',
    phone: '+1 (206) 555-0193',
    start_date: '2023-01-09',
    bio: 'Designs multi-region event pipelines and tenant isolation layers for enterprise customers.',
    status: 'Active',
  },
  {
    employee_code: 'EMP-1006',
    full_name: 'Jordan Lee',
    email: 'jordan.lee@meridian.corp',
    department: 'Legal',
    title: 'Privacy & Compliance Counsel',
    location: 'New York, NY',
    manager_name: 'Executive Board',
    phone: '+1 (212) 555-0161',
    start_date: '2022-09-19',
    bio: 'Advises engineering and HR teams on SOC 2, GDPR, and employee data governance.',
    status: 'On Leave',
  },
];

const DEFAULT_DOCUMENTS: Omit<
  HrDocumentRow,
  'id' | 'tenant_id' | 'owner_employee_id' | 'created_at'
>[] = [
  {
    category: 'Payslip',
    title: 'Monthly Payroll Statement — Current Cycle',
    period: '2026-Q1',
    summary:
      'Gross earnings, federal/state tax withholdings, 401(k) deferral, and net direct deposit.',
    confidential: 1,
  },
  {
    category: 'Payslip',
    title: 'Annual Compensation & Equity Summary',
    period: 'FY 2025',
    summary: 'Base salary history, annual bonus payout, and vested RSU schedule.',
    confidential: 1,
  },
  {
    category: 'Policy',
    title: 'Information Security & Acceptable Use Policy',
    period: 'v4.2',
    summary: 'Mandatory device encryption, hardware MFA, and customer data handling standards.',
    confidential: 0,
  },
  {
    category: 'Policy',
    title: 'Hybrid & Remote Work Guidelines',
    period: 'v2.8',
    summary: 'Home-office stipend eligibility, travel reimbursement, and core collaboration hours.',
    confidential: 0,
  },
  {
    category: 'Handbook',
    title: 'Global Employee Benefits & Leave Handbook',
    period: '2026 Edition',
    summary:
      'Medical/dental coverage tiers, PTO accrual rates, parental leave, and wellness credits.',
    confidential: 0,
  },
];

const ANNOUNCEMENTS = [
  {
    tag: 'People Ops',
    date: '2026-03-10',
    title: 'Q2 Performance Check-Ins Open Next Monday',
    body: 'Self-reflections and peer feedback windows remain open for two weeks inside the HR portal.',
  },
  {
    tag: 'Security',
    date: '2026-03-04',
    title: 'Hardware Security Key Enrollment Reminder',
    body: 'All corporate intranet and SSO accounts require FIDO2 passkeys or YubiKey enrollment by month end.',
  },
  {
    tag: 'Workplace',
    date: '2026-02-25',
    title: 'Updated Parental & Wellness Leave Policy',
    body: 'Review the 2026 Global Employee Benefits Handbook in the Documents tab for expanded paid leave allowances.',
  },
];

/** Populate default corporate intranet data for a tenant if not yet seeded. */
export function ensureHrSeed(db: Db, tenantId: string): void {
  migrateHr(db);
  const existing = db
    .prepare('SELECT COUNT(*) AS cnt FROM hr_employees WHERE tenant_id = ?')
    .get(tenantId) as { cnt: number };
  if (existing.cnt > 0) return;

  const insEmp = db.prepare(
    `INSERT INTO hr_employees(
      tenant_id, employee_code, full_name, email, department, title,
      location, manager_name, phone, start_date, bio, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  let firstEmpId: number | null = null;
  for (const e of DEFAULT_EMPLOYEES) {
    const res = insEmp.run(
      tenantId,
      e.employee_code,
      e.full_name,
      e.email,
      e.department,
      e.title,
      e.location,
      e.manager_name,
      e.phone,
      e.start_date,
      e.bio,
      e.status,
    );
    if (firstEmpId === null) firstEmpId = Number(res.lastInsertRowid);
  }

  const now = Date.now();
  const insDoc = db.prepare(
    `INSERT INTO hr_documents(
      tenant_id, owner_employee_id, category, title, period, summary, confidential, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  DEFAULT_DOCUMENTS.forEach((d, idx) => {
    insDoc.run(
      tenantId,
      d.confidential ? firstEmpId : null,
      d.category,
      d.title,
      d.period,
      d.summary,
      d.confidential,
      now - idx * 86_400_000,
    );
  });

  const insLeave = db.prepare(
    `INSERT INTO hr_leave_requests(
      tenant_id, employee_name, leave_type, start_date, end_date, reason, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insLeave.run(
    tenantId,
    'Alice Nguyen',
    'Annual Leave',
    '2026-04-14',
    '2026-04-17',
    'Spring family trip',
    'Approved',
    now - 86_400_000 * 3,
  );
  insLeave.run(
    tenantId,
    'Jordan Lee',
    'Parental Leave',
    '2026-03-01',
    '2026-03-31',
    'Scheduled parental leave',
    'Approved',
    now - 86_400_000 * 10,
  );
}

export function registerHrTemplate(router: Router, ctx: LabContext): void {
  const bp = ctx.basePath;

  const hrNav = (hasActor: boolean) => [
    { href: `${bp}/`, label: 'Dashboard', key: 'home' },
    { href: `${bp}/directory`, label: 'Directory', key: 'directory' },
    { href: `${bp}/org`, label: 'Org Chart', key: 'org' },
    { href: `${bp}/attendance`, label: 'Attendance', key: 'attendance' },
    { href: `${bp}/documents`, label: 'Documents', key: 'documents' },
    { href: `${bp}/leave`, label: 'Leave', key: 'leave' },
    ...ctx.extraNav,
    ...(hasActor ? [{ href: `${bp}/account`, label: 'My Account', key: 'account' }] : []),
  ];

  // Intranet Dashboard: Quick stats + company announcements + workspace links
  router.get('/', (req, res) => {
    const s = ctx.getSess(req);
    const db = s ? ctx.tenants.open(s.tenant) : null;
    const actor = db ? ctx.loadActor(db, s?.actor) : null;

    let employeeCount = DEFAULT_EMPLOYEES.length;
    let deptCount = new Set(DEFAULT_EMPLOYEES.map((e) => e.department)).size;
    let docCount = DEFAULT_DOCUMENTS.length;
    let leaveCount = 2;

    if (db && s) {
      ensureHrSeed(db, s.tenant);
      employeeCount = (
        db
          .prepare('SELECT COUNT(*) AS cnt FROM hr_employees WHERE tenant_id = ?')
          .get(s.tenant) as { cnt: number }
      ).cnt;
      deptCount = (
        db
          .prepare('SELECT COUNT(DISTINCT department) AS cnt FROM hr_employees WHERE tenant_id = ?')
          .get(s.tenant) as { cnt: number }
      ).cnt;
      docCount = (
        db
          .prepare('SELECT COUNT(*) AS cnt FROM hr_documents WHERE tenant_id = ?')
          .get(s.tenant) as { cnt: number }
      ).cnt;
      leaveCount = (
        db
          .prepare('SELECT COUNT(*) AS cnt FROM hr_leave_requests WHERE tenant_id = ?')
          .get(s.tenant) as { cnt: number }
      ).cnt;
    }

    const announcementsHtml = ANNOUNCEMENTS.map(
      (a) => `<article style="padding:0.85rem 0;border-bottom:1px solid var(--border)">
        <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.25rem">
          <span class="badge">${escHtml(a.tag)}</span>
          <span style="font-size:0.8rem;color:var(--muted)">${escHtml(a.date)}</span>
        </div>
        <h3 style="margin:0 0 0.25rem;font-size:1rem">${escHtml(a.title)}</h3>
        <p style="margin:0;color:var(--muted);font-size:0.9rem">${escHtml(a.body)}</p>
      </article>`,
    ).join('');

    const body = `
      <section class="hero">
        <div class="hero-content">
          <h1>${escHtml(ctx.theme.brand)} Intranet</h1>
          <p>${escHtml(ctx.theme.tagline)}</p>
          <form class="search-bar" method="get" action="${escHtml(bp)}/directory" style="margin-top:0.65rem">
            <input type="search" name="q" placeholder="Find a colleague or department..." aria-label="Search employee directory" />
            <button class="btn" type="submit">Directory</button>
          </form>
        </div>
        <div class="hero-visual" aria-hidden="true">${renderHeroIllustration(ctx.theme.id ?? 'corporate')}</div>
      </section>

      <section class="grid" style="margin-bottom:1.5rem">
        <div class="panel" style="margin-bottom:0">
          <span class="card-cat">Headcount</span>
          <div style="font-size:1.9rem;font-weight:800;margin:0.25rem 0">${employeeCount}</div>
          <p style="margin:0;color:var(--muted);font-size:0.85rem">Active directory profiles</p>
        </div>
        <div class="panel" style="margin-bottom:0">
          <span class="card-cat">Departments</span>
          <div style="font-size:1.9rem;font-weight:800;margin:0.25rem 0">${deptCount}</div>
          <p style="margin:0;color:var(--muted);font-size:0.85rem">Global business units</p>
        </div>
        <div class="panel" style="margin-bottom:0">
          <span class="card-cat">Documents</span>
          <div style="font-size:1.9rem;font-weight:800;margin:0.25rem 0">${docCount}</div>
          <p style="margin:0;color:var(--muted);font-size:0.85rem">Payslips &amp; HR policies</p>
        </div>
        <div class="panel" style="margin-bottom:0">
          <span class="card-cat">Leave Requests</span>
          <div style="font-size:1.9rem;font-weight:800;margin:0.25rem 0">${leaveCount}</div>
          <p style="margin:0;color:var(--muted);font-size:0.85rem">Submitted this quarter</p>
        </div>
      </section>

      <div class="two-col">
        <section class="panel">
          <h2>Company Announcements</h2>
          ${announcementsHtml}
        </section>
        <section class="panel">
          <h2>Quick Workplace Actions</h2>
          <p style="color:var(--muted);font-size:0.9rem">Access employee records, download payroll documents, or submit time-off requests.</p>
          <div style="display:flex;flex-direction:column;gap:0.65rem;margin-top:1rem">
            <a class="btn" href="${escHtml(bp)}/directory">Browse Employee Directory →</a>
            <a class="btn btn-secondary" href="${escHtml(bp)}/documents">View Payslips &amp; HR Policies</a>
            <a class="btn btn-secondary" href="${escHtml(bp)}/leave">Request Time Off / Leave</a>
          </div>
        </section>
      </div>
    `;

    ctx.navItems = hrNav(Boolean(actor));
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

  // Searchable Employee Directory
  router.get('/directory', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const dept = typeof req.query.dept === 'string' ? req.query.dept.trim() : '';

    const departments = (
      db
        .prepare(
          'SELECT DISTINCT department FROM hr_employees WHERE tenant_id = ? ORDER BY department',
        )
        .all(s.tenant) as { department: string }[]
    ).map((r) => r.department);

    let employees: HrEmployeeRow[];
    if (dept && q) {
      employees = db
        .prepare(
          `SELECT * FROM hr_employees
           WHERE tenant_id = ? AND department = ?
             AND (full_name LIKE ? OR title LIKE ? OR email LIKE ? OR employee_code LIKE ?)
           ORDER BY full_name`,
        )
        .all(s.tenant, dept, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`) as HrEmployeeRow[];
    } else if (dept) {
      employees = db
        .prepare(
          'SELECT * FROM hr_employees WHERE tenant_id = ? AND department = ? ORDER BY full_name',
        )
        .all(s.tenant, dept) as HrEmployeeRow[];
    } else if (q) {
      employees = db
        .prepare(
          `SELECT * FROM hr_employees
           WHERE tenant_id = ?
             AND (full_name LIKE ? OR title LIKE ? OR department LIKE ? OR email LIKE ? OR employee_code LIKE ?)
           ORDER BY full_name`,
        )
        .all(s.tenant, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`) as HrEmployeeRow[];
    } else {
      employees = db
        .prepare('SELECT * FROM hr_employees WHERE tenant_id = ? ORDER BY full_name')
        .all(s.tenant) as HrEmployeeRow[];
    }

    const deptPills = [
      `<a class="cat-pill ${!dept ? 'active' : ''}" href="${escHtml(bp)}/directory">All Departments</a>`,
      ...departments.map(
        (d) =>
          `<a class="cat-pill ${dept === d ? 'active' : ''}" href="${escHtml(bp)}/directory?dept=${encodeURIComponent(d)}">${escHtml(d)}</a>`,
      ),
    ].join('');

    const rowsHtml = employees.length
      ? employees
          .map(
            (e) => `<tr>
              <td>
                <div style="display:flex;align-items:center;gap:0.7rem">
                  <span class="emp-avatar">${renderEmployeeAvatar(e.full_name, e.department)}</span>
                  <div>
                    <strong><a href="${escHtml(bp)}/employee/${e.id}">${escHtml(e.full_name)}</a></strong>
                    <div style="font-size:0.8rem;color:var(--muted)">${escHtml(e.employee_code)} · ${escHtml(e.email)}</div>
                  </div>
                </div>
              </td>
              <td>${escHtml(e.title)}</td>
              <td><span class="badge">${escHtml(e.department)}</span></td>
              <td>${escHtml(e.location)}</td>
              <td><span class="badge ${e.status === 'Active' ? 'badge-ok' : 'badge-warn'}">${escHtml(e.status)}</span></td>
              <td><a href="${escHtml(bp)}/employee/${e.id}">Profile →</a></td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="6" style="color:var(--muted)">No employees matched your search criteria.</td></tr>';

    const body = `
      <section class="hero">
        <div>
          <h1>Employee Directory</h1>
          <p>Search team members across global departments and view reporting lines.</p>
        </div>
        <form class="search-bar" method="get" action="${escHtml(bp)}/directory">
          ${dept ? `<input type="hidden" name="dept" value="${escHtml(dept)}" />` : ''}
          <input type="search" name="q" value="${escHtml(q)}" placeholder="Name, title, or email..." aria-label="Search directory" />
          <button class="btn" type="submit">Search</button>
        </form>
      </section>
      <div class="cats" role="navigation" aria-label="Departments">${deptPills}</div>
      <div class="panel">
        <table class="table">
          <thead><tr><th>Employee</th><th>Title</th><th>Department</th><th>Location</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'directory',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // Employee Profile & Department Detail
  router.get('/employee/:id', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const id = Number(req.params.id);
    const emp = db
      .prepare('SELECT * FROM hr_employees WHERE tenant_id = ? AND id = ?')
      .get(s.tenant, id) as HrEmployeeRow | undefined;

    if (!emp) {
      ctx.navItems = hrNav(Boolean(actor));
      return void res
        .status(404)
        .type('html')
        .send(
          ctx.renderLabPage(req, {
            activeNav: 'directory',
            actor,
            db,
            session: s,
            body: `<div class="panel"><h2>Employee not found</h2><p>No employee profile exists for that ID in your workspace.</p><a class="btn" href="${escHtml(bp)}/directory">← Back to Directory</a></div>`,
          }),
        );
    }

    const body = `
      <p><a href="${escHtml(bp)}/directory">← Back to Employee Directory</a></p>
      <div class="panel">
        <div style="display:flex;align-items:center;gap:1.1rem;flex-wrap:wrap;margin-bottom:1.25rem">
          <span class="emp-avatar" style="width:58px;height:58px">${renderEmployeeAvatar(emp.full_name, emp.department).replace('width="44" height="44"', 'width="58" height="58"')}</span>
          <div>
            <h1 style="margin:0 0 0.25rem;font-size:1.6rem">${escHtml(emp.full_name)}</h1>
            <div style="color:var(--muted);font-size:0.95rem">${escHtml(emp.title)} · <span class="badge">${escHtml(emp.department)}</span> <span class="badge ${emp.status === 'Active' ? 'badge-ok' : 'badge-warn'}">${escHtml(emp.status)}</span></div>
          </div>
        </div>
        <p style="margin:0 0 1.25rem">${escHtml(emp.bio)}</p>
        <table class="table">
          <tbody>
            <tr><th>Employee Code</th><td><code>${escHtml(emp.employee_code)}</code></td></tr>
            <tr><th>Work Email</th><td>${escHtml(emp.email)}</td></tr>
            <tr><th>Department</th><td>${escHtml(emp.department)}</td></tr>
            <tr><th>Location</th><td>${escHtml(emp.location)}</td></tr>
            <tr><th>Manager</th><td>${escHtml(emp.manager_name || 'N/A')}</td></tr>
            <tr><th>Phone</th><td>${escHtml(emp.phone || 'N/A')}</td></tr>
            <tr><th>Start Date</th><td>${escHtml(emp.start_date)}</td></tr>
          </tbody>
        </table>
      </div>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'directory',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // Payslips & HR Policies
  router.get('/documents', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const categories = (
      db
        .prepare('SELECT DISTINCT category FROM hr_documents WHERE tenant_id = ? ORDER BY category')
        .all(s.tenant) as { category: string }[]
    ).map((r) => r.category);

    const docs = category
      ? (db
          .prepare(
            'SELECT * FROM hr_documents WHERE tenant_id = ? AND category = ? ORDER BY created_at DESC',
          )
          .all(s.tenant, category) as HrDocumentRow[])
      : (db
          .prepare('SELECT * FROM hr_documents WHERE tenant_id = ? ORDER BY created_at DESC')
          .all(s.tenant) as HrDocumentRow[]);

    const pills = [
      `<a class="cat-pill ${!category ? 'active' : ''}" href="${escHtml(bp)}/documents">All Documents</a>`,
      ...categories.map(
        (c) =>
          `<a class="cat-pill ${category === c ? 'active' : ''}" href="${escHtml(bp)}/documents?category=${encodeURIComponent(c)}">${escHtml(c)}</a>`,
      ),
    ].join('');

    const rowsHtml = docs.length
      ? docs
          .map(
            (d) => `<tr>
              <td><strong>${escHtml(d.title)}</strong><div style="font-size:0.82rem;color:var(--muted)">${escHtml(d.summary)}</div></td>
              <td><span class="badge">${escHtml(d.category)}</span></td>
              <td>${escHtml(d.period)}</td>
              <td>${d.confidential ? '<span class="badge badge-warn">Confidential</span>' : '<span class="badge badge-ok">Company-wide</span>'}</td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="4" style="color:var(--muted)">No documents found in this category.</td></tr>';

    const body = `
      <section class="hero">
        <div>
          <h1>Payslips &amp; HR Policies</h1>
          <p>Download payroll statements, compensation summaries, and corporate compliance handbooks.</p>
        </div>
      </section>
      <div class="cats" role="navigation" aria-label="Document categories">${pills}</div>
      <div class="panel">
        <table class="table">
          <thead><tr><th>Document</th><th>Category</th><th>Period / Version</th><th>Classification</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'documents',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // Leave Requests List & Submission Form
  router.get('/leave', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const requests = db
      .prepare('SELECT * FROM hr_leave_requests WHERE tenant_id = ? ORDER BY id DESC')
      .all(s.tenant) as HrLeaveRequestRow[];

    const submitted = req.query.submitted === '1';
    const err = typeof req.query.err === 'string' ? req.query.err : '';

    const rowsHtml = requests.length
      ? requests
          .map(
            (r) => `<tr>
              <td><strong>${escHtml(r.employee_name)}</strong></td>
              <td>${escHtml(r.leave_type)}</td>
              <td>${escHtml(r.start_date)} → ${escHtml(r.end_date)}</td>
              <td>${escHtml(r.reason)}</td>
              <td><span class="badge ${r.status === 'Approved' ? 'badge-ok' : 'badge-warn'}">${escHtml(r.status)}</span></td>
            </tr>`,
          )
          .join('')
      : '<tr><td colspan="5" style="color:var(--muted)">No leave requests recorded yet.</td></tr>';

    const body = `
      <section class="hero">
        <div>
          <h1>Time Off &amp; Leave Requests</h1>
          <p>Submit paid time off, sick leave, or remote work notices for manager approval.</p>
        </div>
      </section>

      ${submitted ? '<div class="alert alert-ok">Leave request submitted and queued for manager review.</div>' : ''}
      ${err ? `<div class="alert alert-err">${escHtml(err)}</div>` : ''}

      <div class="two-col">
        <section class="panel">
          <h2>Submit Leave Request</h2>
          <form method="post" action="${escHtml(bp)}/leave">
            <div class="form-row">
              <label for="leave-emp">Employee Name</label>
              <input id="leave-emp" name="employee_name" value="${escHtml(actor?.display ?? (ctx.spec.examOnly ? 'Exam Candidate' : 'Alice Nguyen'))}" required />
            </div>
            <div class="form-row">
              <label for="leave-type">Leave Type</label>
              <select id="leave-type" name="leave_type">
                <option value="Annual Leave">Annual Leave</option>
                <option value="Sick Leave">Sick Leave</option>
                <option value="Parental Leave">Parental Leave</option>
                <option value="Conference / Training">Conference / Training</option>
              </select>
            </div>
            <div class="two-col">
              <div class="form-row">
                <label for="leave-start">Start Date</label>
                <input id="leave-start" name="start_date" type="date" value="2026-05-04" required />
              </div>
              <div class="form-row">
                <label for="leave-end">End Date</label>
                <input id="leave-end" name="end_date" type="date" value="2026-05-06" required />
              </div>
            </div>
            <div class="form-row">
              <label for="leave-reason">Notes / Handover Plan</label>
              <textarea id="leave-reason" name="reason" rows="3" placeholder="Optional coverage notes..."></textarea>
            </div>
            <button class="btn" type="submit">Submit Request</button>
          </form>
        </section>

        <section class="panel">
          <h2>Team Leave History (${requests.length})</h2>
          <table class="table">
            <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </section>
      </div>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'leave',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  router.post('/leave', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const employeeName =
      String(req.body?.employee_name ?? actor?.display ?? 'Employee')
        .trim()
        .slice(0, 80) || 'Employee';
    const leaveType =
      String(req.body?.leave_type ?? 'Annual Leave')
        .trim()
        .slice(0, 60) || 'Annual Leave';
    const startDate = String(req.body?.start_date ?? '')
      .trim()
      .slice(0, 20);
    const endDate = String(req.body?.end_date ?? '')
      .trim()
      .slice(0, 20);
    const reason = String(req.body?.reason ?? '')
      .trim()
      .slice(0, 500);

    if (!startDate || !endDate) {
      if (req.headers.accept?.includes('application/json')) {
        return void res.status(400).json({ error: 'Start date and end date are required.' });
      }
      return void res.redirect(`${bp}/leave?err=Start+date+and+end+date+are+required`);
    }

    const now = Date.now();
    const info = db
      .prepare(
        `INSERT INTO hr_leave_requests(
          tenant_id, employee_name, leave_type, start_date, end_date, reason, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)`,
      )
      .run(s.tenant, employeeName, leaveType, startDate, endDate, reason, now);

    if (req.headers.accept?.includes('application/json')) {
      return void res.status(201).json({
        id: Number(info.lastInsertRowid),
        tenant_id: s.tenant,
        employee_name: employeeName,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason,
        status: 'Pending',
        created_at: now,
      });
    }
    res.redirect(`${bp}/leave?submitted=1`);
  });

  // Manager / HR Admin approval decision on leave requests
  router.post('/leave/:id/decision', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);
    const role = (actor?.role ?? '').toLowerCase();
    const canApprove =
      role === 'admin' || role === 'manager' || role === 'hr_admin' || role === 'hr_staff';
    if (!actor || !canApprove) {
      return void res
        .status(403)
        .json({ error: 'Manager or HR role required to approve leave requests.' });
    }
    const id = Number(req.params.id);
    const action = String(req.body?.action ?? '').toLowerCase();
    const nextStatus =
      action === 'approve'
        ? 'Approved'
        : action === 'reject'
          ? 'Rejected'
          : action === 'return'
            ? 'Returned'
            : '';
    if (!nextStatus) {
      return void res.status(400).json({ error: 'Invalid decision action.' });
    }
    const existing = db
      .prepare('SELECT id FROM hr_leave_requests WHERE tenant_id = ? AND id = ?')
      .get(s.tenant, id) as { id: number } | undefined;
    if (!existing) return void res.status(404).json({ error: 'Leave request not found.' });

    db.prepare(
      'UPDATE hr_leave_requests SET status = ?, reviewer_name = ? WHERE tenant_id = ? AND id = ?',
    ).run(nextStatus, actor.display, s.tenant, id);

    if (req.headers.accept?.includes('application/json')) {
      return void res.json({ ok: true, id, status: nextStatus, reviewer: actor.display });
    }
    res.redirect(`${bp}/leave`);
  });

  // Org Chart / Department Reporting Hierarchy
  router.get('/org', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const employees = db
      .prepare('SELECT * FROM hr_employees WHERE tenant_id = ? ORDER BY department, full_name')
      .all(s.tenant) as HrEmployeeRow[];

    const byDept = new Map<string, HrEmployeeRow[]>();
    for (const e of employees) {
      const list = byDept.get(e.department) ?? [];
      list.push(e);
      byDept.set(e.department, list);
    }

    const sectionsHtml = [...byDept.entries()]
      .map(
        ([dept, members]) => `<div class="panel">
          <div style="margin-bottom:0.85rem;border-radius:8px;overflow:hidden">${renderDepartmentBanner(dept)}</div>
          <h2 style="margin-bottom:0.65rem">${escHtml(dept)} (${members.length})</h2>
          <table class="table">
            <thead><tr><th>Code</th><th>Name</th><th>Title</th><th>Reports To</th><th>Location</th></tr></thead>
            <tbody>${members
              .map(
                (m) =>
                  `<tr><td><code>${escHtml(m.employee_code)}</code></td><td><a href="${escHtml(bp)}/employee/${m.id}"><strong>${escHtml(m.full_name)}</strong></a></td><td>${escHtml(m.title)}</td><td>${escHtml(m.manager_name || 'Executive Board')}</td><td>${escHtml(m.location)}</td></tr>`,
              )
              .join('')}</tbody>
          </table>
        </div>`,
      )
      .join('');

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'org',
        actor,
        db,
        session: s,
        body: `<section class="hero"><div><h1>Organization Chart</h1><p>Department structure and reporting lines across ${byDept.size} business units.</p></div></section>${sectionsHtml}`,
      }),
    );
  });

  // Attendance Check-In / Check-Out & Monthly Summary
  router.get('/attendance', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const rows = db
      .prepare('SELECT * FROM hr_attendance WHERE tenant_id = ? ORDER BY id DESC LIMIT 50')
      .all(s.tenant) as HrAttendanceRow[];

    const tableRows = rows.length
      ? rows
          .map(
            (r) =>
              `<tr><td>${escHtml(r.work_date)}</td><td>${escHtml(r.employee_name)}</td><td>${new Date(r.check_in_at).toISOString()}</td><td>${r.check_out_at ? new Date(r.check_out_at).toISOString() : '<span class="badge badge-warn">In Shift</span>'}</td><td>${escHtml(r.note)}</td></tr>`,
          )
          .join('')
      : '<tr><td colspan="5" style="color:var(--muted)">No attendance records logged yet.</td></tr>';

    const body = `
      <section class="hero"><div><h1>Attendance &amp; Timesheets</h1><p>Record daily clock-in / clock-out and review shift hours.</p></div></section>
      <div class="panel" style="display:flex;gap:0.75rem;flex-wrap:wrap">
        <form method="post" action="${escHtml(bp)}/attendance/checkin"><button class="btn" type="submit">Clock In</button></form>
        <form method="post" action="${escHtml(bp)}/attendance/checkout"><button class="btn btn-secondary" type="submit">Clock Out</button></form>
      </div>
      <div class="panel">
        <h2>Recent Attendance Log</h2>
        <table class="table">
          <thead><tr><th>Date</th><th>Employee</th><th>Clock In (UTC)</th><th>Clock Out (UTC)</th><th>Note</th></tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res
      .type('html')
      .send(ctx.renderLabPage(req, { activeNav: 'attendance', actor, db, session: s, body }));
  });

  router.post('/attendance/checkin', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);
    const empName = actor?.display ?? (ctx.spec.examOnly ? 'Exam Candidate' : 'Alice Nguyen');
    const open = db
      .prepare(
        'SELECT id FROM hr_attendance WHERE tenant_id = ? AND employee_name = ? AND check_out_at IS NULL',
      )
      .get(s.tenant, empName) as { id: number } | undefined;
    if (open) {
      if (req.headers.accept?.includes('application/json')) {
        return void res.status(400).json({ error: 'Already clocked in.' });
      }
      return void res.redirect(`${bp}/attendance`);
    }
    const now = Date.now();
    const note = String(req.body?.note ?? 'Standard shift')
      .trim()
      .slice(0, 120);
    const info = db
      .prepare(
        'INSERT INTO hr_attendance(tenant_id, employee_name, work_date, check_in_at, note) VALUES (?, ?, ?, ?, ?)',
      )
      .run(s.tenant, empName, new Date(now).toISOString().slice(0, 10), now, note);
    if (req.headers.accept?.includes('application/json')) {
      return void res
        .status(201)
        .json({ id: Number(info.lastInsertRowid), employee_name: empName, check_in_at: now });
    }
    res.redirect(`${bp}/attendance`);
  });

  router.post('/attendance/checkout', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);
    const empName = actor?.display ?? (ctx.spec.examOnly ? 'Exam Candidate' : 'Alice Nguyen');
    const open = db
      .prepare(
        'SELECT id FROM hr_attendance WHERE tenant_id = ? AND employee_name = ? AND check_out_at IS NULL ORDER BY id DESC LIMIT 1',
      )
      .get(s.tenant, empName) as { id: number } | undefined;
    if (!open) {
      if (req.headers.accept?.includes('application/json')) {
        return void res.status(400).json({ error: 'No active shift to clock out.' });
      }
      return void res.redirect(`${bp}/attendance`);
    }
    const now = Date.now();
    db.prepare('UPDATE hr_attendance SET check_out_at = ? WHERE tenant_id = ? AND id = ?').run(
      now,
      s.tenant,
      open.id,
    );
    if (req.headers.accept?.includes('application/json')) {
      return void res.json({ id: open.id, check_out_at: now });
    }
    res.redirect(`${bp}/attendance`);
  });

  // Safe PDF Export for HR Documents & Payslips (enforces confidential access control)
  router.get('/documents/:id/pdf', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const id = Number(req.params.id);
    const doc = db
      .prepare('SELECT * FROM hr_documents WHERE tenant_id = ? AND id = ?')
      .get(s.tenant, id) as HrDocumentRow | undefined;
    if (!doc) return void res.status(404).json({ error: 'Document not found.' });

    if (doc.confidential) {
      const role = (actor?.role ?? '').toLowerCase();
      const isHr = role === 'admin' || role === 'hr_admin' || role === 'hr_staff';
      if (!actor)
        return void res.status(401).json({ error: 'Sign in required for confidential documents.' });
      if (!isHr && doc.owner_employee_id !== null) {
        const owner = db
          .prepare('SELECT email FROM hr_employees WHERE tenant_id = ? AND id = ?')
          .get(s.tenant, doc.owner_employee_id) as { email: string } | undefined;
        if (owner && owner.email.toLowerCase() !== actor.email.toLowerCase()) {
          return void res.status(403).json({ error: 'Access denied to another employee payslip.' });
        }
      }
    }

    const pdf = buildPdfDocument(
      doc.title,
      `Category: ${doc.category}\nPeriod: ${doc.period}\nClassification: ${doc.confidential ? 'Confidential' : 'Company-wide'}\n\n${doc.summary}`,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="hr-document-${doc.id}.pdf"`);
    res.send(pdf);
  });
}
