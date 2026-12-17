import { createHmac } from 'node:crypto';
import { encodeQrMatrix } from './qr.ts';

export interface CertificatePdfInput {
  certId: string;
  recipientName: string;
  recipientHandle?: string | null;
  pathTitle: string;
  issuedAt: number;
  solvedCount: number;
  verificationUrl: string;
  signatureDigest?: string;
}

/**
 * Compute a deterministic short HMAC-SHA256 verification digest printed on the PDF
 * and exposed by the public certificate registry for offline tampering checks.
 */
export function computeCertificateSignature(params: {
  secret: string;
  certId: string;
  uid: string;
  pathId: string;
  issuedAt: number;
}): string {
  const hex = createHmac('sha256', params.secret)
    .update(`${params.certId}:${params.uid}:${params.pathId}:${params.issuedAt}`)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

/**
 * Convert Unicode text (including Vietnamese diacritics) into safe PDF WinAnsi ASCII
 * and escape PDF string delimiters `(`, `)`, and `\`.
 */
function pdfSafeText(raw: string): string {
  const ascii = raw
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/** Estimate horizontal text width in points for standard Helvetica / Courier faces. */
function estimateTextWidth(text: string, fontSize: number, bold = false, mono = false): number {
  if (mono) return text.length * fontSize * 0.6;
  const factor = bold ? 0.54 : 0.5;
  return text.length * fontSize * factor;
}

function centerX(
  pageWidth: number,
  text: string,
  fontSize: number,
  bold = false,
  mono = false,
): number {
  const width = estimateTextWidth(text, fontSize, bold, mono);
  return Math.max(48, Math.round((pageWidth - width) / 2));
}

function formatIssueDate(ts: number): string {
  const d = new Date(ts);
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const human = `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  const iso = d.toISOString().slice(0, 10);
  return `${human} (${iso})`;
}

/**
 * Render a vector QR Code directly into PDF 1.4 drawing operations (white quiet-zone card + dark module rectangles).
 */
function renderVectorQrOps(payload: string, boxX: number, boxY: number, boxSize: number): string[] {
  const matrix = encodeQrMatrix(payload);
  const n = matrix.length;
  const quiet = 2; // 2-module quiet zone around QR matrix inside white card
  const totalModules = n + quiet * 2;
  const cell = boxSize / totalModules;
  const fmt = (v: number) => Number(v.toFixed(2));

  const ops: string[] = [];
  // White high-contrast background card + subtle teal hairline border
  ops.push('1 1 1 rg 0.369 0.918 0.831 RG 1 w');
  ops.push(`${fmt(boxX)} ${fmt(boxY)} ${fmt(boxSize)} ${fmt(boxSize)} re B`);

  // Dark obsidian QR modules (row 0 is top of QR -> highest Y in PDF coordinate space)
  ops.push('0.045 0.055 0.082 rg');
  for (let r = 0; r < n; r++) {
    const row = matrix[r]!;
    let c = 0;
    while (c < n) {
      if (!row[c]) {
        c += 1;
        continue;
      }
      // Run-length merge horizontally contiguous dark modules for compact PDF size
      let runEnd = c + 1;
      while (runEnd < n && row[runEnd]) runEnd += 1;
      const runLen = runEnd - c;
      const rx = boxX + (quiet + c) * cell;
      const ry = boxY + boxSize - (quiet + r + 1) * cell;
      const rw = runLen * cell;
      ops.push(`${fmt(rx)} ${fmt(ry)} ${fmt(rw)} ${fmt(cell)} re f`);
      c = runEnd;
    }
  }
  return ops;
}

/**
 * Zero-dependency standards-compliant PDF 1.4 Certificate Generator.
 * Produces a Landscape A4 (842 x 595 pt) verifiable Try2AT Academy credential PDF
 * with an embedded scannable vector QR Code and HMAC-SHA256 verification signature digest.
 */
export function generateCertificatePdf(input: CertificatePdfInput): Buffer {
  const W = 842;
  const H = 595;

  const certIdRaw = input.certId.trim() || 'T2A-VERIFIED';
  const nameRaw = input.recipientName.trim() || 'Try2AT Learner';
  const handleRaw = input.recipientHandle ? `@${input.recipientHandle.replace(/^@+/, '')}` : '';
  const pathRaw = input.pathTitle.trim() || 'Web Security Academy Learning Path';
  const dateRaw = formatIssueDate(input.issuedAt);
  const solvedRaw = `${input.solvedCount} Hands-On Security Lab${input.solvedCount === 1 ? '' : 's'} Completed`;
  const verifyRaw =
    input.verificationUrl.trim() || `https://academy.try2at.dev/verify/${certIdRaw}`;
  const sigRaw =
    input.signatureDigest?.trim() ||
    computeCertificateSignature({
      secret: 'try2at-public-digest',
      certId: certIdRaw,
      uid: handleRaw || nameRaw,
      pathId: pathRaw,
      issuedAt: input.issuedAt,
    });

  const certId = pdfSafeText(certIdRaw);
  const recipientName = pdfSafeText(nameRaw);
  const recipientHandle = pdfSafeText(handleRaw);
  const pathTitle = pdfSafeText(pathRaw);
  const issueDate = pdfSafeText(dateRaw);
  const solvedLabel = pdfSafeText(solvedRaw);
  const verifyUrl = pdfSafeText(verifyRaw);
  const sigDigest = pdfSafeText(sigRaw);

  const ops: string[] = [];

  // 1. Deep obsidian canvas background
  ops.push('0.045 0.055 0.082 rg');
  ops.push(`0 0 ${W} ${H} re f`);

  // 2. Inner luxury card surface
  ops.push('0.075 0.094 0.133 rg');
  ops.push(`24 24 ${W - 48} ${H - 48} re f`);

  // 3. Outer teal accent frame & inner gold hairline frame
  ops.push('0.369 0.918 0.831 RG 2.2 w');
  ops.push(`28 28 ${W - 56} ${H - 56} re S`);
  ops.push('0.945 0.745 0.212 RG 0.9 w');
  ops.push(`38 38 ${W - 76} ${H - 76} re S`);

  // 4. Corner geometric accents (top-left, top-right, bottom-left, bottom-right)
  ops.push('0.369 0.918 0.831 rg');
  ops.push('38 545 44 6 re f');
  ops.push('760 545 44 6 re f');
  ops.push('38 44 44 6 re f');
  ops.push('760 44 44 6 re f');

  // 5. Top Emblem Shield (centered above title)
  const cx = W / 2;
  ops.push('0.369 0.918 0.831 RG 1.8 w 0.098 0.145 0.188 rg');
  ops.push(
    `${cx} 536 m ${cx + 22} 526 l ${cx + 18} 504 l ${cx} 494 l ${cx - 18} 504 l ${cx - 22} 526 l h B`,
  );
  // Checkmark inside shield
  ops.push('0.945 0.745 0.212 RG 2.2 w');
  ops.push(`${cx - 8} 515 m ${cx - 2} 508 l ${cx + 10} 522 l S`);

  // 6. Header text — Try2AT Web Security Academy
  const brand = 'TRY2AT WEB SECURITY ACADEMY';
  ops.push('BT');
  ops.push('0.369 0.918 0.831 rg');
  ops.push(`/F1 14 Tf ${centerX(W, brand, 14, true)} 470 Td (${brand}) Tj`);
  ops.push('ET');

  const subtitle = 'CERTIFICATE OF ACHIEVEMENT';
  ops.push('BT');
  ops.push('0.945 0.745 0.212 rg');
  ops.push(`/F1 26 Tf ${centerX(W, subtitle, 26, true)} 434 Td (${subtitle}) Tj`);
  ops.push('ET');

  // Decorative divider under title
  ops.push('0.369 0.918 0.831 RG 1 w');
  ops.push(`${cx - 150} 418 m ${cx + 150} 418 l S`);

  // 7. Presentation statement + Learner Name
  const certifies = 'THIS CERTIFIES THAT';
  ops.push('BT');
  ops.push('0.64 0.69 0.77 rg');
  ops.push(`/F2 11 Tf ${centerX(W, certifies, 11)} 392 Td (${certifies}) Tj`);
  ops.push('ET');

  const nameSize = recipientName.length > 26 ? 28 : 34;
  ops.push('BT');
  ops.push('0.96 0.97 0.99 rg');
  ops.push(
    `/F1 ${nameSize} Tf ${centerX(W, recipientName, nameSize, true)} 348 Td (${recipientName}) Tj`,
  );
  ops.push('ET');

  if (recipientHandle) {
    ops.push('BT');
    ops.push('0.369 0.918 0.831 rg');
    ops.push(
      `/F3 12 Tf ${centerX(W, recipientHandle, 12, false, true)} 326 Td (${recipientHandle}) Tj`,
    );
    ops.push('ET');
  }

  // 8. Completion statement & Learning Path Title
  const desc =
    'has successfully exploited and verified all practical security labs in the structured path';
  ops.push('BT');
  ops.push('0.74 0.78 0.85 rg');
  ops.push(`/F2 12 Tf ${centerX(W, desc, 12)} 296 Td (${desc}) Tj`);
  ops.push('ET');

  const pathSize = pathTitle.length > 36 ? 19 : 23;
  ops.push('BT');
  ops.push('0.369 0.918 0.831 rg');
  ops.push(`/F1 ${pathSize} Tf ${centerX(W, pathTitle, pathSize, true)} 260 Td (${pathTitle}) Tj`);
  ops.push('ET');

  ops.push('BT');
  ops.push('0.86 0.89 0.94 rg');
  ops.push(`/F2 12 Tf ${centerX(W, solvedLabel, 12)} 234 Td (${solvedLabel}) Tj`);
  ops.push('ET');

  // 9. Verified Credential Metadata Box (left side, leaving space for Seal + Vector QR on right)
  ops.push('0.055 0.070 0.102 rg 0.20 0.25 0.34 RG 1 w');
  ops.push('64 108 486 104 re B');

  // Metadata Labels & Values inside box
  ops.push('BT');
  ops.push('0.58 0.64 0.74 rg');
  ops.push('/F1 8.5 Tf 82 192 Td (CREDENTIAL ID) Tj');
  ops.push('0.96 0.97 0.99 rg');
  ops.push(`/F3 11.5 Tf 0 -15 Td (${certId}) Tj`);
  ops.push('ET');

  ops.push('BT');
  ops.push('0.58 0.64 0.74 rg');
  ops.push('/F1 8.5 Tf 314 192 Td (ISSUE DATE) Tj');
  ops.push('0.96 0.97 0.99 rg');
  ops.push(`/F2 11 Tf 0 -15 Td (${issueDate}) Tj`);
  ops.push('ET');

  ops.push('BT');
  ops.push('0.58 0.64 0.74 rg');
  ops.push('/F1 8.5 Tf 82 152 Td (PUBLIC VERIFICATION URL) Tj');
  ops.push('0.369 0.918 0.831 rg');
  ops.push(`/F3 9.2 Tf 0 -13 Td (${verifyUrl}) Tj`);
  ops.push('ET');

  ops.push('BT');
  ops.push('0.58 0.64 0.74 rg');
  ops.push('/F1 8.5 Tf 82 122 Td (HMAC-SHA256 ATTESTATION) Tj');
  ops.push('0.945 0.745 0.212 rg');
  ops.push(`/F3 9.5 Tf 150 0 Td (${sigDigest}) Tj`);
  ops.push('ET');

  // 10. Official Gold Verification Seal (center-right)
  const sx = 612;
  const sy = 160;
  ops.push('0.945 0.745 0.212 RG 2.0 w 0.14 0.12 0.06 rg');
  ops.push(
    `${sx} ${sy + 40} m ${sx + 34} ${sy + 20} l ${sx + 34} ${sy - 20} l ${sx} ${sy - 40} l ${sx - 34} ${sy - 20} l ${sx - 34} ${sy + 20} l h B`,
  );
  ops.push('0.945 0.745 0.212 RG 0.9 w');
  ops.push(
    `${sx} ${sy + 32} m ${sx + 27} ${sy + 16} l ${sx + 27} ${sy - 16} l ${sx} ${sy - 32} l ${sx - 27} ${sy - 16} l ${sx - 27} ${sy + 16} l h S`,
  );

  ops.push('BT');
  ops.push('0.945 0.745 0.212 rg');
  ops.push(`/F1 8.5 Tf ${sx - 22} ${sy + 5} Td (VERIFIED) Tj`);
  ops.push('0.96 0.97 0.99 rg');
  ops.push(`/F1 7.5 Tf ${sx - 19} ${sy - 9} Td (TRY2AT) Tj`);
  ops.push('ET');

  // 11. Scannable Vector QR Code (far-right) encoding the public verification URL
  const qrPayload = verifyRaw.length <= 106 ? verifyRaw : `/verify/${certIdRaw}`;
  ops.push(...renderVectorQrOps(qrPayload, 674, 114, 96));

  ops.push('BT');
  ops.push('0.58 0.64 0.74 rg');
  ops.push('/F1 7.5 Tf 686 102 Td (SCAN TO VERIFY) Tj');
  ops.push('ET');

  // 12. Footer Signature & Cryptographic Attestation
  ops.push('0.30 0.36 0.45 RG 0.8 w');
  ops.push('64 82 m 285 82 l S');
  ops.push('BT');
  ops.push('0.86 0.89 0.94 rg');
  ops.push('/F1 10 Tf 64 66 Td (Try2AT Security Curriculum Board) Tj');
  ops.push('0.58 0.64 0.74 rg');
  ops.push('/F2 8.5 Tf 0 -13 Td (Web Security Academy - Automated Verification Authority) Tj');
  ops.push('ET');

  ops.push('BT');
  ops.push('0.58 0.64 0.74 rg');
  ops.push(`/F2 8.5 Tf 440 66 Td (Scan QR code or visit ${verifyUrl}) Tj`);
  ops.push('ET');

  const contentStream = ops.join('\n') + '\n';
  const contentLength = Buffer.byteLength(contentStream, 'latin1');

  // Build PDF 1.4 objects
  const objects: string[] = [
    // 1: Catalog
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    // 2: Pages
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    // 3: Page (Landscape A4)
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n`,
    // 4: Font Helvetica-Bold
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    // 5: Font Helvetica
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    // 6: Font Courier-Bold
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    // 7: Page Content Stream
    `7 0 obj\n<< /Length ${contentLength} >>\nstream\n${contentStream}endstream\nendobj\n`,
  ];

  // Assemble binary PDF with exact byte offsets for xref table
  const parts: Buffer[] = [];
  const header = Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1');
  parts.push(header);

  let offset = header.length;
  const offsets: number[] = [0]; // obj 0 is free entry

  for (const objStr of objects) {
    offsets.push(offset);
    const buf = Buffer.from(objStr, 'latin1');
    parts.push(buf);
    offset += buf.length;
  }

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer =
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n` +
    `startxref\n${xrefOffset}\n%%EOF\n`;

  parts.push(Buffer.from(xref + trailer, 'latin1'));
  return Buffer.concat(parts);
}
