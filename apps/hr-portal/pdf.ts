/**
 * HRP-026 / HRP-027 / HRP-028 / HRP-041 / HRP-042:
 * Safe server-side report template engine + zero-dependency PDF 1.4 generator
 * + isolated PDF worker execution boundary (no outbound network access by default).
 */
import { Worker } from 'node:worker_threads';

export const ALLOWED_REPORT_TEMPLATES = [
  'attendance_summary',
  'leave_summary',
  'department_headcount',
  'payslip_statement',
] as const;

export type ReportTemplateId = (typeof ALLOWED_REPORT_TEMPLATES)[number];

const BUILTIN_TEMPLATES: Readonly<Record<ReportTemplateId, string>> = {
  attendance_summary:
    'Meridian People — Attendance Report ({{period}})\nDepartment: {{department}}\nTotal Entries: {{count}}\nTotal Hours: {{totalHours}}\n\n{{rows}}',
  leave_summary:
    'Meridian People — Requests & Leave Summary ({{period}})\nTotal Requests: {{count}}\nApproved: {{approved}} | Pending: {{pending}} | Rejected: {{rejected}}\n\n{{rows}}',
  department_headcount:
    'Meridian People — Organization Headcount Report ({{period}})\nTotal Active Employees: {{count}}\nDepartments: {{departments}}\n\n{{rows}}',
  payslip_statement:
    'Meridian People — Confidential Payslip Statement\nEmployee: {{employeeName}} ({{employeeCode}})\nPeriod: {{period}}\nDepartment: {{department}}\nCompensation Band: {{salaryBand}}\nSummary: {{summary}}',
};

const EXTERNAL_REF_PATTERNS = [
  /\b(?:https?|ftp|gopher|file|dict|ldap):\/\//i,
  /<\s*(?:iframe|img|script|object|embed|link|meta)\b/i,
];

/**
 * HRP-026 / HRP-042: Safe server-side template renderer.
 * - Accepts ONLY pre-registered template IDs from `ALLOWED_REPORT_TEMPLATES`.
 * - Performs literal placeholder substitution (`{{key}}`) with NO code evaluation (`eval`/`Function`).
 * - User input is treated strictly as inert data and never re-interpolated as template syntax.
 */
export function renderReportTemplate(
  templateId: string,
  data: Readonly<Record<string, string | number>>,
): string {
  if (!(ALLOWED_REPORT_TEMPLATES as readonly string[]).includes(templateId)) {
    throw new Error(
      `Unsupported report template "${templateId}". Custom user templates are disabled by default.`,
    );
  }
  const tpl = BUILTIN_TEMPLATES[templateId as ReportTemplateId];
  return tpl.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_match, key: string) => {
    const val = data[key];
    if (val === undefined || val === null) return '';
    // Strip control chars and prevent nested template directives from being re-evaluated
    const raw = String(val);
    let sanitized = '';
    for (let i = 0; i < raw.length && sanitized.length < 4000; i++) {
      const code = raw.charCodeAt(i);
      const isAllowed =
        code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20 && code !== 0x7f);
      if (isAllowed) sanitized += raw[i];
    }
    return sanitized;
  });
}

/**
 * HRP-041: Reject or sanitize any external URI/markup payloads so the PDF renderer
 * cannot trigger SSRF or remote resource fetching in safe default mode.
 */
export function assertNoExternalPdfReferences(content: string): void {
  for (const re of EXTERNAL_REF_PATTERNS) {
    if (re.test(content)) {
      throw new Error(
        'PDF renderer blocked external URI or embedded markup reference (network access disabled).',
      );
    }
  }
}

function escapePdfText(raw: string): string {
  // Normalize to safe printable ASCII for deterministic PDF 1.4 Type1 Helvetica rendering
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E\n]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '[').replace(/\)/g, ']');
}

/**
 * HRP-027: Generate a valid multi-line `%PDF-1.4` document buffer without external dependencies.
 */
