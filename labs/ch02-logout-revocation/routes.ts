import type { Router } from 'express';
import type { LabContext } from '../../apps/lab-shop/context.ts';
import { labKit, str } from '../../apps/lab-shop/kit/lab.ts';

export default function registerRoutes(router: Router, ctx: LabContext) {
  const k = labKit(router, ctx);
  const state = k.store((c) => ({
    access: new Map<string, string>([]),
    refresh: new Map<string, string>([[c.secret('mgr-refresh', 40), 'manager']]),
    n: 0,
  }));
  k.post('/api/session', (c) => {
    if (c.body.username !== 'front' || c.body.password !== 'front123')
      return c.res.status(401).json({ error: 'Invalid credentials.' });
    const st = state(c);
    const access = c.secret('a-' + ++st.n, 40);
    const refresh = c.secret('r-' + st.n, 40);
    st.access.set(access, 'front');
    st.refresh.set(refresh, 'front');
    c.res.json({ accessToken: access, refreshToken: refresh });
  });
  k.post('/api/session/logout', (c) => {
    const st = state(c);
    const user = st.access.get(str(c.body.accessToken));
    // VULN(ch02-logout-revocation): only the access token is revoked; refresh tokens survive.
    st.access.delete(str(c.body.accessToken));
    c.res.json({ signedOut: Boolean(user) });
  });
  k.post('/api/session/refresh', (c) => {
    const st = state(c);
    const user = st.refresh.get(str(c.body.refreshToken));
    if (!user) return c.res.status(401).json({ error: 'Invalid refresh token.' });
    const access = c.secret('a-' + ++st.n, 40);
    st.access.set(access, user);
    c.res.json({ accessToken: access, user });
  });
  k.get('/api/kiosk/log', (c) =>
    c.res.json({
      lines: [
        '09:02 manager signed in',
        '09:02 debug accessToken=' + c.secret('mgr-access', 40),
        '09:02 debug refreshToken=' + c.secret('mgr-refresh', 40),
        '09:40 manager signed out',
      ],
    }),
  );
  k.get('/api/reports/manager', (c) => {
    const user = state(c).access.get(c.header('authorization').replace(/^Bearer /, ''));
    if (user !== 'manager') return c.res.status(403).json({ error: 'Manager session required.' });
    c.res.json({ takingsSeal: c.flag });
  });
  return k.page({
    title: 'Front desk sessions',
    intro:
      'Sign in as front / front123, then copy the returned accessToken into the Sign out example. The kiosk log is at GET /api/kiosk/log.',
    topic: 'Authentication',
    examples: [
      {
        label: 'Sign in',
        method: 'POST',
        path: '/api/session',
        body: '{"username":"front","password":"front123"}',
      },
      {
        label: 'Sign out',
        method: 'POST',
        path: '/api/session/logout',
        body: '{"accessToken":"PASTE"}',
      },
      { label: 'Kiosk log', method: 'GET', path: '/api/kiosk/log' },
      {
        label: 'Refresh',
        method: 'POST',
        path: '/api/session/refresh',
        body: '{"refreshToken":"PASTE"}',
      },
      {
        label: 'Manager report',
        method: 'GET',
        path: '/api/reports/manager',
        headers: { Authorization: 'Bearer PASTE' },
      },
    ],
  });
}
