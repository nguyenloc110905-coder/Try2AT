import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';
import { ensureHrSeed, migrateHr } from '../../apps/lab-shop/templates/hr.ts';

export const COMPLIANCE_SCHEMA = `
CREATE TABLE IF NOT EXISTS hr_compliance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  record_code TEXT NOT NULL,
  department_scope TEXT NOT NULL,
  title TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  classification TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hr_compliance_tenant
  ON hr_compliance_records(tenant_id, department_scope);
`;

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  migrateHr(db);
  db.exec(COMPLIANCE_SCHEMA);

  const users: [string, string, string, string, string, number][] = [
    ['employee', 'employee123', 'customer', 'Alice Nguyen', 'alice.nguyen@meridian.corp', 0],
    [
      'hradmin',
      'hr-' + derive(secret, 'pw', tenant, 'hradmin').slice(0, 12),
      'admin',
      'Elena Rostova (HR Compliance)',
      'elena.rostova@meridian.corp',
      0,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  // Seed default Meridian People public employee directory, documents, and leave requests
  ensureHrSeed(db, tenant);

  // Seed restricted executive compliance directory record scoped to this tenant
  const createdAt = Date.now() - 3_600_000;
  db.prepare(
    `INSERT INTO hr_compliance_records(
      tenant_id, record_code, department_scope, title, owner_name, classification, summary, created_at
    ) VALUES (?, ?, 'executive_compliance', ?, ?, 'Restricted', ?, ?)`,
  ).run(
    tenant,
    'COMP-EXEC-2026',
    'Executive Compliance Audit & Board Oversight Register',
    'Elena Rostova',
    'Confidential board compliance record restricted to HR compliance administrators. Verification token is attached at delivery time for authorized reviewers.',
    createdAt,
  );
};

export default seed;
