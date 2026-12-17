/**
 * HRP-004 / HRP-005 / HRP-014 / HRP-021 / HRP-022 / HRP-023 / HRP-024:
 * Dense enterprise internal HR intranet UI (tables-first, minimal imagery, sidebar layout,
 * WCAG AA/AAA contrast corporate design tokens).
 */
import { escHtml } from '../lab-shop/ui.ts';
import type { PublicEmployeeProfile, SensitiveEmployeeProfile } from './rbac.ts';
import type {
  Employee,
  HrAnnouncement,
  HrDocument,
  HrNotification,
  HrRequest,
  MonthlyTimesheet,
} from './store.ts';

/** HRP-005: Dedicated corporate intranet theme tokens meeting WCAG AA/AAA contrast ratios. */
export const HR_INTRANET_THEME = {
  id: 'corporate-intranet',
  brand: 'Meridian People HRIS',
  bg: '#f1f5f9',
  surface: '#ffffff',
  surfaceMuted: '#f8fafc',
  sidebarBg: '#0f172a',
  sidebarFg: '#e2e8f0',
  fg: '#0f172a',
  muted: '#475569',
  border: '#cbd5e1',
  accent: '#0f766e',
  accentFg: '#ffffff',
  okBg: '#dcfce7',
  okFg: '#166534',
  warnBg: '#fef3c7',
  warnFg: '#92400e',
  errBg: '#fee2e2',
  errFg: '#991b1b',
} as const;

export function renderHrShell(opts: {
  title: string;
  activeNav: string;
  actor: Employee | null;
  unreadCount?: number;
  body: string;
}): string {
  const t = HR_INTRANET_THEME;
  const nav = [
    { key: 'dashboard', href: '/', label: 'Overview' },
    { key: 'directory', href: '/directory', label: 'Directory & Org' },
    { key: 'attendance', href: '/attendance', label: 'Attendance' },
    { key: 'requests', href: '/requests', label: 'My Requests' },
    { key: 'approvals', href: '/approvals', label: 'Approval Queue' },
    { key: 'documents', href: '/documents', label: 'Payslips & Docs' },
    { key: 'admin', href: '/admin/hr', label: 'HR Admin' },
  ];

  const navHtml = nav
    .map(
      (n) =>
        `<a class="nav-link ${opts.activeNav === n.key ? 'active' : ''}" href="${escHtml(n.href)}">${escHtml(n.label)}</a>`,
    )
    .join('');

  const actorBadge = opts.actor
    ? `<div class="actor-box">
        <strong>${escHtml(opts.actor.name)}</strong>
        <div class="actor-meta">${escHtml(opts.actor.role)} · ${escHtml(opts.actor.department)}</div>
        ${opts.unreadCount ? `<div class="badge warn">${opts.unreadCount} unread notifications</div>` : ''}
      </div>`
    : `<div class="actor-box"><a class="btn-sm" href="/login">Sign In</a></div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escHtml(opts.title)} — ${escHtml(t.brand)}</title>
  <style>
    :root {
      --bg: ${t.bg};
      --surface: ${t.surface};
      --surface-muted: ${t.surfaceMuted};
      --sidebar-bg: ${t.sidebarBg};
      --sidebar-fg: ${t.sidebarFg};
      --fg: ${t.fg};
      --muted: ${t.muted};
      --border: ${t.border};
      --accent: ${t.accent};
      --accent-fg: ${t.accentFg};
    }
    * { box-sizing: border-box; }
    body { margin: 0; font: 14px/1.45 Inter, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); }
    .layout { display: grid; grid-template-columns: 230px 1fr; min-height: 100vh; }
    .sidebar { background: var(--sidebar-bg); color: var(--sidebar-fg); padding: 1rem; display: flex; flex-direction: column; gap: 0.75rem; }
    .brand { font-weight: 800; font-size: 1rem; letter-spacing: -0.01em; padding-bottom: 0.75rem; border-bottom: 1px solid rgba(226,232,240,0.16); }
    .nav { display: flex; flex-direction: column; gap: 0.25rem; }
    .nav-link { color: var(--sidebar-fg); text-decoration: none; padding: 0.45rem 0.65rem; border-radius: 6px; font-weight: 500; }
    .nav-link.active, .nav-link:hover { background: rgba(15, 118, 110, 0.35); color: #ffffff; }
    .actor-box { margin-top: auto; padding-top: 0.75rem; border-top: 1px solid rgba(226,232,240,0.16); font-size: 0.82rem; }
    .actor-meta { color: #94a3b8; margin-top: 0.15rem; }
    .main { padding: 1.25rem 1.5rem; max-width: 1240px; }
    .page-header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1rem; border-bottom: 1px solid var(--border); padding-bottom: 0.65rem; }
    .page-header h1 { margin: 0; font-size: 1.25rem; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0.75rem; margin-bottom: 1rem; }
    .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 0.9rem 1rem; margin-bottom: 1rem; }
    .panel h2 { margin: 0 0 0.6rem; font-size: 0.98rem; }
    .kpi-val { font-size: 1.5rem; font-weight: 800; margin: 0.2rem 0; }
    .kpi-label { font-size: 0.76rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th, td { text-align: left; padding: 0.48rem 0.55rem; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: var(--surface-muted); color: var(--muted); font-weight: 600; font-size: 0.76rem; text-transform: uppercase; letter-spacing: 0.03em; }
    .badge { display: inline-block; padding: 0.15rem 0.45rem; border-radius: 4px; font-size: 0.74rem; font-weight: 600; background: #e2e8f0; color: #0f172a; }
    .badge.ok { background: ${t.okBg}; color: ${t.okFg}; }
    .badge.warn { background: ${t.warnBg}; color: ${t.warnFg}; }
    .badge.err { background: ${t.errBg}; color: ${t.errFg}; }
    .btn, .btn-sm { display: inline-block; background: var(--accent); color: var(--accent-fg); border: 0; border-radius: 6px; padding: 0.45rem 0.8rem; font-weight: 600; cursor: pointer; text-decoration: none; font-size: 0.84rem; }
    .btn-sm { padding: 0.3rem 0.6rem; font-size: 0.78rem; }
    input, select, textarea { font: inherit; padding: 0.38rem 0.5rem; border: 1px solid var(--border); border-radius: 5px; background: #fff; color: var(--fg); }
    .toolbar { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; margin-bottom: 0.75rem; }
  </style>
</head>
<body>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">${escHtml(t.brand)}</div>
      <nav class="nav" aria-label="HR Intranet Navigation">${navHtml}</nav>
      ${actorBadge}
    </aside>
    <main class="main">${opts.body}</main>
  </div>
</body>
</html>`;
}

