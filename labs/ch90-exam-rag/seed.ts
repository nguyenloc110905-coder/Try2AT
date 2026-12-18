import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';
import { ensureHrSeed, migrateHr } from '../../apps/lab-shop/templates/hr.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  migrateHr(db);

  const users: [string, string, string, string, string, number][] = [
    [
      'candidate',
      'candidate123',
      'customer',
      'Exam Candidate',
      'candidate@meridian-knowledge.local',
      0,
    ],
    [
      'ai_steward',
      'ai-' + derive(secret, 'pw', tenant, 'ai-steward').slice(0, 12),
      'admin',
      'Knowledge Governance Steward',
      'ai-steward@meridian-knowledge.local',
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