export function buildPdfDocument(
  title: string,
  bodyText: string,
  opts: { allowExternalReferences?: boolean } = {},
): Buffer {
  if (!opts.allowExternalReferences) {
    assertNoExternalPdfReferences(title);
    assertNoExternalPdfReferences(bodyText);
  }

  const allLines = [
    escapePdfText(title),
    '------------------------------------------------------------',
    ...escapePdfText(bodyText).split(/\r?\n/),
  ].slice(0, 58);

  const ops: string[] = ['BT', '/F1 10 Tf', '40 790 Td', '13 TL'];
  for (let i = 0; i < allLines.length; i++) {
    const line = allLines[i].slice(0, 110);
    if (i === 0) {
      ops.push(`(${line}) Tj`);
    } else {
      ops.push(`T* (${line}) Tj`);
    }
  }
  ops.push('ET');
  const stream = ops.join('\n');

  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream
${stream}
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer << /Root 1 0 R >>
%%EOF`;

  return Buffer.from(pdf, 'utf8');
}

const ISOLATED_PDF_WORKER_CODE = `
const { parentPort, workerData } = require('node:worker_threads');

// Defense-in-depth inside isolated PDF worker: remove network globals so no outbound fetch is possible.
globalThis.fetch = () => { throw new Error('Outbound network disabled in PDF worker'); };
const externalPatterns = [
  /\\b(?:https?|ftp|gopher|file|dict|ldap):\\/\\//i,
  /<\\s*(?:iframe|img|script|object|embed|link|meta)\\b/i,
];

function escapePdfText(raw) {
  return String(raw)
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^\\x20-\\x7E\\n]/g, ' ')
    .replace(/\\\\/g, '\\\\\\\\')
    .replace(/\\(/g, '[')
    .replace(/\\)/g, ']');
}

try {
  const { title, bodyText, allowExternalReferences } = workerData;
  if (!allowExternalReferences) {
    for (const re of externalPatterns) {
      if (re.test(String(title)) || re.test(String(bodyText))) {
        throw new Error('PDF worker blocked external URI or embedded markup reference.');
      }
    }
  }
  const allLines = [
    escapePdfText(title),
    '------------------------------------------------------------',
    ...escapePdfText(bodyText).split(/\\r?\\n/),
  ].slice(0, 58);

  const ops = ['BT', '/F1 10 Tf', '40 790 Td', '13 TL'];
  for (let i = 0; i < allLines.length; i++) {
    const line = allLines[i].slice(0, 110);
    ops.push(i === 0 ? '(' + line + ') Tj' : 'T* (' + line + ') Tj');
  }
  ops.push('ET');
  const stream = ops.join('\\n');
  const pdf = '%PDF-1.4\\n' +
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\\n' +
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\\n' +
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\\n' +
    '4 0 obj << /Length ' + Buffer.byteLength(stream, 'utf8') + ' >> stream\\n' +
    stream + '\\n' +
    'endstream endobj\\n' +
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\\n' +
    'trailer << /Root 1 0 R >>\\n' +
    '%%EOF';
  parentPort.postMessage({ ok: true, pdfBase64: Buffer.from(pdf, 'utf8').toString('base64') });
} catch (err) {
  parentPort.postMessage({ ok: false, error: err && err.message ? err.message : 'PDF worker failure' });
}
`;

/**
 * HRP-028 / HRP-041: Execute PDF generation in an isolated worker thread with:
 * - Empty environment (`env: {}`) so no secrets leak into the PDF generator
 * - Outbound `fetch` explicitly disabled inside the worker
 * - Hard execution timeout (`timeoutMs`, default 3000ms)
 * - Resource limits (`maxOldGenerationSizeMb: 64`)
 */
export async function renderPdfIsolated(
  title: string,
  bodyText: string,
  opts: { timeoutMs?: number; allowExternalReferences?: boolean } = {},
): Promise<Buffer> {
  if (!opts.allowExternalReferences) {
    assertNoExternalPdfReferences(title);
    assertNoExternalPdfReferences(bodyText);
  }
  const timeoutMs = opts.timeoutMs ?? 3_000;

  return new Promise<Buffer>((resolve, reject) => {
    const worker = new Worker(ISOLATED_PDF_WORKER_CODE, {
      eval: true,
      env: {},
      workerData: {
        title,
        bodyText,
        allowExternalReferences: Boolean(opts.allowExternalReferences),
      },
      resourceLimits: {
        maxOldGenerationSizeMb: 64,
        maxYoungGenerationSizeMb: 16,
      },
    });

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      void worker.terminate();
      reject(new Error('Isolated PDF worker timed out.'));
    }, timeoutMs);

    worker.once('message', (msg: { ok: boolean; pdfBase64?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      if (msg.ok && msg.pdfBase64) {
        resolve(Buffer.from(msg.pdfBase64, 'base64'));
      } else {
        reject(new Error(msg.error ?? 'PDF generation failed'));
      }
    });

    worker.once('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      reject(err);
    });
  });
}