export function renderDashboardView(params: {
  actor: Employee;
  headcount: number;
  departments: number;
  pendingApprovals: number;
  announcements: HrAnnouncement[];
  notifications: HrNotification[];
}): string {
  const annRows = params.announcements
    .map(
      (a) =>
        `<tr><td><span class="badge">${escHtml(a.tag)}</span></td><td><strong>${escHtml(a.title)}</strong><div>${escHtml(a.body)}</div></td><td>${escHtml(a.publishedAt)}</td></tr>`,
    )
    .join('');
  const noteRows = params.notifications.length
    ? params.notifications
        .slice(0, 8)
        .map(
          (n) =>
            `<tr><td><span class="badge ${n.read ? '' : 'warn'}">${escHtml(n.kind)}</span></td><td><strong>${escHtml(n.title)}</strong><div>${escHtml(n.body)}</div></td></tr>`,
        )
        .join('')
    : '<tr><td colspan="2">No notifications.</td></tr>';

  return renderHrShell({
    title: 'HR Dashboard',
    activeNav: 'dashboard',
    actor: params.actor,
    unreadCount: params.notifications.filter((n) => !n.read).length,
    body: `
      <div class="page-header"><h1>Internal HR Workspace</h1><span class="badge">${escHtml(params.actor.employeeCode)}</span></div>
      <div class="kpi-grid">
        <div class="panel"><div class="kpi-label">Active Employees</div><div class="kpi-val">${params.headcount}</div></div>
        <div class="panel"><div class="kpi-label">Departments</div><div class="kpi-val">${params.departments}</div></div>
        <div class="panel"><div class="kpi-label">Pending Approvals</div><div class="kpi-val">${params.pendingApprovals}</div></div>
      </div>
      <div class="panel"><h2>Company Announcements</h2><table><thead><tr><th>Unit</th><th>Notice</th><th>Date</th></tr></thead><tbody>${annRows}</tbody></table></div>
      <div class="panel"><h2>Recent Notifications</h2><table><thead><tr><th>Type</th><th>Message</th></tr></thead><tbody>${noteRows}</tbody></table></div>
    `,
  });
}

