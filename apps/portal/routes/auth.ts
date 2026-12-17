import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { sign } from '@core/crypto.ts';
import type { IdentityVerifier } from '@core/identity.ts';
import type { PortalStore } from '@core/store.ts';
import type { Config } from '../config.ts';
import { HttpError, SESSION_COOKIE, type Authed, parse, wrap } from '../http.ts';

const Login = z.object({ code: z.string().min(1).max(100) });
const Register = z.object({
  name: z.string().trim().min(1, 'Hãy nhập tên hiển thị.').max(80, 'Tên hiển thị tối đa 80 ký tự.'),
  email: z.string().trim().email('Email chưa đúng định dạng.').max(120),
});
const UpdateProfile = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Display name cannot be empty.')
    .max(80, 'Display name must be at most 80 characters.')
    .optional(),
  handle: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{0,32}$/, 'Handle may only contain letters, numbers, _ and -.')
    .optional(),
  bio: z.string().trim().max(240, 'Bio must be at most 240 characters.').optional(),
  showOnLeaderboard: z.boolean().optional(),
  preferredDifficulty: z.enum(['apprentice', 'practitioner', 'expert']).optional(),
  weeklyGoalLabs: z.number().int().min(1).max(100).optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      defaultLabTtlMinutes: z.number().int().min(10).max(480).optional(),
      mysteryMode: z.boolean().optional(),
      emailDigest: z.boolean().optional(),
      weeklyGoalLabs: z.number().int().min(1).max(100).optional(),
    })
    .optional(),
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
    user: { id: string; name: string; role: 'student' | 'staff' },
    provider = 'code',
  ) => {
    await store.putUser({ ...user, lastLoginAt: Date.now() });
    await store.addEvent({ uid: user.id, type: 'login', provider, ts: Date.now() });
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${sign(cfg.master, { uid: user.id }, 86400)}; Max-Age=86400; ${cookieAttrs}`,
    );
    res.json(user);
  };

  r.get('/auth/config', (_req, res) =>
    res.json({ social: !!verifier && cfg.socialLogin, codeLogin: cfg.codeLogin }),
  );

  /** QĐ-14: Đăng ký / vào học tự do không cần mã mời. */
  r.post(
    '/register',
    wrap(async (req, res) => {
      if (!(await store.rateHit(`register_${req.ip}`, 20, 5 * 60_000)))
        throw new HttpError(429, 'Thử quá nhiều lần. Đợi vài phút.', 'rate_limited');
      const { name, email } = parse(Register, req.body);
      const normEmail = email.toLowerCase();
      const uid = `u_${hash(normEmail).slice(0, 12)}`;
      const existing = await store.getUser(uid);
      if (existing?.disabled)
        throw new HttpError(403, 'Tài khoản này đã bị tạm khoá.', 'account_disabled');
      const user = {
        id: uid,
        name: existing?.name || name,
        role: (existing?.role ?? 'student') as 'student' | 'staff',
      };
      await store.putUser(user);
      await startSession(res, user, 'open');
    }),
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
      if (!code?.trim()) {
        if (cfg.openSignup) {
          const uid = `u_${hash(ident.key).slice(0, 12)}`;
          const existing = await store.getUser(uid);
          if (existing?.disabled)
            throw new HttpError(403, 'Account is disabled.', 'account_disabled');
          const displayName =
            existing?.name ||
            ident.name?.trim() ||
            ident.email?.split('@')[0] ||
            `Learner ${uid.slice(-4)}`;
          const user = {
            id: uid,
            name: displayName,
            role: (existing?.role ?? 'student') as 'student' | 'staff',
            showOnLeaderboard: existing?.showOnLeaderboard ?? true,
          };
          await store.putUser(user);
          await store.linkIdentity(ident.key, user.id);
          return startSession(res, user, ident.provider);
        }
        throw new HttpError(
          403,
          'This account is not linked to an invite yet. Enter an invite code to continue.',
          'invite_required',
        );
      }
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

  /** Update current user profile and commercial preferences (display name, handle, bio, leaderboard opt-in, preferred difficulty). */
  r.patch(
    '/me',
    auth,
    wrap(async (req, res) => {
      const patch = parse(UpdateProfile, req.body);
      if (
        patch.name === undefined &&
        patch.handle === undefined &&
        patch.bio === undefined &&
        patch.showOnLeaderboard === undefined &&
        patch.preferredDifficulty === undefined &&
        patch.weeklyGoalLabs === undefined &&
        patch.preferences === undefined
      ) {
        throw new HttpError(400, 'At least one profile field is required.', 'bad_input');
      }
      const cur = (req as Authed).user;
      const existing = await store.getUser(cur.id);
      const mergedPrefs =
        patch.preferences !== undefined || patch.weeklyGoalLabs !== undefined
          ? {
              ...existing?.preferences,
              ...patch.preferences,
              ...(patch.weeklyGoalLabs !== undefined
                ? { weeklyGoalLabs: patch.weeklyGoalLabs }
                : {}),
            }
          : existing?.preferences;
      const next = {
        ...existing,
        id: cur.id,
        name: patch.name ?? existing?.name ?? cur.name,
        role: existing?.role ?? cur.role,
        ...(patch.handle !== undefined ? { handle: patch.handle || undefined } : {}),
        ...(patch.bio !== undefined ? { bio: patch.bio || undefined } : {}),
        ...(patch.showOnLeaderboard !== undefined
          ? { showOnLeaderboard: patch.showOnLeaderboard }
          : {}),
        ...(patch.preferredDifficulty !== undefined
          ? { preferredDifficulty: patch.preferredDifficulty }
          : {}),
        ...(mergedPrefs !== undefined ? { preferences: mergedPrefs } : {}),
      };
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

  return r;
}
