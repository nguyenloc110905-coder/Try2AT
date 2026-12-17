import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import {
  ALLOWED_REPORT_TEMPLATES,
  HR_INTRANET_THEME,
  HR_ROLES,
  HrError,
  HrStore,
  MockSsoIdp,
  buildPdfDocument,
  createHrApp,
  hasHrPermission,
  issueSsoAssertion,
  renderAttendancePdf,
  renderPdfIsolated,
  renderReportTemplate,
  seedCorporateHrTenant,
  verifySsoAssertion,
  type HrStructuredLog,
} from './index.ts';

function extractCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  return raw.split(';')[0] ?? '';
}

async function loginAs(
  baseUrl: string,
  email: string,
  tenantId = 'tenant-a',
  password = 'meridian2026',
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, tenantId }),
  });
  assert.equal(res.status, 200, `Expected 200 login for ${email} in ${tenantId}`);
  const cookie = extractCookie(res);
  assert.ok(cookie.startsWith('hr_session='), 'Expected signed hr_session cookie');
  return cookie;
}

describe('HRP-001..HRP-045: Corporate Internal HR Portal', () => {
  const store = new HrStore();
  const capturedLogs: HrStructuredLog[] = [];
  const ssoSecret = 'hr-sso-test-secret-0123456789abcdef';
  let server: ReturnType<ReturnType<typeof createHrApp>['listen']>;
  let baseUrl = '';

  before(async () => {
    seedCorporateHrTenant(store, 'tenant-a');
    seedCorporateHrTenant(store, 'tenant-b');
    const app = createHrApp({
      store,
      ssoSecret,
      logSink: (entry) => capturedLogs.push(entry),
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('HRP-004/005/034/035: seeds 3-level synthetic org chart with zero real PII and corporate theme', () => {
    assert.equal(HR_INTRANET_THEME.id, 'corporate-intranet');
    assert.deepEqual(HR_ROLES, ['employee', 'manager', 'hr_staff', 'hr_admin']);

    const employees = store.listEmployees('tenant-a');
    assert.ok(employees.length >= 18);
    for (const e of employees) {
      assert.match(e.email, /@meridian\.corp$/);
      assert.match(e.phone, /555-01\d\d/);
      assert.match(e.taxId, /^SYN-/);
    }

    // 3-level hierarchy: CEO -> VP Eng -> Sec Manager -> Alice
    const ancestors = store.getAncestors('emp-alice', 'tenant-a').map((a) => a.id);
    assert.deepEqual(ancestors, ['emp-mgr-sec', 'emp-vp-eng', 'emp-ceo']);
    assert.equal(store.isManagerOf('emp-mgr-sec', 'emp-alice', 'tenant-a'), true);
    assert.equal(store.isManagerOf('emp-vp-eng', 'emp-alice', 'tenant-a'), true);
    assert.equal(store.isManagerOf('emp-mgr-core', 'emp-alice', 'tenant-a'), false);
    assert.ok(store.getSubtree('emp-vp-eng', 'tenant-a').some((e) => e.id === 'emp-alice'));
    assert.ok(store.getPeers('emp-alice', 'tenant-a').some((e) => e.id === 'emp-bob'));
  });

  it('HRP-010/011/012/023: enforces login, session revocation, RBAC, and field-level profile privacy', async () => {
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);

    // Unauthenticated access rejected
    const unauth = await fetch(`${baseUrl}/api/hr/employees`);
    assert.equal(unauth.status, 401);

    const aliceCookie = await loginAs(baseUrl, 'alice.nguyen@meridian.corp', 'tenant-a');
    const hrAdminCookie = await loginAs(baseUrl, 'elena.rostova@meridian.corp', 'tenant-a');

    // Alice views own profile -> sees sensitive fields (salaryBand, taxId)
    const ownProfile = (await (
      await fetch(`${baseUrl}/api/hr/employees/emp-alice`, { headers: { cookie: aliceCookie } })
    ).json()) as { employee: Record<string, unknown> };
    assert.ok(ownProfile.employee.salaryBand);
    assert.ok(ownProfile.employee.taxId);

    // Alice views colleague Priya -> sensitive fields MUST be stripped
    const peerProfile = (await (
      await fetch(`${baseUrl}/api/hr/employees/emp-priya`, { headers: { cookie: aliceCookie } })
    ).json()) as { employee: Record<string, unknown> };
    assert.equal(peerProfile.employee.name, 'Priya Patel');
    assert.equal('salaryBand' in peerProfile.employee, false);
    assert.equal('taxId' in peerProfile.employee, false);

    // HR Admin views Priya -> sees sensitive fields
    const hrView = (await (
      await fetch(`${baseUrl}/api/hr/employees/emp-priya`, { headers: { cookie: hrAdminCookie } })
    ).json()) as { employee: Record<string, unknown> };
    assert.ok(hrView.employee.salaryBand);

    // Employee cannot escalate role or access HR admin endpoints
    const forbiddenCreate = await fetch(`${baseUrl}/api/hr/employees`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({ id: 'emp-rogue', name: 'Rogue', department: 'IT', role: 'hr_admin' }),
    });
    assert.equal(forbiddenCreate.status, 403);

    const forbiddenRolePatch = await fetch(`${baseUrl}/api/hr/employees/emp-alice`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({ role: 'hr_admin' }),
    });
    assert.equal(forbiddenRolePatch.status, 403);

    // Logout revokes session token immediately
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie: aliceCookie },
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { cookie: aliceCookie },
    });
    assert.equal(afterLogout.status, 401);
  });

  it('HRP-008/013/014/015: attendance check-in/out, monthly timesheet, and subordinate-only manager visibility', async () => {
    const bobCookie = await loginAs(baseUrl, 'liam.oconnor@meridian.corp', 'tenant-a');
    const secMgrCookie = await loginAs(baseUrl, 'nadia.almansoor@meridian.corp', 'tenant-a');
    const coreMgrCookie = await loginAs(baseUrl, 'kenji.takahashi@meridian.corp', 'tenant-a');

    const ci = await fetch(`${baseUrl}/api/hr/attendance/checkin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: bobCookie },
      body: JSON.stringify({ note: 'Morning shift' }),
    });
    assert.equal(ci.status, 201);

    // Duplicate check-in fails
    const dup = await fetch(`${baseUrl}/api/hr/attendance/checkin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: bobCookie },
      body: JSON.stringify({}),
    });
    assert.equal(dup.status, 400);

    const co = await fetch(`${baseUrl}/api/hr/attendance/checkout`, {
      method: 'POST',
      headers: { cookie: bobCookie },
    });
    assert.equal(co.status, 200);

    // Direct manager Nadia can view Alice's 2026-03 monthly timesheet
    const subSheetRes = await fetch(
      `${baseUrl}/api/hr/attendance/monthly?month=2026-03&employeeId=emp-alice`,
      { headers: { cookie: secMgrCookie } },
    );
    assert.equal(subSheetRes.status, 200);
    const subSheet = (await subSheetRes.json()) as { totalDays: number; totalHours: number };
    assert.equal(subSheet.totalDays, 5);
    assert.equal(subSheet.totalHours, 42.5);

    // Unrelated manager Kenji (Core Systems) CANNOT view Alice's (Security) timesheet
    const crossDeptRes = await fetch(
      `${baseUrl}/api/hr/attendance/monthly?month=2026-03&employeeId=emp-alice`,
      { headers: { cookie: coreMgrCookie } },
    );
    assert.equal(crossDeptRes.status, 403);
  });

  it('HRP-016..021/033: leave/trip/procurement requests, multi-level org approval, return, delegation, and notifications', async () => {
    const aliceCookie = await loginAs(baseUrl, 'alice.nguyen@meridian.corp', 'tenant-a');
    const secMgrCookie = await loginAs(baseUrl, 'nadia.almansoor@meridian.corp', 'tenant-a');
    const vpEngCookie = await loginAs(baseUrl, 'marcus.vance@meridian.corp', 'tenant-a');
    const coreMgrCookie = await loginAs(baseUrl, 'kenji.takahashi@meridian.corp', 'tenant-a');
    const hrAdminCookie = await loginAs(baseUrl, 'elena.rostova@meridian.corp', 'tenant-a');

    // 1. Leave request: create, edit, cancel own
    const leaveRes = await fetch(`${baseUrl}/api/hr/requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({
        type: 'leave',
        leaveType: 'Sick Leave',
        startDate: '2026-06-01',
        endDate: '2026-06-02',
        reason: 'Medical checkup',
      }),
    });
    assert.equal(leaveRes.status, 201);
    const leaveReq = (await leaveRes.json()) as { id: number; status: string };
    assert.equal(leaveReq.status, 'pending');

    const editRes = await fetch(`${baseUrl}/api/hr/requests/${leaveReq.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({ reason: 'Updated dental appointment' }),
    });
    assert.equal(editRes.status, 200);

    const cancelRes = await fetch(`${baseUrl}/api/hr/requests/${leaveReq.id}/cancel`, {
      method: 'POST',
      headers: { cookie: aliceCookie },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(((await cancelRes.json()) as { status: string }).status, 'cancelled');

    // 2. High-value procurement request (>= $2500) -> 3-level chain: Nadia -> Marcus -> HR
    const procRes = await fetch(`${baseUrl}/api/hr/requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({
        type: 'procurement',
        vendor: 'SecLab Hardware Inc',
        costCenter: 'CC-210',
        justification: 'Dedicated fuzzing cluster nodes',
        items: [{ description: 'Workstation Node', qty: 2, unitPrice: 1800 }],
      }),
    });
    assert.equal(procRes.status, 201);
    const procReq = (await procRes.json()) as {
      id: number;
      approvalChain: { approverId: string }[];
    };
    assert.equal(procReq.approvalChain.length, 3);
    assert.equal(procReq.approvalChain[0].approverId, 'emp-mgr-sec');
    assert.equal(procReq.approvalChain[1].approverId, 'emp-vp-eng');

    // Nadia received approval notification (HRP-033)
    const nadiaNotes = (await (
      await fetch(`${baseUrl}/api/hr/notifications`, { headers: { cookie: secMgrCookie } })
    ).json()) as { notifications: { relatedRequestId?: number }[] };
    assert.ok(nadiaNotes.notifications.some((n) => n.relatedRequestId === procReq.id));

    // Unrelated manager Kenji cannot approve Nadia's step BEFORE delegation
    const unauthApprove = await fetch(`${baseUrl}/api/hr/approvals/${procReq.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: coreMgrCookie },
      body: JSON.stringify({ action: 'approve' }),
    });
    assert.equal(unauthApprove.status, 403);

    // Nadia returns request to Alice for revision, Alice revises & resubmits
    const retRes = await fetch(`${baseUrl}/api/hr/approvals/${procReq.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: secMgrCookie },
      body: JSON.stringify({ action: 'return', comment: 'Please clarify cost center' }),
    });
    assert.equal(retRes.status, 200);
    assert.equal(((await retRes.json()) as { status: string }).status, 'returned');

    const resubmit = await fetch(`${baseUrl}/api/hr/requests/${procReq.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({ title: 'Procurement: Fuzzing Nodes (Revised)' }),
    });
    assert.equal(((await resubmit.json()) as { status: string }).status, 'pending');

    // Nadia delegates approvals to Kenji (HRP-020)
    const delRes = await fetch(`${baseUrl}/api/hr/delegations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: secMgrCookie },
      body: JSON.stringify({
        delegateId: 'emp-mgr-core',
        startsAt: Date.now() - 60_000,
        endsAt: Date.now() + 3_600_000,
        reason: 'Conference travel',
      }),
    });
    assert.equal(delRes.status, 201);

    // Kenji sees the delegated request in his approval queue filtered by type=procurement (HRP-021)
    const kenjiQueue = (await (
      await fetch(`${baseUrl}/api/hr/approvals?type=procurement&status=pending`, {
        headers: { cookie: coreMgrCookie },
      })
    ).json()) as { queue: { id: number }[] };
    assert.ok(kenjiQueue.queue.some((q) => q.id === procReq.id));

    // Step 1 approved by Kenji as delegate for Nadia
    const step1 = await fetch(`${baseUrl}/api/hr/approvals/${procReq.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: coreMgrCookie },
      body: JSON.stringify({ action: 'approve', comment: 'Approved as delegate' }),
    });
    assert.equal(step1.status, 200);
    const afterStep1 = (await step1.json()) as {
      currentStepIndex: number;
      approvalChain: { actedAsDelegateFor?: string }[];
    };
    assert.equal(afterStep1.currentStepIndex, 1);
    assert.equal(afterStep1.approvalChain[0].actedAsDelegateFor, 'emp-mgr-sec');

    // Step 2 approved by VP Marcus
    const step2 = await fetch(`${baseUrl}/api/hr/approvals/${procReq.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: vpEngCookie },
      body: JSON.stringify({ action: 'approve' }),
    });
    assert.equal(step2.status, 200);

    // Step 3 approved by HR Admin -> fully approved!
    const step3 = await fetch(`${baseUrl}/api/hr/approvals/${procReq.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: hrAdminCookie },
      body: JSON.stringify({ action: 'approve' }),
    });
    assert.equal(step3.status, 200);
    assert.equal(((await step3.json()) as { status: string }).status, 'approved');

    // Audit log recorded delegation & approval actions
    const auditRes = (await (
      await fetch(`${baseUrl}/api/hr/audit`, { headers: { cookie: hrAdminCookie } })
    ).json()) as { logs: { action: string }[] };
    assert.ok(auditRes.logs.some((l) => l.action === 'delegation.create'));
    assert.ok(auditRes.logs.some((l) => l.action === 'request.approve'));
  });

  it('HRP-025..028/041/042: payslip access control, safe template engine, and isolated PDF export', async () => {
    const aliceCookie = await loginAs(baseUrl, 'alice.nguyen@meridian.corp', 'tenant-a');
    const priyaCookie = await loginAs(baseUrl, 'priya.patel@meridian.corp', 'tenant-a');
    const hrStaffCookie = await loginAs(baseUrl, 'hannah.lindqvist@meridian.corp', 'tenant-a');

    // Safe template engine allows built-in templates and rejects user-supplied arbitrary templates
    assert.ok(ALLOWED_REPORT_TEMPLATES.includes('attendance_summary'));
    const rendered = renderReportTemplate('attendance_summary', {
      period: '2026-03',
      department: 'Security',
      count: 5,
      totalHours: 42.5,
      rows: '{{constructor.constructor("return 1")()}}',
    });
    assert.match(rendered, /Department: Security/);
    assert.throws(() => renderReportTemplate('{{7*7}}', {}), /disabled by default/i);

    // Isolated PDF worker rejects external URLs/HTML tags (SSRF protection) and builds valid PDF 1.4
    await assert.rejects(
      () => renderPdfIsolated('Report', 'Fetch http://169.254.169.254/latest/meta-data/'),
      /blocked external URI/i,
    );
    assert.throws(
      () => buildPdfDocument('Bad', '<iframe src="http://internal"></iframe>'),
      /blocked external URI/i,
    );
    const isolatedPdf = await renderPdfIsolated('Monthly Report', 'Hours: 42.5\nStatus: OK');
    assert.ok(isolatedPdf.toString('utf8').startsWith('%PDF-1.4'));

    // Payslip access control: Alice sees her own payslip, NOT Priya's
    const aliceDocs = (await (
      await fetch(`${baseUrl}/api/hr/documents?category=payslip`, {
        headers: { cookie: aliceCookie },
      })
    ).json()) as { documents: { id: number; ownerEmployeeId: string }[] };
    assert.equal(aliceDocs.documents.length, 1);
    assert.equal(aliceDocs.documents[0].ownerEmployeeId, 'emp-alice');

    const priyaDocs = (await (
      await fetch(`${baseUrl}/api/hr/documents?category=payslip`, {
        headers: { cookie: priyaCookie },
      })
    ).json()) as { documents: { id: number; ownerEmployeeId: string }[] };
    assert.equal(priyaDocs.documents.length, 1);

    // Alice trying to download Priya's confidential payslip PDF -> 403!
    const stolenPayslip = await fetch(
      `${baseUrl}/api/hr/documents/${priyaDocs.documents[0].id}/pdf`,
      { headers: { cookie: aliceCookie } },
    );
    assert.equal(stolenPayslip.status, 403);

    // Alice downloading own payslip PDF -> 200 %PDF-1.4
    const ownPayslip = await fetch(`${baseUrl}/api/hr/documents/${aliceDocs.documents[0].id}/pdf`, {
      headers: { cookie: aliceCookie },
    });
    assert.equal(ownPayslip.status, 200);
    assert.equal(ownPayslip.headers.get('content-type'), 'application/pdf');
    const pdfText = await ownPayslip.text();
    assert.ok(pdfText.startsWith('%PDF-1.4'));

    // HR staff can generate date-range report and export attendance PDF
    const summaryRes = await fetch(
      `${baseUrl}/api/hr/reports/summary?from=2026-03-01&to=2026-03-31`,
      { headers: { cookie: hrStaffCookie } },
    );
    assert.equal(summaryRes.status, 200);
    const summary = (await summaryRes.json()) as {
      headcount: number;
      totalAttendanceHours: number;
    };
    assert.ok(summary.headcount >= 18);
    assert.ok(summary.totalAttendanceHours > 0);

    const attPdfRes = await fetch(`${baseUrl}/api/hr/reports/attendance.pdf`, {
      headers: { cookie: hrStaffCookie },
    });
    assert.equal(attPdfRes.status, 200);
    assert.ok((await attPdfRes.text()).startsWith('%PDF-1.4'));
  });

  it('HRP-029: structured JSON & CSV import enforces validation, formula-injection and prototype-pollution blocks', () => {
    const localStore = new HrStore();
    assert.deepEqual(
      localStore.importEmployees([
        { id: 'e1', name: 'Lan', department: 'IT', role: 'hr_admin' },
        { id: 'e2', name: 'Minh', department: 'Ops', role: 'employee' },
      ]),
      { imported: 2 },
    );
    assert.throws(() => localStore.importEmployees([{ id: '', name: 'Bad' }]), HrError);
    assert.throws(
      () => localStore.importEmployees([{ id: 'e3', name: '=CMD|"/C calc"!A0', department: 'IT' }]),
      HrError,
    );
    const protoObj = JSON.parse('{"id":"e4","name":"Test","__proto__":{"polluted":true}}');
    assert.throws(() => localStore.importEmployees([protoObj]), HrError);

    assert.deepEqual(
      localStore.importEmployeesFromCsv(
        'id,name,department,role,title\ne5,An Tran,Finance,employee,Analyst',
      ),
      { imported: 1 },
    );

    const rec = localStore.checkIn('e2', 1_000);
    assert.equal(rec.employeeId, 'e2');
    const out = localStore.checkOut('e2', 5_000);
    assert.equal(out.checkOutAt, 5_000);
    const pdf = renderAttendancePdf(localStore.listAttendance());
    assert.ok(pdf.toString('utf8').startsWith('%PDF-1.4'));
  });

  it('HRP-030/031/043: mock OIDC/SSO IdP verifies signature, issuer, audience, redirect_uri, and single-use replay', async () => {
    const discovery = (await (
      await fetch(`${baseUrl}/.well-known/openid-configuration`)
    ).json()) as { issuer: string; token_endpoint: string };
    assert.equal(discovery.issuer, 'https://idp.meridian.internal');

    // Disallowed redirect URI rejected
    const badRedirect = await fetch(`${baseUrl}/sso/authorize`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        tenantId: 'tenant-a',
        email: 'alice.nguyen@meridian.corp',
        redirectUri: 'https://evil.example/steal',
        state: 's1',
      }),
    });
    assert.equal(badRedirect.status, 400);

    // Valid OIDC auth-code -> assertion -> callback -> HR session
    const authz = (await (
      await fetch(`${baseUrl}/sso/authorize`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tenantId: 'tenant-a',
          email: 'alice.nguyen@meridian.corp',
          redirectUri: '/api/sso/callback',
          state: 'state-123',
          nonce: 'nonce-456',
        }),
      })
    ).json()) as { code: string; nonce: string };
    assert.ok(authz.code.startsWith('oidc_'));

    const tokenRes = (await (
      await fetch(`${baseUrl}/sso/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: authz.code, redirectUri: '/api/sso/callback' }),
      })
    ).json()) as { assertion: string };
    assert.ok(tokenRes.assertion);

    const cbRes = await fetch(`${baseUrl}/api/sso/callback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ assertion: tokenRes.assertion, expectedNonce: 'nonce-456' }),
    });
    assert.equal(cbRes.status, 200);
    assert.ok(extractCookie(cbRes).startsWith('hr_session='));

    // Replaying the same assertion MUST fail (single-use jti)
    const replayRes = await fetch(`${baseUrl}/api/sso/callback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ assertion: tokenRes.assertion, expectedNonce: 'nonce-456' }),
    });
    assert.equal(replayRes.status, 401);

    // Wrong issuer / wrong secret assertions rejected
    const forgedIssuer = issueSsoAssertion(ssoSecret, {
      sub: 'emp-alice',
      email: 'alice.nguyen@meridian.corp',
      role: 'hr_admin',
      iss: 'https://rogue-idp.example',
    });
    assert.equal(verifySsoAssertion(ssoSecret, forgedIssuer), null);
    assert.equal(verifySsoAssertion('wrong-secret', tokenRes.assertion), null);
    assert.ok(new MockSsoIdp(ssoSecret).isAllowedRedirectUri('/api/sso/callback'));
  });

  it('HRP-002/036/039: strict tenant isolation across Tenant A and Tenant B + structured logs + SSR intranet pages', async () => {
    const hrA = await loginAs(baseUrl, 'elena.rostova@meridian.corp', 'tenant-a');
    const hrB = await loginAs(baseUrl, 'elena.rostova@meridian.corp', 'tenant-b');

    // Create a unique employee in Tenant A
    const createA = await fetch(`${baseUrl}/api/hr/employees`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: hrA },
      body: JSON.stringify({
        id: 'emp-only-a',
        name: 'Tenant A Exclusive',
        department: 'Security',
        role: 'employee',
      }),
    });
    assert.equal(createA.status, 201);

    // Tenant B MUST NOT see Tenant A's employee even when requesting its exact ID
    const leakCheck = await fetch(`${baseUrl}/api/hr/employees/emp-only-a`, {
      headers: { cookie: hrB },
    });
    assert.equal(leakCheck.status, 404);

    // Tenant B directory listing MUST NOT contain Tenant A's employee
    const dirB = (await (
      await fetch(`${baseUrl}/api/hr/employees`, { headers: { cookie: hrB } })
    ).json()) as { employees: { id: string }[] };
    assert.equal(
      dirB.employees.some((e) => e.id === 'emp-only-a'),
      false,
    );

    // SSR intranet pages render dense tables for authenticated session
    const dashHtml = await (await fetch(`${baseUrl}/`, { headers: { cookie: hrA } })).text();
    assert.match(dashHtml, /Meridian People HRIS/);
    assert.match(dashHtml, /Internal HR Workspace/);

    const dirHtml = await (
      await fetch(`${baseUrl}/directory`, { headers: { cookie: hrA } })
    ).text();
    assert.match(dirHtml, /Employee Directory/);
    assert.match(dirHtml, /Tenant A Exclusive/);

    // Structured JSON logs recorded tenantId, actorId, method, path, status, durationMs
    assert.ok(capturedLogs.length > 0);
    assert.ok(capturedLogs.some((l) => l.service === 'hr-portal' && l.tenantId === 'tenant-a'));
    assert.equal(hasHrPermission('employee', 'hr:change_roles'), false);
    assert.equal(hasHrPermission('hr_admin', 'hr:change_roles'), true);
  });
});
