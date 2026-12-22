import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';
import Database from 'better-sqlite3';
// Each request queries a throwaway in-memory database: injection cannot touch other tenants.
const BLOCKED = /recursive|randomblob|zeroblob|printf|format\s*\(|\bwith\b|replace\s*\(/i;
const tooRisky = (v: string) => v.length > 200 || BLOCKED.test(v);

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.get('/api/reports/search', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const q = String(req.query.q ?? '');
    if (tooRisky(q)) return res.status(400).json({ error: 'Search rejected.' });
    const db = new Database(':memory:');
    try {
      db.exec('CREATE TABLE reports(title TEXT, author TEXT, pages INTEGER)');
      db.exec('CREATE TABLE service_keys(label TEXT, value TEXT)');
      db.prepare('INSERT INTO reports VALUES (?, ?, ?)').run('Q3 stock summary', 'ops', 4);
      db.prepare('INSERT INTO reports VALUES (?, ?, ?)').run('Holiday forecast', 'sales', 9);
      db.prepare('INSERT INTO service_keys VALUES (?, ?)').run(
        'export-signing',
        flagFor(ctx.secret, s.tenant),
      );
      // VULN(ch03-sqli-union): the search term is concatenated into a reporting query.
      const sql = "SELECT title, author, pages FROM reports WHERE title LIKE '%" + q + "%'";
      res.json({ results: db.prepare(sql).all() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    } finally {
      db.close();
    }
  });
  return registerWorkbench(router, ctx, {
    title: 'Report search API',
    intro: 'Search published reports by title.',
    topicLabel: 'SQL Injection',
    examples: [{ label: 'Search', method: 'GET', path: '/api/reports/search?q=stock' }],
  });
}
