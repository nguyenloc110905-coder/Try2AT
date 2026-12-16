import { Router } from 'express';
import { z } from 'zod';
import { sign } from '../../../core/crypto.ts';
import type { IdentityVerifier } from '../../../core/identity.ts';
import type { PortalStore } from '../../../core/store.ts';
import type { Config } from '../config.ts';
import type { InviteService } from '../invites.ts';
import { HttpError, SESSION_COOKIE, type Authed, parse, wrap } from '../http.ts';

const Login = z.object({ code: z.string().min(1).max(100) });
const Social = z.object({ idToken: z.string().min(20).max(4000), code: z.string().max(100).optional() });

export function authRoutes(cfg: Config, store: PortalStore, auth: any, invites: InviteService, verifier?: IdentityVerifier) {
  const r = Router();
  const cookieAttrs = `HttpOnly; Path=/; SameSite=Lax${cfg.secureCookies ? '; Secure' : ''}`;

  const startSession = async (res: any, user: { id: string; name: string; role: 'student' | 'staff' }, provider = 'code') => {
    if ((await store.getUser(user.id))?.disabled) throw new HttpError(403, 'Tài khoản đã bị khoá. Liên hệ người phụ trách lớp.', 'account_disabled');
    await store.putUser({ ...user, lastLoginAt: Date.now() });
    await store.addEvent({ uid: user.id, type: 'login', provider, ts: Date.now() });
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${sign(cfg.master, { uid: user.id }, 86400)}; Max-Age=86400; ${cookieAttrs}`);
    res.json(user);
  };

  r.get('/auth/config', (_req, res) => res.json({ social: !!verifier && cfg.socialLogin, codeLogin: cfg.codeLogin }));

  r.post('/login', wrap(async (req, res) => {
    if (!cfg.codeLogin) throw new HttpError(403, 'Đăng nhập bằng mã đã tắt. Hãy dùng Google hoặc Facebook.', 'code_login_disabled');
    // Chống dò mã mời: giới hạn theo IP.
    if (!(await store.rateHit(`login_${req.ip}`, 10, 5 * 60_000)))
      throw new HttpError(429, 'Thử quá nhiều lần. Đợi vài phút.', 'rate_limited');
    const { code } = parse(Login, req.body);
    const inv = await invites.resolve(code);
    if (!inv) throw new HttpError(401, 'Mã mời không hợp lệ.', 'invalid_invite');
    const user = { id: inv.id, name: inv.name, role: inv.role };
    await store.putUser(user);
    await startSession(res, user);
  }));

  /**
   * Đăng nhập Google/Facebook. Danh tính xã hội chỉ chứng minh "bạn là ai"; quyền vào vẫn do mã mời.
   * Lần đầu: gửi kèm mã mời để gắn danh tính với tài khoản. Những lần sau không cần mã.
   */
  r.post('/auth/social', wrap(async (req, res) => {
    if (!verifier || !cfg.socialLogin) throw new HttpError(404, 'Đăng nhập xã hội chưa bật.', 'not_enabled');
    if (!(await store.rateHit(`social_${req.ip}`, 20, 5 * 60_000)))
      throw new HttpError(429, 'Thử quá nhiều lần. Đợi vài phút.', 'rate_limited');
    const { idToken, code } = parse(Social, req.body);
    const ident = await verifier.verify(idToken);
    if (!ident) throw new HttpError(401, 'Không xác minh được tài khoản. Thử đăng nhập lại.', 'invalid_identity');

    const linked = await store.getIdentity(ident.key);
    if (linked) {
      const u = await store.getUser(linked);
      if (u) return startSession(res, u, ident.provider);
    }
    if (!code?.trim()) throw new HttpError(403, 'Tài khoản này chưa được gắn với lời mời. Nhập mã mời để tiếp tục.', 'invite_required');
    const inv = await invites.resolve(code);
    if (!inv) throw new HttpError(401, 'Mã mời không hợp lệ.', 'invalid_invite');
    if (!(await store.claimInvite(inv.hash, ident.key)))
      throw new HttpError(409, 'Mã mời này đã được dùng bởi một tài khoản khác.', 'invite_taken');
    const user = { id: inv.id, name: inv.name, role: inv.role };
    await store.putUser(user);
    await store.linkIdentity(ident.key, user.id);
    await startSession(res, user, ident.provider);
  }));

  r.post('/logout', (_req, res) => {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Max-Age=0; ${cookieAttrs}`);
    res.json({ ok: true });
  });

  r.get('/me', auth, (req, res) => res.json((req as Authed).user));
  return r;
}
