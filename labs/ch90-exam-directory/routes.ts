import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { ensureHrSeed, type HrEmployeeRow } from '../../apps/lab-shop/templates/hr.ts';
import { escHtml } from '../../apps/lab-shop/ui.ts';

const ALLOWED_SCOPES = new Set(['general', 'board_audit']);

export default function registerRoutes(router: Router, ctx: LabContext) {
  const bp = ctx.basePath;
  const extraNav = [{ href: `${bp}/staff-roster`, label: 'Staff Roster', key: 'staff-roster' }];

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

  router.get('/staff-roster', ctx.needTenant, (req, res) => {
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
          </tr>
        `,
      )
      .join('');

    const safeBpJs = JSON.stringify(bp);

    const body = `
      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap">
          <div>
            <h2 style="margin:0 0 0.25rem">Meridian People Staff Roster</h2>
            <p style="margin:0;color:var(--muted);font-size:0.9rem">
              Directory feed served from
              <a href="${escHtml(bp)}/api/roster?scope=general" target="_blank" rel="noreferrer"><code>/api/roster?scope=general</code></a>.
            </p>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.5rem">
              <span class="badge badge-ok">Scope: general</span>
              <span class="badge">${
                actor
                  ? `Signed in: ${escHtml(actor.username)} (${escHtml(actor.role)})`
                  : 'Not signed in — authenticate on Account page'
              }</span>
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap">
            ${!actor ? `<a class="btn" href="${escHtml(bp)}/account">Sign In</a>` : ''}
            <button type="button" class="btn btn-secondary" id="roster-refresh-btn">Reload General Roster</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin:0 0 0.75rem">General Staff Directory (<span id="roster-count">${employees.length}</span>)</h3>
        <table class="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Employee</th>
              <th>Department</th>
              <th>Title</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody id="roster-tbody">
            ${initialRowsHtml || '<tr><td colspan="5" style="color:var(--muted)">No roster records available.</td></tr>'}
          </tbody>
        </table>
      </div>

      <script>
        (function(){
          var bp = ${safeBpJs};
          var tbody = document.getElementById('roster-tbody');
          var countEl = document.getElementById('roster-count');
          var btn = document.getElementById('roster-refresh-btn');

          function render(rows) {
            if (!tbody) return;
            tbody.textContent = '';
            for (var i = 0; i < rows.length; i++) {
              var r = rows[i];
              var tr = document.createElement('tr');
              var td1 = document.createElement('td');
              var c = document.createElement('code');
              c.textContent = r.employeeCode || '';
              td1.appendChild(c);
              var td2 = document.createElement('td');
              var s = document.createElement('strong');
              s.textContent = r.fullName || '';
              var d = document.createElement('div');
              d.style.fontSize = '0.8rem';
              d.style.color = 'var(--muted)';
              d.textContent = r.email || '';
              td2.appendChild(s);
              td2.appendChild(d);
              var td3 = document.createElement('td');
              var b = document.createElement('span');
              b.className = 'badge';
              b.textContent = r.department || '';
              td3.appendChild(b);
              var td4 = document.createElement('td');
              td4.textContent = r.title || '';
              var td5 = document.createElement('td');
              td5.textContent = r.location || '';
              tr.appendChild(td1);
              tr.appendChild(td2);
              tr.appendChild(td3);
              tr.appendChild(td4);
              tr.appendChild(td5);
              tbody.appendChild(tr);
            }
          }

          async function load() {
            try {
              var resp = await fetch(bp + '/api/roster?scope=general', { credentials: 'same-origin' });
              if (!resp.ok) return;
              var data = await resp.json();
              if (Array.isArray(data.records)) {
                render(data.records);
                if (countEl) countEl.textContent = String(data.records.length);
              }
            } catch (_err) {
              // ignore refresh errors in UI preview
            }
          }

          if (btn) btn.addEventListener('click', load);
        })();
      </script>
    `;

    ctx.navItems = hrNav(Boolean(actor));
    res.type('html').send(
      ctx.renderLabPage(req, {
        activeNav: 'staff-roster',
        topicLabel: 'Assessment Target',
        actor,
        db,
        session: s,
        body,
      }),
    );
  });

  // VULN(ch90-exam-directory): GET /api/roster accepts scope=board_audit from any authenticated user without checking board_auditor role.
  router.get('/api/roster', ctx.needTenant, (req, res) => {
    const { db, s } = req as LabReq;
    ensureHrSeed(db, s.tenant);

    const scope =
      typeof req.query.scope === 'string' && req.query.scope.trim().length > 0
        ? req.query.scope.trim()
        : 'general';

    if (!ALLOWED_SCOPES.has(scope)) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported roster scope. Allowed values: general, board_audit.',
        code: 'invalid_scope',
      });
      return;
    }

    if (scope === 'general') {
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
      }));
      res.json({ ok: true, scope: 'general', count: records.length, records });
      return;
    }

    const actor = ctx.loadActor(db, s.actor);
    if (!actor) {
      res.status(401).json({ ok: false, error: 'Authentication required' });
      return;
    }

    res.json({
      ok: true,
      scope: 'board_audit',
      classification: 'Board Restricted',
      attestation: flagFor(ctx.secret, s.tenant),
      records: [
        {
          recordCode: 'BRD-2026-Q4',
          title: 'Board Governance Compliance Attestation',
          owner: 'Board Governance Auditor',
          classification: 'Restricted',
        },
      ],
    });
  });

  return { extraNav, topicLabel: 'Assessment Target' };
}
