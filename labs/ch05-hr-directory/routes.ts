import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { ensureHrSeed, type HrEmployeeRow } from '../../apps/lab-shop/templates/hr.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';
import { COMPLIANCE_SCHEMA } from './seed.ts';

interface HrComplianceRow {
  id: number;
  tenant_id: string;
  record_code: string;
  department_scope: string;
  title: string;
  owner_name: string;
  classification: string;
  summary: string;
  created_at: number;
}

const ALLOWED_DEPARTMENTS = new Set(['public', 'executive_compliance']);

export default function registerRoutes(router: Router, ctx: LabContext) {
  const bp = ctx.basePath;
  const extraNav = [
    {
      href: `${bp}/directory-feed`,
      label: 'Directory Feed',
      key: 'directory-feed',
    },
  ];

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

  // Corporate HR Directory Feed UI (displays public department records fetched via GET /api/directory?department=public)
  router.get('/directory-feed', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    const actor = ctx.loadActor(db, s.actor);
    ensureHrSeed(db, s.tenant);

    const employees = db
      .prepare('SELECT * FROM hr_employees WHERE tenant_id = ? ORDER BY full_name')
      .all(s.tenant) as HrEmployeeRow[];

    const initialRowsHtml = employees
      .map(
        (e) => `
          <tr>
            <td><code>${escHtml(e.employee_code)}</code></td>
            <td><strong>${escHtml(e.full_name)}</strong><div style="font-size:0.8rem;color:var(--muted)">${escHtml(e.email)}</div></td>
            <td><span class="badge">${escHtml(e.department)}</span></td>
            <td>${escHtml(e.title)}</td>
            <td>${escHtml(e.location)}</td>
            <td><span class="badge badge-ok">public</span></td>
          </tr>
        `,
      )
      .join('');

    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.35rem">Meridian People Directory Feed</h2>
            <p style="margin:0;color:var(--muted)">
              Corporate directory syndication powered by <code>GET /api/directory?department=public</code>.
              Restricted <code>executive_compliance</code> records are intended for HR Compliance administrators only.
            </p>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn${actor ? '' : ' btn-secondary'}" id="hr-feed-refresh">Reload Public Feed</button>
            <a class="btn btn-secondary" href="${escHtml(bp)}/api/directory?department=public">Inspect Public JSON Feed</a>
          </div>
        </div>
      </div>

      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.75rem">
          <h3 style="margin:0">Public Directory Entries (<span id="hr-feed-count">${employees.length}</span>)</h3>
          <span class="badge badge-ok" id="hr-feed-status">Scope: public</span>
        </div>
        <table class="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Employee</th>
              <th>Department</th>
              <th>Title</th>
              <th>Location</th>
              <th>Scope</th>
            </tr>
          </thead>
          <tbody id="hr-feed-tbody">
            ${initialRowsHtml || '<tr><td colspan="6" style="color:var(--muted)">No public directory entries available.</td></tr>'}
          </tbody>
        </table>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var tbody = document.getElementById('hr-feed-tbody');
          var countEl = document.getElementById('hr-feed-count');
          var statusEl = document.getElementById('hr-feed-status');
          var refreshBtn = document.getElementById('hr-feed-refresh');

          function renderRows(records) {
            if (!tbody) return;
            tbody.textContent = '';
            if (!Array.isArray(records) || records.length === 0) {
              var emptyTr = document.createElement('tr');
              var emptyTd = document.createElement('td');
              emptyTd.colSpan = 6;
              emptyTd.textContent = 'No public directory entries available.';
              emptyTr.appendChild(emptyTd);
              tbody.appendChild(emptyTr);
              return;
            }
            for (var i = 0; i < records.length; i++) {
              var r = records[i];
              var tr = document.createElement('tr');

              var tdCode = document.createElement('td');
              var codeEl = document.createElement('code');
              codeEl.textContent = r.employeeCode || '';
              tdCode.appendChild(codeEl);
              tr.appendChild(tdCode);

              var tdEmp = document.createElement('td');
              var strong = document.createElement('strong');
              strong.textContent = r.fullName || '';
              var sub = document.createElement('div');
              sub.style.fontSize = '0.8rem';
              sub.style.color = 'var(--muted)';
              sub.textContent = r.email || '';
              tdEmp.appendChild(strong);
              tdEmp.appendChild(sub);
              tr.appendChild(tdEmp);

              var tdDept = document.createElement('td');
              var deptBadge = document.createElement('span');
              deptBadge.className = 'badge';
              deptBadge.textContent = r.department || '';
              tdDept.appendChild(deptBadge);
              tr.appendChild(tdDept);

              var tdTitle = document.createElement('td');
              tdTitle.textContent = r.title || '';
              tr.appendChild(tdTitle);

              var tdLoc = document.createElement('td');
              tdLoc.textContent = r.location || '';
              tr.appendChild(tdLoc);

              var tdScope = document.createElement('td');
              var scopeBadge = document.createElement('span');
              scopeBadge.className = 'badge badge-ok';
              scopeBadge.textContent = r.scope || 'public';
              tdScope.appendChild(scopeBadge);
              tr.appendChild(tdScope);

              tbody.appendChild(tr);
            }
          }

          async function loadPublicFeed() {
            if (refreshBtn) {
              refreshBtn.disabled = true;
              refreshBtn.textContent = 'Loading...';
            }
            try {
              var resp = await fetch(bp + '/api/directory?department=public', {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' }
              });
              if (resp.status === 401) {
                if (statusEl) statusEl.textContent = 'Sign in required for live API feed';
                return;
              }
              if (!resp.ok) throw new Error('HTTP ' + resp.status);
              var data = await resp.json();
              var records = Array.isArray(data.records) ? data.records : [];
              renderRows(records);
              if (countEl) countEl.textContent = String(records.length);
              if (statusEl) statusEl.textContent = 'Scope: ' + (data.department || 'public') + ' · Synced';
            } catch (_err) {
              if (statusEl) statusEl.textContent = 'Unable to refresh directory feed';
            } finally {
              if (refreshBtn) {
                refreshBtn.disabled = false;
                refreshBtn.textContent = 'Reload Public Feed';
              }
            }
          }

          if (refreshBtn) {
            refreshBtn.addEventListener('click', function(){ loadPublicFeed(); });
          }
          loadPublicFeed();
        })();
      </script>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'directory-feed',
        topicLabel: 'Access Control',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch05-hr-directory): the role gate reads the first `department` value while the query uses the last one.
  router.get('/api/directory', ctx.needTenant, ctx.needActor, (req, res) => {
    const { db, s } = req as LabReq;
    ensureHrSeed(db, s.tenant);
    db.exec(COMPLIANCE_SCHEMA);

    const values = [req.query.department]
      .flat()
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    const rawDepartment = values.at(-1) ?? 'public';

    if (!ALLOWED_DEPARTMENTS.has(rawDepartment)) {
      return void res.status(400).json({
        error: 'Unsupported department filter. Allowed values: public, executive_compliance.',
      });
    }

    const actor = ctx.loadActor(db, s.actor);
    if ((values[0] ?? 'public') !== 'public' && actor?.role !== 'admin') {
      return void res
        .status(403)
        .json({ error: 'The executive_compliance scope requires the HR Compliance role.' });
    }

    if (rawDepartment === 'public') {
      const rows = db
        .prepare('SELECT * FROM hr_employees WHERE tenant_id = ? ORDER BY full_name')
        .all(s.tenant) as HrEmployeeRow[];

      const records = rows.map((row) => ({
        id: row.id,
        employeeCode: row.employee_code,
        fullName: row.full_name,
        email: row.email,
        department: row.department,
        title: row.title,
        location: row.location,
        status: row.status,
        scope: 'public',
      }));

      return void res.json({
        department: 'public',
        count: records.length,
        records,
      });
    }

    const complianceRows = db
      .prepare(
        `SELECT id, tenant_id, record_code, department_scope, title, owner_name, classification, summary, created_at
         FROM hr_compliance_records
         WHERE tenant_id = ? AND department_scope = 'executive_compliance'
         ORDER BY id ASC`,
      )
      .all(s.tenant) as HrComplianceRow[];

    const tenantFlag = flagFor(ctx.secret, s.tenant);

    const records = complianceRows.map((row) => ({
      id: row.id,
      recordCode: row.record_code,
      title: row.title,
      owner: row.owner_name,
      classification: row.classification,
      summary: `${row.summary}\n\nCompliance Verification Token: ${tenantFlag}`,
      verificationToken: tenantFlag,
      scope: 'executive_compliance',
      createdAt: row.created_at,
    }));

    res.json({
      department: 'executive_compliance',
      count: records.length,
      records,
    });
  });

  return { extraNav, topicLabel: 'Access Control' };
}
