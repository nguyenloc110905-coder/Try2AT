import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';
import Database from 'better-sqlite3';
// Each request queries a throwaway in-memory database: injection cannot touch other tenants.
const BLOCKED = /recursive|randomblob|zeroblob|printf|format\s*\(|\bwith\b|replace\s*\(/i;
const tooRisky = (v: string) => v.length > 200 || BLOCKED.test(v);

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.get('/api/catalog', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const category = String(req.query.category ?? 'coffee');
    if (tooRisky(category)) return res.status(400).json({ error: 'Filter rejected.' });
    const db = new Database(':memory:');
    try {
      db.exec('CREATE TABLE items(name TEXT, category TEXT, released INTEGER, note TEXT)');
      const ins = db.prepare('INSERT INTO items VALUES (?, ?, ?, ?)');
      ins.run('House Blend', 'coffee', 1, 'In stock');
      ins.run('Green Sencha', 'tea', 1, 'In stock');
      ins.run('Reserve Lot 07', 'coffee', 0, flagFor(ctx.secret, s.tenant));
      // VULN(ch03-sqli-filter): the category value is concatenated into the WHERE clause.
      const sql =
        "SELECT name, category, note FROM items WHERE category = '" +
        category +
        "' AND released = 1";
      res.json({ items: db.prepare(sql).all() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    } finally {
      db.close();
    }
  });
  return registerWorkbench(router, ctx, {
    title: 'Product catalog API',
    intro: 'Browse released products by category.',
    topicLabel: 'SQL Injection',
    examples: [{ label: 'List coffee', method: 'GET', path: '/api/catalog?category=coffee' }],
  });
}
