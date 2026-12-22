import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store(() => ({
    users: [{ name: 'admin', password: '' }],
    sessions: new Map<string, string>(),
    next: 0,
  }));
  const canon = (v: string) => v.normalize('NFKC').toLowerCase();
  k.post('/api/register', (c) => {
    const s = state(c);
    const name = String(c.body.username ?? '').slice(0, 30);
    const password = String(c.body.password ?? '');
    if (name.length < 3 || password.length < 6 || /\s/.test(name))
      return c.res.status(400).json({ error: 'Username of 3+ and password of 6+ characters.' });
    if (s.users.some((u) => u.name.toLowerCase() === name.toLowerCase()))
      return c.res.status(409).json({ error: 'Username taken.' });
    if (s.users.length > 30)
      return c.res.status(429).json({ error: 'Too many accounts. Reset the lab.' });
    s.users.push({ name, password });
    c.res.status(201).json({ username: name });
  });
  k.post('/api/login', (c) => {
    const s = state(c);
    const user = s.users.find((u) => u.name === c.body.username);
    const password =
      user?.name === 'admin' && !user.password ? c.secret('admin-password') : user?.password;
    if (!user || c.body.password !== password)
      return c.res.status(401).json({ error: 'Wrong username or password.' });
    const session = c.secret('session-' + ++s.next);
    s.sessions.set(session, user.name);
    c.res.json({
      session,
      username: user.name,
      ...(user.name === 'admin' ? { adminNote: c.flag } : {}),
    });
  });
  k.post('/api/password', (c) => {
    const s = state(c);
    const name = s.sessions.get(c.header('x-session'));
    const password = String(c.body.password ?? '');
    if (!name)
      return c.res.status(401).json({ error: 'Send your session in the X-Session header.' });
    if (password.length < 6) return c.res.status(400).json({ error: 'Password of 6+ characters.' });
    // VULN(ch02-unicode-account): the row to update is found by a looser comparison than registration used.
    const row = s.users.find((u) => canon(u.name) === canon(name))!;
    row.password = password;
    c.res.json({ updated: row.name });
  });
  return k.page({
    title: 'Can two different names be the same name?',
    intro: 'Use the example buttons to explore the API.',
    topic: 'authentication',
    examples: [
      {
        label: 'Register',
        method: 'POST',
        path: '/api/register',
        body: '{"username":"guest","password":"secret1"}',
      },
      {
        label: 'Sign in',
        method: 'POST',
        path: '/api/login',
        body: '{"username":"guest","password":"secret1"}',
      },
      {
        label: 'Change password',
        method: 'POST',
        path: '/api/password',
        headers: { 'X-Session': '' },
        body: '{"password":"secret2"}',
      },
    ],
  });
}
