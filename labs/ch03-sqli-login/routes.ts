import type { Router } from 'express';
import { flagFor } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';
import Database from 'better-sqlite3';
// Each request queries a throwaway in-memory database: injection cannot touch other tenants.
const BLOCKED = /recursive|randomblob|zeroblob|printf|format\s*\(|\bwith\b|replace\s*\(/i;
const tooRisky = (v: string) => v.length > 200 || BLOCKED.test(v);
import { derive } from '../../core/crypto.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.post('/api/staff/login', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const username = String(req.body?.username ?? '');
    const password = String(req.body?.password ?? '');
    if (tooRisky(username) || tooRisky(password))
      return res.status(400).json({ error: 'Input rejected.' });
    const db = new Database(':memory:');
    try {
      db.exec('CREATE TABLE staff(username TEXT, password TEXT, role TEXT)');
      const ins = db.prepare('INSERT INTO staff VALUES (?, ?, ?)');
      ins.run('clerk', 'clerk123', 'clerk');
      ins.run('supervisor', derive(ctx.secret, 'pw', s.tenant, 'sup').slice(0, 24), 'supervisor');
      // VULN(ch03-sqli-login): credentials are interpolated into the authentication query.
      const sql =
        "SELECT username, role FROM staff WHERE username = '" +
        username +
        "' AND password = '" +
        password +
        "'";
      const row = db.prepare(sql).get() as { username: string; role: string } | undefined;
      if (!row) return res.status(401).json({ error: 'Invalid credentials.' });
      res.json({
        signedInAs: row.username,
        role: row.role,
        ...(row.role === 'supervisor' ? { vaultNote: flagFor(ctx.secret, s.tenant) } : {}),
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    } finally {
      db.close();
    }
  });
  return registerWorkbench(router, ctx, {
    title: 'Staff sign-in API',
    intro: 'Internal staff portal. Your test account is clerk / clerk123.',
    topicLabel: 'SQL Injection',
    examples: [
      {
        label: 'Sign in as clerk',
        method: 'POST',
        path: '/api/staff/login',
        body: '{"username":"clerk","password":"clerk123"}',
      },
    ],
  });
}
