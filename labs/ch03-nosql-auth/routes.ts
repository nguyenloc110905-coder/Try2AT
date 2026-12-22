import type { Router } from 'express';
import { flagFor, derive } from '../../core/crypto.ts';
import type { LabContext, LabReq } from '../../apps/lab-shop/context.ts';
import { registerWorkbench } from '../../apps/lab-shop/workbench.ts';

type Filter = string | { $ne?: unknown; $gt?: unknown; $in?: unknown; $regex?: unknown };

/** Only simple patterns, so a hostile expression cannot stall the server. */
const safeMatch = (value: string, pattern: unknown) => {
  if (typeof pattern !== 'string' || pattern.length > 40 || /[(|{]|[*+?].*[*+?]/.test(pattern))
    return false;
  try {
    return new RegExp(pattern).test(value);
  } catch {
    return false;
  }
};
const matches = (value: string, filter: Filter): boolean => {
  if (typeof filter === 'string') return value === filter;
  if (!filter || typeof filter !== 'object') return false;
  const ops = Object.entries(filter);
  return (
    ops.length > 0 &&
    ops.every(([op, arg]) => {
      if (op === '$ne') return value !== arg;
      if (op === '$gt') return typeof arg === 'string' && value > arg;
      if (op === '$in') return Array.isArray(arg) && arg.includes(value);
      if (op === '$regex') return safeMatch(value, arg);
      return false;
    })
  );
};

export default function registerRoutes(router: Router, ctx: LabContext) {
  router.post('/api/members/login', ctx.needTenant, (req, res) => {
    const { s } = req as LabReq;
    const users = [
      { username: 'alice', password: 'alice123', role: 'member' },
      {
        username: 'root_admin',
        password: derive(ctx.secret, 'pw', s.tenant, 'root').slice(0, 24),
        role: 'admin',
      },
    ];
    // VULN(ch03-nosql-auth): request values are used directly as document query filters.
    const user = users.find(
      (u) => matches(u.username, req.body?.username) && matches(u.password, req.body?.password),
    );
    if (!user) return res.status(401).json({ error: 'Invalid credentials.' });
    res.json({
      signedInAs: user.username,
      ...(user.role === 'admin' ? { adminSeal: flagFor(ctx.secret, s.tenant) } : {}),
    });
  });

  return registerWorkbench(router, ctx, {
    title: 'Member sign-in (document database)',
    intro: 'Your test account is alice / alice123.',
    topicLabel: 'NoSQL Injection',
    examples: [
      {
        label: 'Sign in',
        method: 'POST',
        path: '/api/members/login',
        body: '{"username":"alice","password":"alice123"}',
      },
    ],
  });
}
