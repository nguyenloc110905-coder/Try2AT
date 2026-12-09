import { Router } from 'express';
import { z } from 'zod';
import { sign } from '../../../core/crypto.ts';
import type { PortalStore } from '../../../core/store.ts';
import type { Config } from '../config.ts';
import { HttpError, SESSION_COOKIE, type Authed, parse, wrap } from '../http.ts';

const Login = z.object({ code: z.string().min(1).max(100) });

export function authRoutes(cfg: Config, store: PortalStore, auth: any) {
  const r = Router();
  const cookieAttrs = `HttpOnly; Path=/; SameSite=Lax${cfg.secureCookies ? '; Secure' : ''}`;

  r.post('/login', wrap(async (req, res) => {
    // Chống dò mã mời: giới hạn theo IP.
    if (!(await store.rateHit(`login_${req.ip}`, 10, 5 * 60_000)))
      throw new HttpError(429, 'Thử quá nhiều lần. Đợi vài phút.', 'rate_limited');
    const { code } = parse(Login, req.body);
    const inv = cfg.invites.get(code.trim());
    if (!inv) throw new HttpError(401, 'Mã mời không hợp lệ.', 'invalid_invite');
    const user = { id: inv.id, name: inv.name, role: inv.role };
    await store.putUser(user);
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${sign(cfg.master, { uid: user.id }, 86400)}; Max-Age=86400; ${cookieAttrs}`);
    res.json(user);
  }));

  r.post('/logout', (_req, res) => {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Max-Age=0; ${cookieAttrs}`);
    res.json({ ok: true });
  });

  r.get('/me', auth, (req, res) => res.json((req as Authed).user));
  return r;
}
