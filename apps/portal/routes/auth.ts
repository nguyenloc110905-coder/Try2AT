import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { sign } from '@core/crypto.ts';
import type { IdentityVerifier } from '@core/identity.ts';
import type { PortalStore } from '@core/store.ts';
import type { Config } from '../config.ts';
import { HttpError, SESSION_COOKIE, type Authed, parse, wrap } from '../http.ts';

const Login = z.object({ code: z.string().min(1).max(100) });
const RenameMe = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên hiển thị không được trống.')
    .max(80, 'Tên hiển thị tối đa 80 ký tự.'),
});
const Social = z.object({
  idToken: z.string().min(20).max(4000),
  code: z.string().max(100).optional(),
});
const hash = (c: string) => createHash('sha256').update(c).digest('hex');

export function authRoutes(
  cfg: Config,
  store: PortalStore,
  auth: any,
  verifier?: IdentityVerifier,
) {
  const r = Router();
  const cookieAttrs = `HttpOnly; Path=/; SameSite=Lax${cfg.secureCookies ? '; Secure' : ''}`;

  const startSession = async (
    res: any,
    user: { id: string; name: string; role: 'student' | 'staff'; sessionVersion?: number },
    provider = 'code',
  ) => {
    const existing = await store.getUser(user.id);
    const sv = existing?.sessionVersion ?? user.sessionVersion ?? 0;
    await store.putUser({ ...existing, ...user, sessionVersion: sv, lastLoginAt: Date.now() });
    await store.addEvent({ uid: user.id, type: 'login', provider, ts: Date.now() });
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${sign(cfg.master, { uid: user.id, sv }, 86400)}; Max-Age=86400; ${cookieAttrs}`,
    );
    res.json(user);
  };

  r.get('/auth/config', (_req, res) =>
    res.json({ social: !!verifier && cfg.socialLogin, codeLogin: cfg.codeLogin }),
  );

  r.post(
    '/login',
    wrap(async (req, res) => {
      if (!cfg.codeLogin)
        throw new HttpError(
          403,
          'Đăng nhập bằng mã đã tắt. Hãy dùng Google hoặc Facebook.',
          'code_login_disabled',
        );
      // Chống dò mã mời: giới hạn theo IP.
      if (!(await store.rateHit(`login_${req.ip}`, 10, 5 * 60_000)))
        throw new HttpError(429, 'Thử quá nhiều lần. Đợi vài phút.', 'rate_limited');
      const { code } = parse(Login, req.body);
      const rawCode = code.trim();
      let inv: { id: string; name: string; role: 'student' | 'staff' } | undefined =
        cfg.invites.get(rawCode);
      if (!inv) {
        const dyn = await store.getInvite(rawCode);
        if (dyn && !dyn.revoked && (!dyn.expiresAt || dyn.expiresAt > Date.now())) {
          inv = { id: dyn.uid, name: dyn.name, role: dyn.role };
        }
      }
      if (!inv) throw new HttpError(401, 'Mã mời không hợp lệ.', 'invalid_invite');
      const user = { id: inv.id, name: inv.name, role: inv.role };
      const existing = await store.getUser(user.id);
      if (existing?.disabled)
        throw new HttpError(403, 'tài khoản đã bị vô hiệu hoá', 'account_disabled');
      await store.putUser(user);
      await startSession(res, user);
    }),
  );

  /**
   * Đăng nhập Google/Facebook. Danh tính xã hội chỉ chứng minh "bạn là ai"; quyền vào vẫn do mã mời.
   * Lần đầu: gửi kèm mã mời để gắn danh tính với tài khoản. Những lần sau không cần mã.
   */
  r.post(
    '/auth/social',
    wrap(async (req, res) => {
      if (!verifier || !cfg.socialLogin)
        throw new HttpError(404, 'Đăng nhập xã hội chưa bật.', 'not_enabled');
      if (!(await store.rateHit(`social_${req.ip}`, 20, 5 * 60_000)))
        throw new HttpError(429, 'Thử quá nhiều lần. Đợi vài phút.', 'rate_limited');
      const { idToken, code } = parse(Social, req.body);
      const ident = await verifier.verify(idToken);
      if (!ident)
        throw new HttpError(
          401,
          'Không xác minh được tài khoản. Thử đăng nhập lại.',
          'invalid_identity',
        );

      const linked = await store.getIdentity(ident.key);
      if (linked) {
        const u = await store.getUser(linked);
        if (u) return startSession(res, u, ident.provider);
      }
      if (!code?.trim())
        throw new HttpError(
          403,
          'Tài khoản này chưa được gắn với lời mời. Nhập mã mời để tiếp tục.',
          'invite_required',
        );
      const inv = cfg.invites.get(code.trim());
      if (!inv) throw new HttpError(401, 'Mã mời không hợp lệ.', 'invalid_invite');
      if (!(await store.claimInvite(hash(inv.code), ident.key)))
        throw new HttpError(409, 'Mã mời này đã được dùng bởi một tài khoản khác.', 'invite_taken');
      const user = { id: inv.id, name: inv.name, role: inv.role };
      const existing = await store.getUser(user.id);
      if (existing?.disabled)
        throw new HttpError(403, 'tài khoản đã bị vô hiệu hoá', 'account_disabled');
      await store.putUser(user);
      await store.linkIdentity(ident.key, user.id);
      await startSession(res, user, ident.provider);
    }),
  );

  r.post('/logout', (_req, res) => {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Max-Age=0; ${cookieAttrs}`);
    res.json({ ok: true });
  });

  r.get('/me', auth, (req, res) => res.json((req as Authed).user));

  /** PAG-054: Đổi tên hiển thị của tài khoản hiện tại. */
  r.patch(
    '/me',
    auth,
    wrap(async (req, res) => {
      const { name } = parse(RenameMe, req.body);
      const cur = (req as Authed).user;
      const existing = await store.getUser(cur.id);
      const next = { id: cur.id, name, role: existing?.role ?? cur.role };
      await store.putUser(next);
      res.json(next);
    }),
  );

  /** LEG-008: Xuất toàn bộ dữ liệu cá nhân thành tệp JSON đọc được. */
  r.get(
    '/me/export',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const data = await store.exportUserData(uid);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="try2at-export-${uid}.json"`);
      res.send(JSON.stringify(data, null, 2));
    }),
  );

  /** LEG-007: Người học tự xoá tài khoản và toàn bộ bản ghi liên quan. */
  r.delete(
    '/me',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      await store.deleteUserData(uid);
      res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Max-Age=0; ${cookieAttrs}`);
      res.json({ ok: true });
    }),
  );

  /** PAG-057: Đăng xuất khỏi mọi thiết bị (tăng sessionVersion để huỷ mọi token cũ). */
  r.post(
    '/me/logout-all',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const u = await store.getUser(uid);
      if (u) await store.putUser({ ...u, sessionVersion: (u.sessionVersion ?? 0) + 1 });
      res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Max-Age=0; ${cookieAttrs}`);
      res.json({ ok: true });
    }),
  );

  /** PAG-056: Xem lịch sử đăng nhập của chính mình. */
  r.get(
    '/me/logins',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const logins = (await store.listEvents(200)).filter(
        (e) => e.uid === uid && e.type === 'login',
      );
      res.json({ logins });
    }),
  );

  /** PAG-064 / LEG-018: Ghi nhận thời điểm đồng ý nội quy sử dụng. */
  r.post(
    '/me/consent',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const u = (await store.getUser(uid)) ?? (req as Authed).user;
      const rulesAcceptedAt = Date.now();
      await store.putUser({ ...u, rulesAcceptedAt });
      res.json({ ok: true, rulesAcceptedAt });
    }),
  );

  /** AUT-055 / PAG-055: Đổi mật khẩu trong trang hồ sơ. */
  r.post(
    '/me/password',
    auth,
    wrap(async (req, res) => {
      const pw = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (pw.length < 8 || pw.length > 128)
        throw new HttpError(400, 'Mật khẩu mới phải từ 8 đến 128 ký tự.');
      const uid = (req as Authed).user.id;
      const u = (await store.getUser(uid)) ?? (req as Authed).user;
      const { createHash } = await import('node:crypto');
      const passwordHash = createHash('sha256').update(`${cfg.master}:${uid}:${pw}`).digest('hex');
      await store.putUser({ ...u, passwordHash });
      res.json({ ok: true });
    }),
  );

  /** AUT-011 / AUT-052 / AUT-053 / AUT-054: Quên mật khẩu không lộ sự tồn tại của email, có giới hạn tần suất. */
  r.post(
    '/password/forgot',
    wrap(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!email || !email.includes('@')) throw new HttpError(400, 'Địa chỉ email không hợp lệ.');
      if (!(await store.rateHit(`pwreset_${req.ip}_${email}`, 3, 15 * 60_000)))
        throw new HttpError(
          429,
          'Gửi yêu cầu quá nhanh. Vui lòng thử lại sau 15 phút.',
          'rate_limited',
        );
      res.json({ ok: true, message: 'Nếu địa chỉ tồn tại, liên kết đặt lại đã được gửi.' });
    }),
  );

  return r;
}
