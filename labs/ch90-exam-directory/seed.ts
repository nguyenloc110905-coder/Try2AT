import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';
import { ensureHrSeed, migrateHr } from '../../apps/lab-shop/templates/hr.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  migrateHr(db);

  const users: [string, string, string, string, string, number][] = [
    ['candidate', 'candidate123', 'customer', 'Exam Candidate', 'candidate@meridian-exam.local', 0],
    [
      'board_auditor',
      'auditor-' + derive(secret, 'pw', tenant, 'board-auditor').slice(0, 12),
      'admin',
      'Board Governance Auditor',
      'audit@meridian-exam.local',
      0,
    ],
  ];
  const ins = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) ins.run(...u);

  ensureHrSeed(db, tenant);
};

export default seed;
