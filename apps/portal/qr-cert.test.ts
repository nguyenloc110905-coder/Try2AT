import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { Client } from '../../cli/harness.ts';
import { MemoryStore } from '../../core/store.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { computeCertificateSignature, generateCertificatePdf } from './pdf-cert.ts';
import { encodeQrMatrix, renderQrDataUri, renderQrSvg } from './qr.ts';

describe('QR Code & Cryptographic PDF Certificates (Batch T6)', () => {
  it('encodes Versions 1-4 verification URLs into valid ISO/IEC 18004 QR matrices', () => {
    // Version 2 payload (18..32 bytes) -> 25x25
    const v2 = encodeQrMatrix('https://t2a.dev/v/T2A-123456');
    assert.equal(v2.length, 25);
    assert.ok(v2.every((row) => row.length === 25));

    // Version 3 payload (33..53 bytes) -> 29x29
    const v3 = encodeQrMatrix('https://academy.try2at.dev/verify/T2A-OWASPC-8F3A19BC');
    assert.equal(v3.length, 29);
    assert.ok(v3.every((row) => row.length === 29));

    // Version 4 payload (54..78 bytes) -> 33x33
    const url = 'https://academy.try2at.dev/verify/T2A-AUTHBUSINESS-8F3A19BC01';
    const m = encodeQrMatrix(url);
    assert.equal(m.length, 33);
    assert.ok(m.every((row) => row.length === 33));

    // Verify 7x7 finder pattern markers in all 3 corners
    const checkFinder = (top: number, left: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
          const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          assert.equal(
            m[top + r]![left + c],
            isOuter || isCore,
            `Finder mismatch at (${top + r}, ${left + c})`,
          );
        }
      }
    };
    checkFinder(0, 0);
    checkFinder(0, 33 - 7);
    checkFinder(33 - 7, 0);

    // Verify dark module at (4 * version + 9, 8) = (25, 8) for Version 4
    assert.equal(m[25]![8], true);

    // Verify timing pattern alternation on row 6 and col 6 between finders
    for (let i = 8; i < 33 - 8; i++) {
      assert.equal(m[6]![i], i % 2 === 0);
      assert.equal(m[i]![6], i % 2 === 0);
    }

    // Verify 5x5 alignment pattern centered at (26, 26) for Version 4
    assert.equal(m[26]![26], true);
    assert.equal(m[25]![26], false);
    assert.equal(m[24]![24], true);
  });

  it('renders crisp vector QR SVG and Base64 data URI with quiet zone for TOTP otpauth:// URIs (Versions 6-9)', () => {
    const otpauthUri =
      'otpauth://totp/Try2AT%20Academy:alice.nguyen@example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Try2AT%20Academy&algorithm=SHA1&digits=6&period=30';
    const matrix = encodeQrMatrix(otpauthUri);
    // ~155 bytes -> Version 7 (45x45) or Version 8 (49x49)
    assert.ok(matrix.length >= 45 && matrix.length <= 53, `Unexpected size: ${matrix.length}`);
    assert.ok(matrix.every((row) => row.length === matrix.length));

    const margin = 4;
    const svg = renderQrSvg(otpauthUri, { moduleSize: 4, margin });
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.endsWith('</svg>'));
    const totalModules = matrix.length + margin * 2;
    assert.ok(svg.includes(`viewBox="0 0 ${totalModules} ${totalModules}"`));
    assert.ok(
      svg.includes(`<rect width="${totalModules}" height="${totalModules}" fill="#ffffff"/>`),
    );
    assert.ok(svg.includes('<path d="M'));
    assert.ok(!svg.includes('<script'));

    const dataUri = renderQrDataUri(otpauthUri, { moduleSize: 4, margin });
    assert.ok(dataUri.startsWith('data:image/svg+xml;base64,'));
    const decoded = Buffer.from(
      dataUri.slice('data:image/svg+xml;base64,'.length),
      'base64',
    ).toString('utf8');
    assert.equal(decoded, svg);
  });

  it('renders vector QR rectangles and HMAC-SHA256 attestation digest into PDF 1.4', () => {
    const sig = computeCertificateSignature({
      secret: 'unit-test-secret-0123456789abcdef',
      certId: 'T2A-OWASPC-DEADBEEF',
      uid: 'u_alice',
      pathId: 'owasp-core',
      issuedAt: 1_750_000_000_000,
    });
    assert.match(sig, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

    const pdf = generateCertificatePdf({
      certId: 'T2A-OWASPC-DEADBEEF',
      recipientName: 'Alice Nguyen',
      recipientHandle: 'alice_sec',
      pathTitle: 'OWASP Web Security Core',
      issuedAt: 1_750_000_000_000,
      solvedCount: 3,
      verificationUrl: 'https://academy.try2at.dev/verify/T2A-OWASPC-DEADBEEF',
      signatureDigest: sig,
    });

    assert.equal(pdf.subarray(0, 8).toString('ascii'), '%PDF-1.4');
    const text = pdf.toString('latin1');
    assert.ok(text.trimEnd().endsWith('%%EOF'));
    assert.ok(text.includes('SCAN TO VERIFY'));
    assert.ok(text.includes(sig));
    assert.ok(text.includes('https://academy.try2at.dev/verify/T2A-OWASPC-DEADBEEF'));
    // Vector QR code emits dozens of filled dark rectangles (`re f`)
    const rectCount = (text.match(/ re f\n/g) ?? []).length;
    assert.ok(rectCount > 60, `Expected > 60 vector QR rectangles, got ${rectCount}`);
  });

  describe('Public certificate verification & revocation API', () => {
    const store = new MemoryStore();
    const cfg = loadConfig({
      MASTER_SECRET: 'qr-cert-test-master-secret-0123456789abcdef',
      WEB_ORIGIN: 'https://academy.try2at.dev',
      LAB_URL_TEMPLATE: 'http://localhost:4100/{lab}',
      ALLOW_UNVERIFIED: '1',
      INTERNAL_API_KEY: 'internal-test-key-0123456789abcdef',
      INVITES: 'staff_cert:u_staff_cert:Admin Staff:staff,stu_e2e:u_stu_e2e:Le Hoang',
    });
    const app = createApp(cfg, store);
    let srv: ReturnType<typeof app.listen>;
    let base = '';

    before(async () => {
      await store.putUser({
        id: 'u_cert',
        name: 'Tran Minh',
        handle: 'tminh',
        role: 'student',
      });
      await store.putCertificate({
        id: 'T2A-ACTIVE-11223344',
        uid: 'u_cert',
        pathId: 'owasp-core',
        pathTitle: 'OWASP Web Security Core',
        issuedAt: 1_750_000_000_000,
        solvedLabIds: ['ch01-orders-idor', 'ch01-info-errors', 'ch01-admin-access'],
      });
      await store.putCertificate({
        id: 'T2A-REVOKE-55667788',
        uid: 'u_cert',
        pathId: 'auth-business-logic',
        pathTitle: 'Authentication & Business Logic',
        issuedAt: 1_750_000_000_000,
        solvedLabIds: ['ch01-checkout-workflow'],
        revokedAt: 1_751_000_000_000,
        revokedReason: 'Academic integrity review',
      });
      await new Promise<void>((resolve) => {
        srv = app.listen(0, '127.0.0.1', () => {
          const { port } = srv.address() as AddressInfo;
          base = `http://127.0.0.1:${port}`;
          resolve();
        });
      });
    });

    after(() => srv.close());

    it('returns valid: true, revoked: false, and signatureDigest for active credentials', async () => {
      const res = await fetch(`${base}/api/public/certificates/T2A-ACTIVE-11223344`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.valid, true);
      assert.equal(body.revoked, false);
      assert.equal(body.revokedAt, null);
      assert.equal(body.revokedReason, null);
      assert.match(
        String(body.signatureDigest),
        /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/,
      );
    });

    it('returns valid: false, revoked: true, revokedAt, and revokedReason for revoked credentials', async () => {
      const res = await fetch(`${base}/api/public/certificates/T2A-REVOKE-55667788`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.valid, false);
      assert.equal(body.revoked, true);
      assert.equal(body.revokedAt, 1_751_000_000_000);
      assert.equal(body.revokedReason, 'Academic integrity review');
    });

    it('serves downloadable PDF containing full public verification URL and vector QR code', async () => {
      const res = await fetch(`${base}/api/certificates/T2A-ACTIVE-11223344/pdf`);
      assert.equal(res.status, 200);
      const buf = Buffer.from(await res.arrayBuffer());
      const str = buf.toString('latin1');
      assert.ok(str.includes('https://academy.try2at.dev/verify/T2A-ACTIVE-11223344'));
      assert.ok(str.includes('SCAN TO VERIFY'));
    });

    it('blocks PDF download for revoked certificates with HTTP 410 certificate_revoked', async () => {
      const res = await fetch(`${base}/api/certificates/T2A-REVOKE-55667788/pdf`);
      assert.equal(res.status, 410);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.code, 'certificate_revoked');
      assert.equal(body.revoked, true);
    });

    it('E2E lifecycle: issue cert -> verify valid -> admin revoke + audit log -> verify revoked & PDF blocked', async () => {
      const student = new Client(base);
      const staff = new Client(base);
      assert.equal((await student.post('/api/login', { code: 'stu_e2e' })).status, 200);
      assert.equal((await staff.post('/api/login', { code: 'staff_cert' })).status, 200);
      assert.equal((await student.patch('/api/me', { handle: 'credential-fixture' })).status, 200);

      const now = Date.now();
      async function completeLab(labId: string) {
        await store.putProgress('u_stu_e2e', labId, {
          firstOpenAt: now - 600_000,
          lastActivityAt: now - 60_000,
          activeMinutes: 15,
          wrongSubmits: 0,
          solvedAt: now - 30_000,
        });
      }
      await completeLab('ch01-orders-idor');
      await completeLab('ch01-info-errors');
      assert.equal(
        (await staff.patch('/api/admin/labs/ch01-admin-access/publish', { published: false }))
          .status,
        200,
      );
      const hidden = (await student.get('/api/paths/owasp-core')).json();
      assert.equal(hidden.certificateId, null);
      assert.equal(hidden.certificateEligible, false);
      assert.equal(hidden.certificateRemaining, 1);
      assert.equal(hidden.certificateUnavailable, 1);
      const hiddenList = (await student.get('/api/paths')).json().paths;
      assert.equal(
        hiddenList.find((path: { id: string }) => path.id === 'owasp-core').certificateId,
        null,
      );
      const hiddenAnalytics = (await student.get('/api/me/analytics')).json().learningPaths;
      assert.equal(
        hiddenAnalytics.find((path: { id: string }) => path.id === 'owasp-core').certificateId,
        null,
      );
      assert.equal(
        (await staff.patch('/api/admin/labs/ch01-admin-access/publish', { published: true }))
          .status,
        200,
      );
      await completeLab('ch01-admin-access');

      const pathRes = await student.get('/api/paths/owasp-core');
      assert.equal(pathRes.status, 200);
      const pathJson = pathRes.json() as { certificateId?: string | null };
      const certId = pathJson.certificateId;
      assert.ok(certId && certId.startsWith('T2A-'), `Expected issued certId, got ${certId}`);

      // Step 1: Verify valid via both /api/verify/:certId and /api/public/certificates/:certId
      const verifyValidRes = await fetch(`${base}/api/verify/${encodeURIComponent(certId)}`);
      assert.equal(verifyValidRes.status, 200);
      const verifyValid = (await verifyValidRes.json()) as Record<string, unknown>;
      assert.equal(verifyValid.valid, true);
      assert.equal(verifyValid.revoked, false);
      assert.equal(verifyValid.revokedAt, null);
      assert.equal(verifyValid.revokedReason, null);
      assert.equal(verifyValid.pdfUrl, `/api/certificates/${encodeURIComponent(certId)}/pdf`);

      const pdfBefore = await fetch(`${base}/api/certificates/${encodeURIComponent(certId)}/pdf`);
      assert.equal(pdfBefore.status, 200);
      assert.equal(pdfBefore.headers.get('content-type'), 'application/pdf');

      const reset = await staff.post('/api/admin/users/u_stu_e2e/progress/reset-all', {
        confirm: 'u_stu_e2e',
      });
      assert.equal(reset.status, 200);
      const afterReset = (await student.get('/api/paths/owasp-core')).json();
      assert.equal(afterReset.completed, false);
      assert.equal(afterReset.solvedSteps, 0);
      assert.equal(afterReset.certificateId, certId);
      assert.equal(afterReset.certificateRevoked, false);
      assert.equal(
        (await fetch(`${base}/api/certificates/${encodeURIComponent(certId)}/pdf`)).status,
        200,
      );

      // Step 2: Unauthorized / student revocation attempts are denied
      const anonRevoke = await fetch(
        `${base}/api/admin/certificates/${encodeURIComponent(certId)}/revoke`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch' },
          body: JSON.stringify({ reason: 'Unauthorized attempt' }),
        },
      );
      assert.equal(anonRevoke.status, 401);

      const studentRevoke = await student.post(
        `/api/admin/certificates/${encodeURIComponent(certId)}/revoke`,
        { reason: 'Student attempt' },
      );
      assert.equal(studentRevoke.status, 403);

      // Step 3: Staff revokes the certificate with a reason
      const reason = 'Confirmed flag sharing during academic integrity audit';
      const revokeRes = await staff.post(
        `/api/admin/certificates/${encodeURIComponent(certId)}/revoke`,
        { reason },
      );
      assert.equal(revokeRes.status, 200);
      const revokeJson = revokeRes.json() as Record<string, unknown>;
      assert.equal(revokeJson.ok, true);
      assert.equal(revokeJson.valid, false);
      assert.equal(revokeJson.revoked, true);
      assert.equal(revokeJson.revokedReason, reason);
      assert.equal(typeof revokeJson.revokedAt, 'number');

      // Durable store record & immutable audit log check
      const storedCert = await store.findCertificateById(certId);
      assert.equal(storedCert?.revoked, true);
      assert.equal(storedCert?.revokedReason, reason);
      assert.equal(typeof storedCert?.revokedAt, 'number');

      const auditLogs = await store.listAuditLogs?.(50);
      const revokeAudit = auditLogs?.find(
        (l) => l.action === 'admin_certificate_revoked' && l.targetId === certId,
      );
      assert.ok(revokeAudit, 'Expected immutable admin_certificate_revoked audit log');
      assert.equal(revokeAudit.uid, 'u_staff_cert');

      // Step 4: Public verification endpoints reflect revoked state and block PDF download
      for (const verifyPath of [
        `/api/verify/${encodeURIComponent(certId)}`,
        `/api/public/certificates/${encodeURIComponent(certId)}`,
      ]) {
        const res = await fetch(`${base}${verifyPath}`);
        assert.equal(res.status, 200);
        const body = (await res.json()) as Record<string, unknown>;
        assert.equal(body.valid, false);
        assert.equal(body.revoked, true);
        assert.equal(body.revokedReason, reason);
        assert.equal(body.pdfUrl, null);
      }

      const pdfAfter = await fetch(`${base}/api/certificates/${encodeURIComponent(certId)}/pdf`);
      assert.equal(pdfAfter.status, 410);
      const pdfAfterJson = (await pdfAfter.json()) as Record<string, unknown>;
      assert.equal(pdfAfterJson.code, 'certificate_revoked');
      const revokedPath = await student.get('/api/paths/owasp-core');
      assert.equal(revokedPath.status, 200);
      assert.equal(revokedPath.json().certificateId, certId);
      assert.equal(revokedPath.json().certificateRevoked, true);
      const progress = (await student.get('/api/me/analytics')).json();
      assert.equal(
        progress.learningPaths.find((path: { id: string }) => path.id === 'owasp-core')
          .certificateRevoked,
        true,
      );
      assert.equal(
        progress.certificates.find((cert: { id: string }) => cert.id === certId).revoked,
        true,
      );
      const profile = await fetch(`${base}/api/public/users/credential-fixture`);
      assert.equal(profile.status, 200);
      assert.ok(
        !(await profile.json()).certificates.some((cert: { id: string }) => cert.id === certId),
      );
    });

    it('masks ch90-exam-* slugs into human-readable competency domains on public /verify & /public/certificates endpoints', async () => {
      await store.putCertificate({
        id: 'T2A-TCWA-EXAM9988',
        uid: 'u_cert',
        pathId: 'exam-tcwa',
        pathTitle: 'Try2AT Certified Web Associate (TCWA)',
        issuedAt: 1_750_500_000_000,
        solvedLabIds: ['ch90-exam-graphql', 'ch90-exam-rag', 'ch90-exam-unmapped'],
      });

      for (const path of [
        '/api/public/certificates/T2A-TCWA-EXAM9988',
        '/api/verify/T2A-TCWA-EXAM9988',
      ]) {
        const res = await fetch(`${base}${path}`);
        assert.equal(res.status, 200);
        const rawText = await res.text();
        assert.ok(
          !rawText.includes('ch90-exam'),
          `${path} must never expose raw ch90-exam-* slugs in public verification payloads`,
        );
        const body = JSON.parse(rawText) as { valid: boolean; solvedLabIds: string[] };
        assert.equal(body.valid, true);
        assert.deepEqual(body.solvedLabIds, [
          'GraphQL Security',
          'AI/RAG Clearance Control',
          'Practical Assessment Stage',
        ]);
      }
    });
  });
});