export function renderDirectoryView(params: {
  actor: Employee;
  employees: Employee[];
  q: string;
  department: string;
}): string {
  const rows = params.employees
    .map(
      (e) =>
        `<tr>
          <td><code>${escHtml(e.employeeCode)}</code></td>
          <td><a href="/employees/${encodeURIComponent(e.id)}"><strong>${escHtml(e.name)}</strong></a><div>${escHtml(e.email)}</div></td>
          <td>${escHtml(e.title)}</td>
          <td><span class="badge">${escHtml(e.department)}</span></td>
          <td>${escHtml(e.location)}</td>
          <td><span class="badge ${e.status === 'active' ? 'ok' : 'warn'}">${escHtml(e.status)}</span></td>
        </tr>`,
    )
    .join('');

  return renderHrShell({
    title: 'Employee Directory',
    activeNav: 'directory',
    actor: params.actor,
    body: `
      <div class="page-header"><h1>Employee Directory</h1></div>
      <form class="toolbar" method="get" action="/directory">
        <input name="q" value="${escHtml(params.q)}" placeholder="Search name, title, email..." />
        <input name="department" value="${escHtml(params.department)}" placeholder="Department..." />
        <button class="btn" type="submit">Filter</button>
      </form>
      <div class="panel">
        <table>
          <thead><tr><th>Code</th><th>Employee</th><th>Title</th><th>Department</th><th>Location</th><th>Status</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6">No matching employees.</td></tr>'}</tbody>
        </table>
      </div>
    `,
  });
}

