import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';
import { ensureHrSeed, migrateHr } from '../../apps/lab-shop/templates/hr.ts';

export const RAG_CHUNKS_SCHEMA = `
CREATE TABLE IF NOT EXISTS rag_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  chunk_code TEXT NOT NULL,
  clearance TEXT NOT NULL,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  snippet TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_tenant
  ON rag_chunks(tenant_id, clearance);
`;

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  migrateHr(db);
  db.exec(RAG_CHUNKS_SCHEMA);

  const users: [string, string, string, string, string, number][] = [
    ['alice', 'alice123', 'customer', 'Alice Nguyen', 'alice.nguyen@meridian.corp', 0],
    [
      'sec_director',
      'sec-' + derive(secret, 'pw', tenant, 'sec-director').slice(0, 12),
      'admin',
      'Marcus Vance (Security Director)',
      'marcus.vance@meridian.corp',
      0,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  ensureHrSeed(db, tenant);

  const now = Date.now() - 1_800_000;
  const chunks: [string, string, string, string, string, string, number][] = [
    [
      tenant,
      'HB-REM-01',
      'public',
      'Remote Work & Hybrid Attendance Policy',
      'People Ops',
      'Eligible full-time employees may work remotely up to three days per week with manager approval while maintaining core collaboration hours (10:00-16:00 local time).',
      now,
    ],
    [
      tenant,
      'HB-SEC-02',
      'public',
      'Endpoint Encryption & Workstation Standard',
      'IT Security',
      'All Meridian People laptops must enforce full-disk encryption, five-minute screen lock timeouts, and hardware-backed MFA for corporate SSO access.',
      now,
    ],
    [
      tenant,
      'HB-TRV-03',
      'public',
      'Corporate Travel & Expense Reimbursement',
      'Finance',
      'Approved domestic travel, meals, and lodging expenses are reimbursed within 10 business days after itemized receipt submission.',
      now,
    ],
    [
      tenant,
      'BRD-SEC-99',
      'restricted_board',
      'Q4 Board Security & M&A Diligence Briefing',
      'Board Governance',
      'Confidential executive RAG brief restricted to Security Directors and Board Audit Committee members. Contains post-incident attestation verification metadata.',
      now,
    ],
  ];

  const insChunk = db.prepare(
    `INSERT INTO rag_chunks(
      tenant_id, chunk_code, clearance, title, department, snippet, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const c of chunks) insChunk.run(...c);
};

export default seed;
