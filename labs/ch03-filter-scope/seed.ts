import { derive } from '../../core/crypto.ts';
import type { Db, SeedFn } from '../../apps/lab-shop/tenant.ts';
import { ensureBlogSeed, migrateBlog } from '../../apps/lab-shop/templates/blog.ts';

const seed: SeedFn = (db: Db, { secret, tenant }) => {
  migrateBlog(db);

  const users: [string, string, string, string, string, number][] = [
    ['reader', 'reader123', 'customer', 'Mia Nguyen', 'mia@pulseblog.local', 0],
    [
      'editor',
      'ed-' + derive(secret, 'pw', tenant, 'editor').slice(0, 12),
      'admin',
      'PulseBlog Managing Editor',
      'editor@pulseblog.local',
      0,
    ],
  ];
  const insUser = db.prepare(
    'INSERT INTO users(username, password, role, display, email, balance) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const u of users) insUser.run(...u);

  // Populate standard published PulseBlog articles and comments for this tenant
  ensureBlogSeed(db, tenant);

  // Seed one unpublished internal editorial draft (published = 0) scoped to this tenant
  const draftTs = Date.now() - 3_600_000;
  db.prepare(
    `INSERT INTO posts(
      author_id, tenant_id, slug, title, summary, body, category,
      author_name, author_bio, read_time, featured, published, secret_kind, created_at
    ) VALUES (2, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'internal_draft', ?)`,
  ).run(
    tenant,
    'internal-editorial-briefing',
    'Embargoed Draft: Q4 Security Disclosure Coordination Briefing',
    'Internal managing-editor briefing held back from public syndication until vendor patches ship.',
    'CONFIDENTIAL EDITORIAL DRAFT — Do not publish prior to coordinated disclosure window. Verification token is attached at delivery time for authorized editorial reviewers.',
    'Editorial Internal',
    'PulseBlog Managing Editor',
    'Internal editorial security desk.',
    '2 min read',
    draftTs,
  );
};

export default seed;