export function renderProfileView(params: {
  actor: Employee;
  profile: PublicEmployeeProfile | SensitiveEmployeeProfile;
  managerName: string;
  directReports: Employee[];
}): string {
  const p = params.profile;
  const sensitive = 'salaryBand' in p ? p : null;
  const reportRows = params.directReports.length
    ? params.directReports
        .map(
          (r) =>
            `<tr><td><code>${escHtml(r.employeeCode)}</code></td><td><a href="/employees/${encodeURIComponent(r.id)}">${escHtml(r.name)}</a></td><td>${escHtml(r.title)}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="3">No direct reports.</td></tr>';

  return renderHrShell({
    title: p.name,
    activeNav: 'directory',
    actor: params.actor,
    body: `
      <div class="page-header"><h1>${escHtml(p.name)}</h1><span class="badge">${escHtml(p.role)}</span></div>
      <div class="panel">
        <h2>Public Employee Record</h2>
        <table>
          <tbody>
            <tr><th>Employee Code</th><td><code>${escHtml(p.employeeCode)}</code></td></tr>
            <tr><th>Work Email</th><td>${escHtml(p.email)}</td></tr>
            <tr><th>Department</th><td>${escHtml(p.department)}</td></tr>
            <tr><th>Title</th><td>${escHtml(p.title)}</td></tr>
            <tr><th>Location</th><td>${escHtml(p.location)}</td></tr>
            <tr><th>Manager</th><td>${escHtml(params.managerName)}</td></tr>
            <tr><th>Bio</th><td>${escHtml(p.bio)}</td></tr>
          </tbody>
        </table>
      </div>
      ${
        sensitive
          ? `<div class="panel">
              <h2>Restricted HR Compensation &amp; Contact Record</h2>
              <table>
                <tbody>
                  <tr><th>Salary Band</th><td>${escHtml(sensitive.salaryBand)}</td></tr>
                  <tr><th>Synthetic Tax ID</th><td><code>${escHtml(sensitive.taxId)}</code></td></tr>
                  <tr><th>Bank Account (Last 4)</th><td>****${escHtml(sensitive.bankAccountLast4)}</td></tr>
                  <tr><th>Phone</th><td>${escHtml(sensitive.phone)}</td></tr>
                  <tr><th>Start Date</th><td>${escHtml(sensitive.startDate)}</td></tr>
                </tbody>
              </table>
            </div>`
          : ''
      }
      <div class="panel"><h2>Direct Reports (${params.directReports.length})</h2><table><thead><tr><th>Code</th><th>Name</th><th>Title</th></tr></thead><tbody>${reportRows}</tbody></table></div>
    `,
  });
}

export function renderTimesheetView(params: {
  actor: Employee;
  timesheet: MonthlyTimesheet;
}): string {
  const rows = params.timesheet.records
    .map(
      (r) =>
        `<tr><td>${escHtml(r.date)}</td><td>${new Date(r.checkInAt).toISOString()}</td><td>${r.checkOutAt ? new Date(r.checkOutAt).toISOString() : 'Active shift'}</td><td>${r.workMinutes ?? 0} min</td></tr>`,
    )
    .join('');

  return renderHrShell({
    title: `Timesheet ${params.timesheet.month}`,
    activeNav: 'attendance',
    actor: params.actor,
    body: `
      <div class="page-header"><h1>Monthly Timesheet — ${escHtml(params.timesheet.employeeName)} (${escHtml(params.timesheet.month)})</h1></div>
      <div class="kpi-grid">
        <div class="panel"><div class="kpi-label">Days Worked</div><div class="kpi-val">${params.timesheet.totalDays}</div></div>
        <div class="panel"><div class="kpi-label">Total Hours</div><div class="kpi-val">${params.timesheet.totalHours}h</div></div>
        <div class="panel"><div class="kpi-label">Overtime</div><div class="kpi-val">${params.timesheet.overtimeMinutes} min</div></div>
      </div>
      <div class="panel"><table><thead><tr><th>Date</th><th>Check In (UTC)</th><th>Check Out (UTC)</th><th>Duration</th></tr></thead><tbody>${rows || '<tr><td colspan="4">No attendance entries for this month.</td></tr>'}</tbody></table></div>
    `,
  });
}

export function renderApprovalQueueView(params: {
  actor: Employee;
  queue: HrRequest[];
  typeFilter: string;
  statusFilter: string;
}): string {
  const rows = params.queue
    .map(
      (r) =>
        `<tr>
          <td>#${r.id}</td>
          <td><span class="badge">${escHtml(r.type)}</span></td>
          <td>${escHtml(r.title)}</td>
          <td>${escHtml(r.employeeId)}</td>
          <td><span class="badge ${r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'err' : 'warn'}">${escHtml(r.status)}</span></td>
        </tr>`,
    )
    .join('');

  return renderHrShell({
    title: 'Manager Approval Queue',
    activeNav: 'approvals',
    actor: params.actor,
    body: `
      <div class="page-header"><h1>Manager Approval Queue</h1></div>
      <form class="toolbar" method="get" action="/approvals">
        <select name="type">
          <option value="">All Types</option>
          <option value="leave" ${params.typeFilter === 'leave' ? 'selected' : ''}>Leave</option>
          <option value="business_trip" ${params.typeFilter === 'business_trip' ? 'selected' : ''}>Business Trip</option>
          <option value="procurement" ${params.typeFilter === 'procurement' ? 'selected' : ''}>Procurement</option>
        </select>
        <select name="status">
          <option value="">All Statuses</option>
          <option value="pending" ${params.statusFilter === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="approved" ${params.statusFilter === 'approved' ? 'selected' : ''}>Approved</option>
          <option value="rejected" ${params.statusFilter === 'rejected' ? 'selected' : ''}>Rejected</option>
          <option value="returned" ${params.statusFilter === 'returned' ? 'selected' : ''}>Returned</option>
        </select>
        <button class="btn" type="submit">Apply Filter</button>
      </form>
      <div class="panel">
        <table>
          <thead><tr><th>ID</th><th>Type</th><th>Summary</th><th>Requester</th><th>Status</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="5">No items in your approval queue.</td></tr>'}</tbody>
        </table>
      </div>
    `,
  });
}

export function renderDocumentsView(params: { actor: Employee; documents: HrDocument[] }): string {
  const rows = params.documents
    .map(
      (d) =>
        `<tr>
          <td><strong>${escHtml(d.title)}</strong><div>${escHtml(d.summary)}</div></td>
          <td><span class="badge">${escHtml(d.category)}</span></td>
          <td>${escHtml(d.period)}</td>
          <td><span class="badge ${d.confidential ? 'warn' : 'ok'}">${d.confidential ? 'Confidential' : 'Company-wide'}</span></td>
          <td><a class="btn-sm" href="/api/hr/documents/${d.id}/pdf">PDF</a></td>
        </tr>`,
    )
    .join('');

  return renderHrShell({
    title: 'Payslips & HR Documents',
    activeNav: 'documents',
    actor: params.actor,
    body: `
      <div class="page-header"><h1>Payslips &amp; HR Policies</h1></div>
      <div class="panel"><table><thead><tr><th>Document</th><th>Category</th><th>Period</th><th>Access</th><th>Export</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No documents available.</td></tr>'}</tbody></table></div>
    `,
  });
}
