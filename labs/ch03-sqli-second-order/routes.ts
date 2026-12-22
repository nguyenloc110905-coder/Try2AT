import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';
import Database from 'better-sqlite3';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store((c) => {
    const db = new Database(':memory:');
    db.exec(
      'CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE expenses(owner TEXT, item TEXT, amount INTEGER); CREATE TABLE ledger_keys(purpose TEXT, material TEXT)',
    );
    db.prepare('INSERT INTO ledger_keys VALUES (?, ?)').run('reconciliation', c.flag);
    return { db, users: new Set<string>(), current: '' };
  });
  k.post('/api/signup', (c) => {
    const st = state(c);
    const name = str(c.body.name, 140);
    if (!name || st.users.size > 40) return c.res.status(400).json({ error: 'Name required.' });
    st.db.prepare('INSERT INTO users(name) VALUES (?)').run(name);
    st.users.add(name);
    st.current = name;
    c.res.status(201).json({ signedUpAs: name });
  });
  k.post('/api/expenses', (c) => {
    const st = state(c);
    if (!st.current) return c.res.status(401).json({ error: 'Sign up first.' });
    st.db
      .prepare('INSERT INTO expenses VALUES (?, ?, ?)')
      .run(st.current, str(c.body.item, 60), Number(c.body.amount) || 0);
    st.db.exec('DELETE FROM expenses WHERE rowid < (SELECT MAX(rowid) - 100 FROM expenses)');
    c.res.status(201).json({ saved: true });
  });
  k.get('/api/statement', (c) => {
    const st = state(c);
    if (!st.current) return c.res.status(401).json({ error: 'Sign up first.' });
    if (/recursive|randomblob|zeroblob|printf|format\s*\(|replace\s*\(/i.test(st.current))
      return c.res.status(400).json({ error: 'Export failed.' });
    try {
      // VULN(ch03-sqli-second-order): the stored display name is concatenated into the export query.
      const rows = st.db
        .prepare("SELECT item, amount FROM expenses WHERE owner = '" + st.current + "' LIMIT 20")
        .all();
      c.res.json({ owner: st.current, rows });
    } catch {
      c.res.status(500).json({ error: 'Export failed.' });
    }
  });
  return k.page({
    title: 'Expense portal',
    intro: 'Create an account, add expenses, then export your statement.',
    topic: 'SQL Injection',
    examples: [
      { label: '1. Sign up', method: 'POST', path: '/api/signup', body: '{"name":"Alex"}' },
      {
        label: '2. Add expense',
        method: 'POST',
        path: '/api/expenses',
        body: '{"item":"Taxi","amount":12}',
      },
      { label: '3. Export', method: 'GET', path: '/api/statement' },
    ],
  });
}
