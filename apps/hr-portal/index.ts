/**
 * HRP-008 / HRP-013 / HRP-024 / HRP-027 / HRP-029 / HRP-030 / HRP-031 / HRP-039:
 * Ứng dụng nội bộ HR Portal (chấm công, quản lý nhân sự, import dữ liệu, SSO giả lập, xuất PDF, log có cấu trúc).
 */
import express from 'express';
import { sign, verify } from '../../core/crypto.ts';

export interface Employee {
  id: string;
  name: string;
  department: string;
  role: 'employee' | 'hr_admin';
}

export interface AttendanceRecord {
  id: number;
  employeeId: string;
  checkInAt: number;
  checkOutAt?: number;
}

export class HrError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export class HrStore {
  private employees = new Map<string, Employee>();
  private attendance: AttendanceRecord[] = [];
  private seq = 0;

  upsertEmployee(emp: Employee): Employee {
    this.employees.set(emp.id, emp);
    return emp;
  }

  getEmployee(id: string): Employee | null {
    return this.employees.get(id) ?? null;
  }

  listEmployees(): Employee[] {
    return [...this.employees.values()];
  }

  /** HRP-029: Nhập danh sách nhân viên từ tệp JSON/CSV có cấu trúc. */
  importEmployees(rows: unknown[]): { imported: number } {
    if (!Array.isArray(rows)) throw new HrError(400, 'Dữ liệu nhập phải là mảng.');
    let imported = 0;
    for (const r of rows) {
      if (!r || typeof r !== 'object') throw new HrError(400, 'Bản ghi nhân viên không hợp lệ.');
      const rec = r as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id.trim() : '';
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      const department = typeof rec.department === 'string' ? rec.department.trim() : 'General';
      const role = rec.role === 'hr_admin' ? 'hr_admin' : 'employee';
      if (!id || !name) throw new HrError(400, 'Thiếu id hoặc name trong bản ghi.');
      this.upsertEmployee({ id, name, department, role });
      imported += 1;
    }
    return { imported };
  }

  /** HRP-008 / HRP-013: Ghi nhận chấm công vào / ra. */
  checkIn(employeeId: string, now = Date.now()): AttendanceRecord {
    if (!this.employees.has(employeeId)) throw new HrError(404, 'Không tìm thấy nhân viên.');
    const open = this.attendance.find((a) => a.employeeId === employeeId && !a.checkOutAt);
    if (open) throw new HrError(400, 'Nhân viên đang trong ca làm việc.');
    const rec: AttendanceRecord = { id: ++this.seq, employeeId, checkInAt: now };
    this.attendance.push(rec);
    return rec;
  }

  checkOut(employeeId: string, now = Date.now()): AttendanceRecord {
    const open = this.attendance.find((a) => a.employeeId === employeeId && !a.checkOutAt);
    if (!open) throw new HrError(400, 'Chưa có lượt vào ca để chấm ra.');
    open.checkOutAt = now;
    return open;
  }

  listAttendance(employeeId?: string): AttendanceRecord[] {
    return employeeId
      ? this.attendance.filter((a) => a.employeeId === employeeId)
      : [...this.attendance];
  }
}

/** HRP-030 / HRP-031: Máy chủ định danh SSO giả lập phát hành và xác minh assertion ký HMAC. */
export function issueSsoAssertion(
  ssoSecret: string,
  user: { sub: string; email: string; role: 'employee' | 'hr_admin' },
): string {
  return sign(ssoSecret, user, 300);
}

export function verifySsoAssertion(
  ssoSecret: string,
  token: string,
): { sub: string; email: string; role: 'employee' | 'hr_admin' } | null {
  return verify<{ sub: string; email: string; role: 'employee' | 'hr_admin' }>(ssoSecret, token);
}

/** HRP-027: Tạo tệp PDF tối giản hợp lệ (%PDF-1.4) cho báo cáo chấm công. */
export function renderAttendancePdf(records: readonly AttendanceRecord[]): Buffer {
  const lines = records.map(
    (r) => `${r.id} | ${r.employeeId} | in:${r.checkInAt} | out:${r.checkOutAt ?? '-'}`,
  );
  const text = `Bao cao cham cong (${records.length} luot)\\n` + lines.join('\\n');
  const safe = text.replaceAll('(', '[').replaceAll(')', ']');
  const stream = `BT /F1 10 Tf 40 760 Td (${safe.slice(0, 1200)}) Tj ET`;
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

export function createHrApp(
  store = new HrStore(),
  ssoSecret = 'dev-hr-sso-secret-0123456789abcdef',
) {
  const app = express();
  app.use(express.json());

  /** HRP-039: Ghi log request có cấu trúc JSON. */
  app.use((req, res, next) => {
    const start = performance.now();
    res.on('finish', () => {
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          service: 'hr-portal',
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - start),
        }),
      );
    });
    next();
  });

  app.get('/healthz', (_q, r) => void r.send('ok'));

  app.post('/sso/token', (req, res) => {
    const { sub, email, role } = (req.body ?? {}) as {
      sub?: string;
      email?: string;
      role?: 'employee' | 'hr_admin';
    };
    if (!sub || !email) return void res.status(400).json({ error: 'Thiếu sub hoặc email.' });
    res.json({ assertion: issueSsoAssertion(ssoSecret, { sub, email, role: role ?? 'employee' }) });
  });

  app.post('/api/sso/callback', (req, res) => {
    const { assertion } = (req.body ?? {}) as { assertion?: string };
    const claims = assertion ? verifySsoAssertion(ssoSecret, assertion) : null;
    if (!claims) return void res.status(401).json({ error: 'Assertion SSO không hợp lệ.' });
    res.json({ ok: true, user: claims });
  });

  app.post('/api/hr/attendance/checkin', (req, res) => {
    try {
      const { employeeId } = (req.body ?? {}) as { employeeId?: string };
      res.status(201).json(store.checkIn(String(employeeId ?? '')));
    } catch (err) {
      if (err instanceof HrError) return void res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  app.post('/api/hr/attendance/checkout', (req, res) => {
    try {
      const { employeeId } = (req.body ?? {}) as { employeeId?: string };
      res.json(store.checkOut(String(employeeId ?? '')));
    } catch (err) {
      if (err instanceof HrError) return void res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  app.get('/api/hr/employees', (_q, res) => void res.json({ employees: store.listEmployees() }));

  app.post('/api/hr/import', (req, res) => {
    try {
      const { rows } = (req.body ?? {}) as { rows?: unknown[] };
      res.json(store.importEmployees(rows ?? []));
    } catch (err) {
      if (err instanceof HrError) return void res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  app.get('/api/hr/reports/attendance.pdf', (_req, res) => {
    const buf = renderAttendancePdf(store.listAttendance());
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="attendance.pdf"');
    res.send(buf);
  });

  return app;
}
