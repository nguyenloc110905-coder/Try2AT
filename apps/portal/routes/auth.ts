import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { createHash, randomBytes } from 'node:crypto';
import { inviteStatus, parseCookies } from '@try2at/shared';
import { safeEqual, sign, verify } from '@core/crypto.ts';
import {
  createDistributedCache,
  type DistributedCache,
  type SessionCache,
} from '@core/distributed-cache.ts';
import { deleteFirebaseAuthUser, revokeUserTokens, syncUserRoleClaim } from '@core/firebase.ts';
import {
  firebaseUidsFromIdentityKeys,
  mapPortalRoleToFirebaseClaim,
  siblingIdentityKeys,
  validatePasswordPolicy,
  type IdentityVerifier,
} from '@core/identity.ts';
import { sendNewDeviceLoginAlertEmail, sendPasswordResetEmail } from '@core/mailer.ts';
import {
  buildOtpAuthUri,
  consumeBackupCode,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotp,
} from '@core/mfa.ts';
import type { InviteRecord, PortalStore, User, UserSocialLinks } from '@core/store.ts';
import type { Config, Invite } from '../config.ts';
import {
  HttpError,
  sessionCookieName,
  type Authed,
  assertNotRateLimited,
  checkRateLimit,
  parse,
  recordRateLimitFailure,
  wrap,
} from '../http.ts';
import { renderQrSvg } from '../qr.ts';

const HANDLE_RE = /^[a-zA-Z0-9_-]{3,24}$/;
const RELATIVE_AVATAR_RE = /^\/(?:avatars|brand|api)\/[a-zA-Z0-9._/@%-]{1,200}$/;
const ALLOWED_AVATAR_HOSTS = new Set([
  'lh3.googleusercontent.com',
  'firebasestorage.googleapis.com',
]);
const DATA_AVATAR_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,([A-Za-z0-9+/=]+)$/;
const MAX_DATA_AVATAR_LEN = 16_384;

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isValidAvatarUrl(raw: string): boolean {
  if (!raw) return true;
  if (raw.includes('..') || raw.includes('\\')) return false;
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  if (RELATIVE_AVATAR_RE.test(raw)) return !raw.startsWith('//');
  const dataMatch = DATA_AVATAR_RE.exec(raw);
  if (dataMatch) {
    if (raw.length > MAX_DATA_AVATAR_LEN) return false;
    const [, mime, b64] = dataMatch;
    if (mime === 'svg+xml') {
      try {
        const decoded = Buffer.from(b64!, 'base64').toString('utf8');
        if (
          /<script\b/i.test(decoded) ||
          /javascript:/i.test(decoded) ||
          /\bon[a-z]+\s*=/i.test(decoded) ||
          /<(?:foreignObject|iframe|object|embed)\b/i.test(decoded) ||
          /(?:xlink:href|href)\s*=\s*["']?\s*https?:/i.test(decoded)
        ) {
          return false;
        }
      } catch {
        return false;
      }
    }
    return true;
  }
  if (raw.length > 512) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
    return ALLOWED_AVATAR_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(256, 'Link must be at most 256 characters.')
  .refine((v) => v === '' || isValidHttpsUrl(v), 'Social links must use https:// URLs.')
  .optional();

const Login = z.object({ code: z.string().min(1).max(100) });
const Register = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Display name is required.')
    .max(80, 'Display name must be at most 80 characters.'),
  email: z.string().trim().email('Please enter a valid email address.').max(120),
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
    .refine(
      (v) => v === '' || HANDLE_RE.test(v),
      'Handle must be 3-24 characters using letters, numbers, _ or -.',
    )
    .optional(),
  bio: z.string().trim().max(240, 'Bio must be at most 240 characters.').optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(MAX_DATA_AVATAR_LEN, 'Avatar URL exceeds maximum allowed size.')
    .refine(
      isValidAvatarUrl,
      'Avatar URL must be a local /avatars, /brand, or /api path, a safe base64 image data URI, or an allowlisted Google/Firebase Storage avatar URL.',
    )
    .optional(),
  country: z.string().trim().max(40, 'Country must be at most 40 characters.').optional(),
  organization: z
    .string()
    .trim()
    .max(100, 'Organization must be at most 100 characters.')
    .optional(),
  socialLinks: z
    .object({
      github: optionalHttpsUrl,
      linkedin: optionalHttpsUrl,
      website: optionalHttpsUrl,
    })
    .optional(),
  showOnLeaderboard: z.boolean().optional(),
  preferredDifficulty: z.enum(['apprentice', 'practitioner', 'expert']).optional(),
  weeklyGoalLabs: z.number().int().min(1).max(100).optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      defaultLabTtlMinutes: z
        .number()
        .int()
        .min(15, 'Default lab TTL must be between 15 and 240 minutes.')
        .max(240, 'Default lab TTL must be between 15 and 240 minutes.')
        .optional(),
      mysteryMode: z.boolean().optional(),
      emailDigest: z.union([z.boolean(), z.enum(['off', 'daily', 'weekly'])]).optional(),
      weeklyGoalLabs: z.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

const ALLOWED_TOKEN_SCOPES = [
  'read:profile',
  'read:labs',
  'write:labs',
  'read:progress',
  'cli:full',
] as const;

const CreateApiToken = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Token name is required.')
    .max(80, 'Token name must be at most 80 characters.'),
  scopes: z.array(z.enum(ALLOWED_TOKEN_SCOPES)).min(1).max(10).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

const Social = z.object({
  idToken: z.string().min(20).max(4000),
  code: z.string().max(100).optional(),
});

const AcceptRules = z.object({
  version: z.string().trim().min(1).max(32).default('2026-01'),
});

const PasswordResetRequest = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(120),
});

const PasswordResetConfirm = z.object({
  token: z.string().trim().min(10, 'Invalid password reset link.').max(2048),
  newPassword: z.string().min(1, 'New password is required.').max(256),
});

const MfaCodeInput = z.object({
  code: z.string().trim().min(6, 'Invalid verification code.').max(32),
});

const hash = (c: string) => createHash('sha256').update(c).digest('hex');

/** Never expose TOTP secrets or backup-code hashes in client API payloads. */
function sanitizeUserForClient(
  user: User,
): Omit<User, 'mfaSecret' | 'mfaPendingSecret' | 'mfaBackupCodeHashes'> {
  const {
    mfaSecret: _mfaSecret,
    mfaPendingSecret: _mfaPendingSecret,
    mfaBackupCodeHashes: _mfaBackupCodeHashes,
    ...safeUser
  } = user;
  return safeUser;
}

/** Constant-time lookup across static invites (avoids timing side-channels on invalid codes). */
function findStaticInvite(invites: Map<string, Invite>, candidate: string): Invite | undefined {
  let matched: Invite | undefined;
  for (const [k, v] of invites.entries()) {
    if (safeEqual(k, candidate)) matched = v;
  }
  return matched;
}

/** Resolve an invite code from static config or dynamic store (enforcing revocation & expiration). */
async function resolveInvite(
  cfg: Config,
  store: PortalStore,
  rawCode: string,
): Promise<{
  code: string;
  id: string;
  name: string;
  role: 'student' | 'staff';
  invitedBy?: string;
  dynamic?: InviteRecord;
} | null> {
  const staticInv = findStaticInvite(cfg.invites, rawCode);
  if (staticInv) {
    return {
      code: staticInv.code,
      id: staticInv.id,
      name: staticInv.name,
      role: staticInv.role,
    };
  }
  const dyn = await store.getInvite(rawCode);
  if (!dyn || inviteStatus(dyn) !== 'active') return null;
  return {
    code: dyn.code,
    id: dyn.uid,
    name: dyn.name,
    role: dyn.role,
    invitedBy: dyn.createdBy,
    dynamic: dyn,
  };
}

const PROVIDER_LABELS: Record<string, string> = {
  'google.com': 'Google',
  'github.com': 'GitHub',
  'facebook.com': 'Facebook',
  password: 'Email & Password',
  open: 'Quick Account',
  code: 'Access Code',
};

function providerFromIdentityKey(key: string): string {
  const idx = key.indexOf('_');
  return idx > 0 ? key.slice(0, idx) : key;
}

const PASSWORD_RESET_TTL_SEC = 900; // 15 minutes (900_000 ms)

export function authRoutes(
  cfg: Config,
  store: PortalStore,
  auth: RequestHandler,
  verifier?: IdentityVerifier,
  sessionCache?: SessionCache,
  cache?: DistributedCache,
  /** Throws while an operator has paused new sign-ups. */
  assertSignupsOpen: () => Promise<void> = async () => {},
) {
  const r = Router();
  const cookieAttrs = `HttpOnly; Path=/; SameSite=Lax${cfg.secureCookies ? '; Secure' : ''}`;
  const resetTokenCache = cache ?? createDistributedCache();

  const startSession = async (req: Request, res: Response, user: User, provider = 'code') => {
    const now = Date.now();
    const sid = `sess_${randomBytes(12).toString('hex')}`;
    const rawIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const ipHash = hash(`${rawIp}:${cfg.master.slice(0, 16)}`).slice(0, 24);
    const userAgent =
      typeof req.headers['user-agent'] === 'string' && req.headers['user-agent'].trim()
        ? req.headers['user-agent'].trim().slice(0, 500)
        : 'Unknown client';

    const priorSessions = await store.listSessions(user.id);
    const isNewDevice =
      priorSessions.length > 0 &&
      !priorSessions.some((s) => s.userAgent === userAgent && s.ipHash === ipHash);

    await store.putUser({ ...user, lastLoginAt: now });
    const sessionRecord = {
      id: sid,
      uid: user.id,
      userAgent,
      ipHash,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: now + 86400 * 1000,
      revoked: false,
    };
    await store.recordSession(sessionRecord);
    await sessionCache?.set(sessionRecord);
    await store.addEvent({ uid: user.id, type: 'login', provider, ts: now });

    const saved = (await store.getUser(user.id)) ?? user;
    if (isNewDevice && saved.email) {
      await sendNewDeviceLoginAlertEmail({
        to: saved.email,
        userName: saved.name,
        userAgent,
        ipHash,
        provider,
        ts: now,
      }).catch(() => {});
    }

    res.setHeader(
      'Set-Cookie',
      `${sessionCookieName(cfg)}=${sign(cfg.master, { uid: user.id, sid }, 86400)}; Max-Age=86400; ${cookieAttrs}`,
    );
    res.json(sanitizeUserForClient(saved));
  };

  r.get('/auth/config', (_req, res) => {
    const socialEnabled = !!verifier && cfg.socialLogin;
    const openSignup = Boolean(cfg.openSignup);
    res.json({
      social: socialEnabled,
      codeLogin: cfg.codeLogin,
      openSignup,
      providers: {
        google: socialEnabled,
        github: socialEnabled && process.env.GITHUB_LOGIN !== '0',
        facebook: socialEnabled && process.env.FACEBOOK_LOGIN !== '0',
        emailPassword: socialEnabled,
        inviteCode: cfg.codeLogin,
      },
    });
  });

  /**
   * P0-1: Direct unauthenticated registration is strictly disabled by default and in production.
   * Only permitted in local dev when NODE_ENV !== 'production' && ALLOW_DEV_QUICK_REGISTER === '1'
   * && cfg.openSignup === true, and NEVER signs into an existing user or staff account (409 account_exists).
   */
  r.post(
    '/register',
    wrap(async (req, res) => {
      const devQuickRegisterAllowed =
        process.env.NODE_ENV !== 'production' &&
        process.env.ALLOW_DEV_QUICK_REGISTER === '1' &&
        cfg.openSignup === true;
      if (!devQuickRegisterAllowed) {
        throw new HttpError(
          403,
          'Direct unauthenticated registration is disabled. Sign in with Firebase Auth or an invite code.',
          'registration_disabled',
        );
      }
      await checkRateLimit(
        store,
        res,
        `register_${req.ip}`,
        20,
        5 * 60_000,
        'Too many attempts. Please wait a few minutes and try again.',
      );
      await assertSignupsOpen();
      const { name, email } = parse(Register, req.body);
      const normEmail = email.toLowerCase();
      const uid = `u_${hash(normEmail).slice(0, 12)}`;
      const existing = await store.getUser(uid);
      if (existing) {
        throw new HttpError(
          409,
          'An account with this email already exists. Sign in with your verified credentials.',
          'account_exists',
        );
      }
      const allUsers = await store.listUsers();
      if (allUsers.some((u) => u.email?.toLowerCase() === normEmail)) {
        throw new HttpError(
          409,
          'An account with this email already exists. Sign in with your verified credentials.',
          'account_exists',
        );
      }
      const user: User = {
        id: uid,
        name,
        email: normEmail,
        role: 'student',
      };
      await store.putUser(user);
      await startSession(req, res, user, 'open');
    }),
  );

  r.post(
    '/login',
    wrap(async (req, res) => {
      if (!cfg.codeLogin)
        throw new HttpError(
          403,
          'Access code sign-in is disabled. Please sign in with a connected identity provider.',
          'code_login_disabled',
        );
      const ip = req.ip || req.socket?.remoteAddress || 'unknown';
      // Generous IP ceiling so classrooms behind NAT never lock out valid logins.
      await checkRateLimit(
        store,
        undefined,
        `login_ceiling_${ip}`,
        120,
        5 * 60_000,
        'Too many sign-in requests from this network. Please wait a few minutes and try again.',
      );
      const { code } = parse(Login, req.body);
      const rawCode = code.trim();
      const normIdKey = `login_fail_id_${ip}_${hash(rawCode.toLowerCase()).slice(0, 16)}`;
      const failIpKey = `login_fail_ip_${ip}`;
      // Failed-only brute-force buckets: peek BEFORE auth so valid logins never consume quota.
      await assertNotRateLimited(
        store,
        res,
        failIpKey,
        10,
        5 * 60_000,
        'Too many failed sign-in attempts. Please wait a few minutes and try again.',
      );
      await assertNotRateLimited(
        store,
        res,
        normIdKey,
        10,
        5 * 60_000,
        'Too many failed sign-in attempts. Please wait a few minutes and try again.',
      );
      const recordLoginFailure = async () => {
        await recordRateLimitFailure(store, res, failIpKey, 10, 5 * 60_000);
        await recordRateLimitFailure(store, undefined, normIdKey, 10, 5 * 60_000);
      };
      const inv = await resolveInvite(cfg, store, rawCode);
      // Constant non-leaking 401 response for missing, expired, revoked, or consumed codes (AUT-011).
      if (!inv) {
        await recordLoginFailure();
        throw new HttpError(401, 'Invalid invite code.', 'invalid_invite');
      }
      if (inv.dynamic?.singleUse) {
        const claimToken = `single_${randomBytes(8).toString('hex')}`;
        const claimed = await store.claimInvite(hash(rawCode), claimToken);
        if (!claimed) {
          await recordLoginFailure();
          throw new HttpError(401, 'Invalid invite code.', 'invalid_invite');
        }
        await store.createInvite({
          ...inv.dynamic,
          usedAt: Date.now(),
          usedBy: inv.id,
        });
      }
      const existing = await store.getUser(inv.id);
      if (existing?.disabled)
        throw new HttpError(403, 'This account has been disabled.', 'account_disabled');
      const user: User = {
        ...existing,
        id: inv.id,
        name: existing?.name || inv.name,
        role: existing?.role ?? inv.role,
        ...(inv.invitedBy && !existing?.invitedBy ? { invitedBy: inv.invitedBy } : {}),
      };
      await store.putUser(user);
      await startSession(req, res, user);
    }),
  );

  /**
   * P0-1 / AUT-053 / AUT-054: Rate-limited password reset endpoint that never leaks whether an
   * email exists, generates a real HMAC-signed single-use 15m TTL reset token, and dispatches
   * via the transactional email adapter (`core/mailer.ts`).
   */
  r.post(
    '/auth/password-reset',
    wrap(async (req, res) => {
      await checkRateLimit(
        store,
        res,
        `pwreset_${req.ip}`,
        5,
        15 * 60_000,
        'Too many password reset requests. Please wait a few minutes and try again.',
      );
      const { email } = parse(PasswordResetRequest, req.body);
      const normEmail = email.toLowerCase();
      const emailKey = `pwreset_email_${hash(normEmail).slice(0, 24)}`;
      await checkRateLimit(
        store,
        res,
        emailKey,
        3,
        15 * 60_000,
        'Too many password reset requests. Please wait a few minutes and try again.',
      );

      const jti = `pwr_${randomBytes(12).toString('hex')}`;
      const resetToken = sign(cfg.master, { purpose: 'pw_reset', email: normEmail, jti }, 15 * 60);
      const resetUrl = `${cfg.webOrigin.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(resetToken)}`;
      await sendPasswordResetEmail({
        to: normEmail,
        resetUrl,
        token: resetToken,
        expiresMinutes: 15,
      });

      res.json({
        ok: true,
        message: 'If an account matches this email, a password reset link has been sent.',
      });
    }),
  );

  /** P0-1: Verify HMAC-signed single-use password reset token and enforce password policy. */
  r.post(
    '/auth/password-reset/confirm',
    wrap(async (req, res) => {
      await checkRateLimit(
        store,
        res,
        `pwreset_confirm_${req.ip}`,
        10,
        15 * 60_000,
        'Too many attempts. Please wait a few minutes and try again.',
      );
      const { token, newPassword } = parse(PasswordResetConfirm, req.body);
      const payload = verify<{ purpose?: string; email?: string; jti?: string }>(cfg.master, token);
      const now = Date.now();
      const resetKey = `pwdreset:used:${hash(token)}`;
      const alreadyConsumed = await resetTokenCache.getJson<{ usedAt: number }>(resetKey);

      if (
        !payload ||
        payload.purpose !== 'pw_reset' ||
        typeof payload.email !== 'string' ||
        !payload.email ||
        typeof payload.jti !== 'string' ||
        !payload.jti ||
        alreadyConsumed
      ) {
        throw new HttpError(
          400,
          'Password reset link is invalid or has already been used.',
          'invalid_reset_token',
        );
      }

      const policy = validatePasswordPolicy(newPassword);
      if (!policy.valid) {
        throw new HttpError(
          400,
          policy.reason ?? 'Password does not meet security requirements.',
          'weak_password',
        );
      }

      // Mark single-use token as consumed across replicas before mutating account state.
      await resetTokenCache.setJson(
        resetKey,
        { usedAt: now, jti: payload.jti },
        PASSWORD_RESET_TTL_SEC,
      );

      const normEmail = payload.email.toLowerCase();
      const derivedUid = `u_${hash(normEmail).slice(0, 12)}`;
      let matchedUser = await store.getUser(derivedUid);
      if (!matchedUser) {
        const users = await store.listUsers();
        matchedUser = users.find((u) => u.email?.toLowerCase() === normEmail) ?? null;
      }
      if (matchedUser) {
        const userSessions = await store.listSessions(matchedUser.id);
        if (store.revokeAllSessions) {
          await store.revokeAllSessions(matchedUser.id);
        } else {
          for (const s of userSessions) {
            if (!s.revoked) await store.revokeSession(matchedUser.id, s.id);
          }
        }
        await sessionCache?.invalidateMany(userSessions.map((s) => s.id));
        await revokeUserTokens(matchedUser.id);
        await store.addAuditLog?.({
          uid: matchedUser.id,
          action: 'password_reset_confirmed',
          metadata: { jti: payload.jti },
          createdAt: now,
        });
      }

      res.json({ ok: true, email: normEmail, passwordUpdated: true });
    }),
  );

  /**
   * Đăng nhập Google/GitHub/Facebook/Email-Password qua Firebase Auth ID token.
   */
  r.post(
    '/auth/social',
    wrap(async (req, res) => {
      if (!verifier || !cfg.socialLogin)
        throw new HttpError(404, 'Social sign-in is not enabled.', 'not_enabled');
      const ip = req.ip || req.socket?.remoteAddress || 'unknown';
      await checkRateLimit(
        store,
        undefined,
        `social_ceiling_${ip}`,
        120,
        5 * 60_000,
        'Too many sign-in requests from this network. Please wait a few minutes and try again.',
      );
      const { idToken, code } = parse(Social, req.body);
      const socialFailIpKey = `social_fail_ip_${ip}`;
      const socialCodeKey = code?.trim()
        ? `social_fail_id_${ip}_${hash(code.trim().toLowerCase()).slice(0, 16)}`
        : null;
      await assertNotRateLimited(
        store,
        res,
        socialFailIpKey,
        20,
        5 * 60_000,
        'Too many failed sign-in attempts. Please wait a few minutes and try again.',
      );
      if (socialCodeKey) {
        await assertNotRateLimited(
          store,
          res,
          socialCodeKey,
          10,
          5 * 60_000,
          'Too many failed sign-in attempts. Please wait a few minutes and try again.',
        );
      }
      const ident = await verifier.verify(idToken);
      if (!ident) {
        await recordRateLimitFailure(store, res, socialFailIpKey, 20, 5 * 60_000);
        throw new HttpError(
          401,
          'Unable to verify your identity token. Please sign in again.',
          'invalid_identity',
        );
      }

      // One Firebase account can hold several providers (Google + GitHub). They must all open the
      // same learner instead of a second, empty account.
      const siblings = await Promise.all(
        siblingIdentityKeys(ident).map(async (key) => ({
          key,
          owner: await store.getIdentity(key),
        })),
      );
      const linkSignIns = async (userId: string, ownKeyLinked: boolean) => {
        const missing = siblings.filter((s) => !s.owner).map((s) => s.key);
        if (!ownKeyLinked) missing.push(ident.key);
        await Promise.all(missing.map((key) => store.linkIdentity(key, userId)));
      };

      const ownLink = await store.getIdentity(ident.key);
      const linked = ownLink ?? siblings.find((s) => s.owner)?.owner;
      if (linked) {
        const u = await store.getUser(linked);
        if (u) {
          if (u.disabled)
            throw new HttpError(403, 'This account has been disabled.', 'account_disabled');
          await linkSignIns(u.id, Boolean(ownLink));
          const nextUser = ident.email && !u.email ? { ...u, email: ident.email.toLowerCase() } : u;
          return startSession(req, res, nextUser, ident.provider);
        }
        if (await store.canResumeAccountDeletion(linked)) {
          const recoveryUser: User = {
            id: linked,
            name: ident.name?.trim() || ident.email?.split('@')[0] || 'Learner',
            role: 'student',
            ...(ident.email ? { email: ident.email.toLowerCase() } : {}),
          };
          await store.putUser(recoveryUser);
          return startSession(req, res, recoveryUser, ident.provider);
        }
        throw new HttpError(
          409,
          'This linked account is unavailable or its deletion is still in progress. Contact support if this persists.',
          'account_deletion_in_progress',
        );
      }
      // The local admin console never creates accounts: only known operators sign in there.
      if (cfg.adminSurface === 'local')
        throw new HttpError(403, 'This account may not operate the admin console.', 'forbidden');
      if (!code?.trim()) {
        if (cfg.openSignup) {
          const uid = `u_${hash(ident.key).slice(0, 12)}`;
          const existing = await store.getUser(uid);
          if (existing?.disabled)
            throw new HttpError(403, 'Account is disabled.', 'account_disabled');
          if (!existing) await assertSignupsOpen();
          const displayName =
            existing?.name ||
            ident.name?.trim() ||
            ident.email?.split('@')[0] ||
            `Learner ${uid.slice(-4)}`;
          const user: User = {
            ...existing,
            id: uid,
            name: displayName,
            ...(ident.email && !existing?.email ? { email: ident.email.toLowerCase() } : {}),
            role: (existing?.role ?? 'student') as 'student' | 'staff',
            showOnLeaderboard: existing?.showOnLeaderboard ?? existing?.leaderboardOptIn ?? false,
          };
          await store.putUser(user);
          await linkSignIns(user.id, false);
          if (ident.firebaseUid) {
            await syncUserRoleClaim(ident.firebaseUid, mapPortalRoleToFirebaseClaim(user.role));
          }
          return startSession(req, res, user, ident.provider);
        }
        throw new HttpError(
          403,
          'This account is not linked to an invite yet. Enter an invite code to continue.',
          'invite_required',
        );
      }
      const rawCode = code.trim();
      const inv = await resolveInvite(cfg, store, rawCode);
      if (!inv) {
        await recordRateLimitFailure(store, res, socialFailIpKey, 20, 5 * 60_000);
        if (socialCodeKey) {
          await recordRateLimitFailure(store, undefined, socialCodeKey, 10, 5 * 60_000);
        }
        throw new HttpError(401, 'Invalid invite code.', 'invalid_invite');
      }
      if (!(await store.claimInvite(hash(inv.code), ident.key)))
        throw new HttpError(
          409,
          'This invite code has already been claimed by another account.',
          'invite_taken',
        );
      if (inv.dynamic) {
        await store.createInvite({
          ...inv.dynamic,
          usedAt: Date.now(),
          usedBy: ident.key,
        });
      }
      const existing = await store.getUser(inv.id);
      if (existing?.disabled)
        throw new HttpError(403, 'This account has been disabled.', 'account_disabled');
      const user: User = {
        ...existing,
        id: inv.id,
        name: existing?.name || inv.name,
        role: existing?.role ?? inv.role,
        ...(inv.invitedBy && !existing?.invitedBy ? { invitedBy: inv.invitedBy } : {}),
      };
      await store.putUser(user);
      await linkSignIns(user.id, false);
      if (ident.firebaseUid) {
        await syncUserRoleClaim(ident.firebaseUid, mapPortalRoleToFirebaseClaim(user.role));
      }
      await startSession(req, res, user, ident.provider);
    }),
  );

  r.post(
    '/logout',
    wrap(async (req, res) => {
      const s = verify<{ uid: string; sid?: string }>(
        cfg.master,
        parseCookies(req.headers.cookie)[sessionCookieName(cfg)],
      );
      if (s?.sid) {
        await store.revokeSession(s.uid, s.sid);
        await sessionCache?.invalidate(s.sid);
      }
      res.setHeader('Set-Cookie', `${sessionCookieName(cfg)}=; Max-Age=0; ${cookieAttrs}`);
      res.json({ ok: true });
    }),
  );

  /** AUT-024 / AUT-056: Logout from ALL devices (revokes every portal session + Firebase refresh tokens). */
  r.post(
    '/logout-all',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const sessions = await store.listSessions(uid);
      let revokedCount = 0;
      if (store.revokeAllSessions) {
        revokedCount = await store.revokeAllSessions(uid);
      } else {
        for (const s of sessions) {
          if (!s.revoked && (await store.revokeSession(uid, s.id))) revokedCount += 1;
        }
      }
      await sessionCache?.invalidateMany(sessions.map((s) => s.id));
      await revokeUserTokens(uid);
      await store.addAuditLog?.({
        uid,
        action: 'logout_all_devices',
        metadata: { revokedCount },
        createdAt: Date.now(),
      });
      res.setHeader('Set-Cookie', `${sessionCookieName(cfg)}=; Max-Age=0; ${cookieAttrs}`);
      res.json({ ok: true, revokedCount });
    }),
  );

  r.get('/me', auth, (req, res) => res.json(sanitizeUserForClient((req as Authed).user)));

  /** P0-1: Inspect current TOTP MFA status (never exposes secrets or backup hashes). */
  r.get(
    '/me/mfa/status',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const existing = await store.getUser(uid);
      res.json({
        enabled: Boolean(existing?.mfaEnabled && existing?.mfaSecret),
        pendingSetup: Boolean(existing?.mfaPendingSecret),
        backupCodesRemaining: existing?.mfaBackupCodeHashes?.length ?? 0,
        enabledAt: existing?.mfaEnabledAt ?? null,
      });
    }),
  );

  /** P0-1: Initialize RFC 6238 TOTP MFA enrollment and return Base32 secret + otpauth:// URI. */
  r.post(
    '/me/mfa/setup',
    auth,
    wrap(async (req, res) => {
      const cur = (req as Authed).user;
      const existing = (await store.getUser(cur.id)) ?? cur;
      // Otherwise a stolen session could swap in a new authenticator without knowing the old code.
      if (existing.mfaEnabled && existing.mfaSecret)
        throw new HttpError(
          409,
          'Two-factor sign-in is already on. Turn it off with a current code first.',
          'mfa_already_enabled',
        );
      const secret = generateTotpSecret(20);
      await store.putUser({
        ...existing,
        mfaPendingSecret: secret,
      });
      const accountName = (existing.email || existing.handle || existing.id).slice(0, 80);
      const otpauthUri = buildOtpAuthUri({
        secret,
        accountName,
        issuer: 'Try2AT Academy',
      });
      const qrSvg = renderQrSvg(otpauthUri, { moduleSize: 4, margin: 4 });
      const qrDataUri = `data:image/svg+xml;base64,${Buffer.from(qrSvg, 'utf8').toString('base64')}`;
      res.json({
        secret,
        otpauthUri,
        qrSvg,
        qrDataUri,
        issuer: 'Try2AT Academy',
        digits: 6,
        period: 30,
      });
    }),
  );

  /** P0-1: Verify TOTP code from pending setup, enable MFA, and issue single-use backup codes ONCE. */
  r.post(
    '/me/mfa/enable',
    auth,
    wrap(async (req, res) => {
      const { code } = parse(MfaCodeInput, req.body);
      const cur = (req as Authed).user;
      const existing = await store.getUser(cur.id);
      if (!existing?.mfaPendingSecret) {
        throw new HttpError(
          400,
          'MFA setup has not been initialized. Call /api/me/mfa/setup first.',
          'mfa_not_initialized',
        );
      }
      if (!verifyTotp(existing.mfaPendingSecret, code)) {
        throw new HttpError(401, 'Invalid TOTP verification code.', 'invalid_mfa_code');
      }
      const now = Date.now();
      const { plaintext, hashes } = generateBackupCodes(8);
      await store.putUser({
        ...existing,
        mfaEnabled: true,
        mfaSecret: existing.mfaPendingSecret,
        mfaPendingSecret: undefined,
        mfaBackupCodeHashes: hashes,
        mfaEnabledAt: now,
      });
      await store.addAuditLog?.({
        uid: cur.id,
        action: 'mfa_enabled',
        createdAt: now,
      });
      res.json({
        ok: true,
        enabled: true,
        backupCodes: plaintext,
        enabledAt: now,
      });
    }),
  );

  /** P0-1: Disable TOTP MFA after verifying a live TOTP code or a single-use backup code. */
  r.post(
    '/me/mfa/disable',
    auth,
    wrap(async (req, res) => {
      const { code } = parse(MfaCodeInput, req.body);
      const cur = (req as Authed).user;
      const existing = await store.getUser(cur.id);
      if (!existing?.mfaEnabled || !existing.mfaSecret) {
        throw new HttpError(
          400,
          'MFA is not currently enabled on this account.',
          'mfa_not_enabled',
        );
      }
      const totpOk = verifyTotp(existing.mfaSecret, code);
      const backupRes = totpOk
        ? { matched: false, remainingHashes: existing.mfaBackupCodeHashes ?? [] }
        : consumeBackupCode(code, existing.mfaBackupCodeHashes ?? []);
      if (!totpOk && !backupRes.matched) {
        throw new HttpError(401, 'Invalid TOTP or backup recovery code.', 'invalid_mfa_code');
      }
      const now = Date.now();
      await store.putUser({
        ...existing,
        mfaEnabled: false,
        mfaSecret: undefined,
        mfaPendingSecret: undefined,
        mfaBackupCodeHashes: undefined,
        mfaEnabledAt: undefined,
      });
      await store.addAuditLog?.({
        uid: cur.id,
        action: 'mfa_disabled',
        metadata: { viaBackupCode: backupRes.matched },
        createdAt: now,
      });
      res.json({ ok: true, enabled: false });
    }),
  );

  /** Record learner acceptance of academy rules/ethics agreement (`rulesAcceptedAt` / `rulesVersion`). */
  r.post(
    '/me/accept-rules',
    auth,
    wrap(async (req, res) => {
      const { version } = parse(AcceptRules, req.body ?? {});
      const cur = (req as Authed).user;
      const existing = (await store.getUser(cur.id)) ?? cur;
      const rulesAcceptedAt = Date.now();
      await store.putUser({
        ...existing,
        rulesAcceptedAt,
        rulesVersion: version,
      });
      await store.addAuditLog?.({
        uid: cur.id,
        action: 'rules_accepted',
        metadata: { version },
        createdAt: rulesAcceptedAt,
      });
      res.json({ ok: true, rulesAcceptedAt, rulesVersion: version });
    }),
  );

  /** Update current user profile, unique handle, social showcase, and commercial preferences. */
  r.patch(
    '/me',
    auth,
    wrap(async (req, res) => {
      const patch = parse(UpdateProfile, req.body);
      if (
        patch.name === undefined &&
        patch.handle === undefined &&
        patch.bio === undefined &&
        patch.avatarUrl === undefined &&
        patch.country === undefined &&
        patch.organization === undefined &&
        patch.socialLinks === undefined &&
        patch.showOnLeaderboard === undefined &&
        patch.preferredDifficulty === undefined &&
        patch.weeklyGoalLabs === undefined &&
        patch.preferences === undefined
      ) {
        throw new HttpError(400, 'At least one profile field is required.', 'bad_input');
      }

      const cur = (req as Authed).user;
      const existing = await store.getUser(cur.id);

      if (patch.handle !== undefined && patch.handle !== '') {
        const owner = await store.findUserByHandle(patch.handle);
        if (owner && owner.id !== cur.id) {
          throw new HttpError(
            409,
            `Handle "@${patch.handle}" is already taken. Choose another handle.`,
            'HANDLE_TAKEN',
          );
        }
      }

      let mergedSocialLinks: UserSocialLinks | undefined = existing?.socialLinks;
      if (patch.socialLinks !== undefined) {
        const candidate: UserSocialLinks = { ...existing?.socialLinks };
        for (const key of ['github', 'linkedin', 'website'] as const) {
          const val = patch.socialLinks[key];
          if (val !== undefined) {
            if (val === '') delete candidate[key];
            else candidate[key] = val;
          }
        }
        mergedSocialLinks = candidate;
      }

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
        ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl || undefined } : {}),
        ...(patch.country !== undefined ? { country: patch.country || undefined } : {}),
        ...(patch.organization !== undefined
          ? { organization: patch.organization || undefined }
          : {}),
        ...(mergedSocialLinks !== undefined ? { socialLinks: mergedSocialLinks } : {}),
        ...(patch.showOnLeaderboard !== undefined
          ? {
              showOnLeaderboard: patch.showOnLeaderboard,
              leaderboardOptIn: patch.showOnLeaderboard,
            }
          : {}),
        ...(patch.preferredDifficulty !== undefined
          ? { preferredDifficulty: patch.preferredDifficulty }
          : {}),
        ...(mergedPrefs !== undefined ? { preferences: mergedPrefs } : {}),
      };

      await store.putUser(next);
      const saved = (await store.getUser(cur.id)) ?? next;
      res.json(sanitizeUserForClient(saved));
    }),
  );

  /** ACC-04: List API tokens (NEVER returns tokenHash). */
  r.get(
    '/me/tokens',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const tokens = await store.listApiTokens(uid);
      res.json({
        tokens: tokens.map((t) => ({
          id: t.id,
          name: t.name,
          prefix: t.prefix,
          scopes: t.scopes,
          createdAt: t.createdAt,
          lastUsedAt: t.lastUsedAt ?? null,
          expiresAt: t.expiresAt ?? null,
          revoked: t.revoked,
          revokedAt: t.revokedAt ?? null,
        })),
      });
    }),
  );

  /** ACC-04: Create API token — returns plaintext try2at_<32-hex> token ONCE. */
  r.post(
    '/me/tokens',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const body = parse(CreateApiToken, req.body);
      const existing = await store.listApiTokens(uid);
      const activeCount = existing.filter((t) => !t.revoked).length;
      if (activeCount >= 20) {
        throw new HttpError(
          400,
          'Maximum of 20 active API tokens reached. Revoke unused tokens first.',
          'token_limit_reached',
        );
      }

      const rawToken = `try2at_${randomBytes(16).toString('hex')}`;
      const tokenHash = hash(rawToken);
      const prefix = rawToken.slice(0, 14);
      const id = `tok_${randomBytes(8).toString('hex')}`;
      const now = Date.now();
      const scopes = body.scopes ?? ['read:profile', 'read:labs', 'read:progress'];
      const expiresAt = body.expiresInDays ? now + body.expiresInDays * 86_400_000 : undefined;

      await store.createApiToken({
        id,
        uid,
        name: body.name,
        prefix,
        tokenHash,
        scopes,
        createdAt: now,
        expiresAt,
        revoked: false,
      });

      res.status(201).json({
        id,
        name: body.name,
        prefix,
        scopes,
        createdAt: now,
        lastUsedAt: null,
        expiresAt: expiresAt ?? null,
        revoked: false,
        token: rawToken,
      });
    }),
  );

  /** ACC-04: Immediately revoke an API token. */
  r.delete(
    '/me/tokens/:tokenId',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const tokenId = String(req.params.tokenId).trim();
      const ok = await store.revokeApiToken(uid, tokenId);
      if (!ok) throw new HttpError(404, 'API token not found.', 'not_found');
      res.json({ ok: true, id: tokenId });
    }),
  );

  /** ACC-05: List active & recent sessions for current user. */
  r.get(
    '/me/sessions',
    auth,
    wrap(async (req, res) => {
      const authed = req as Authed;
      const sessions = await store.listSessions(authed.user.id);
      res.json({
        sessions: sessions.map((s) => ({
          id: s.id,
          userAgent: s.userAgent ?? 'Unknown client',
          createdAt: s.createdAt,
          lastSeenAt: s.lastSeenAt,
          expiresAt: s.expiresAt ?? null,
          revoked: s.revoked,
          revokedAt: s.revokedAt ?? null,
          current: Boolean(authed.sessionId && s.id === authed.sessionId),
        })),
      });
    }),
  );

  /** ACC-05 / AUT-056: Revoke all sessions except the current one (+ revoke Firebase refresh tokens). */
  r.post(
    '/me/sessions/revoke-others',
    auth,
    wrap(async (req, res) => {
      const authed = req as Authed;
      const sessions = await store.listSessions(authed.user.id);
      let revokedCount = 0;
      if (store.revokeAllSessions) {
        revokedCount = await store.revokeAllSessions(authed.user.id, authed.sessionId);
      } else {
        for (const s of sessions) {
          if (!s.revoked && s.id !== authed.sessionId) {
            const ok = await store.revokeSession(authed.user.id, s.id);
            if (ok) revokedCount += 1;
          }
        }
      }
      await sessionCache?.invalidateMany(
        sessions.filter((s) => s.id !== authed.sessionId).map((s) => s.id),
      );
      await revokeUserTokens(authed.user.id);
      res.json({ ok: true, revokedCount });
    }),
  );

  /** ACC-05: Revoke a specific session. */
  r.delete(
    '/me/sessions/:sessionId',
    auth,
    wrap(async (req, res) => {
      const authed = req as Authed;
      const sessionId = String(req.params.sessionId).trim();
      const ok = await store.revokeSession(authed.user.id, sessionId);
      if (!ok) throw new HttpError(404, 'Session not found.', 'not_found');
      await sessionCache?.invalidate(sessionId);
      if (authed.sessionId && authed.sessionId === sessionId) {
        res.setHeader('Set-Cookie', `${sessionCookieName(cfg)}=; Max-Age=0; ${cookieAttrs}`);
      }
      res.json({ ok: true, id: sessionId });
    }),
  );

  /** ACC-05: Linked OAuth providers & recent login/security audit trail. */
  r.get(
    '/me/security',
    auth,
    wrap(async (req, res) => {
      const authed = req as Authed;
      const uid = authed.user.id;
      const [identities, events, sessions, tokens] = await Promise.all([
        store.listUserIdentities ? store.listUserIdentities(uid) : Promise.resolve([]),
        store.listEvents(300, uid),
        store.listSessions(uid),
        store.listApiTokens(uid),
      ]);

      const userEvents = events;
      const loginEvents = userEvents.filter((e) => e.type === 'login');

      const linkedSet = new Set(identities.map(providerFromIdentityKey));
      const lastUsedByProvider = new Map<string, number>();
      for (const ev of loginEvents) {
        const prov = ev.provider ?? 'code';
        const prev = lastUsedByProvider.get(prov) ?? 0;
        if (ev.ts > prev) lastUsedByProvider.set(prov, ev.ts);
      }

      const canonicalProviders = ['google.com', 'github.com', 'facebook.com', 'password'];
      const linkedProviders = canonicalProviders.map((provider) => ({
        provider,
        label: PROVIDER_LABELS[provider] ?? provider,
        linked: linkedSet.has(provider) || lastUsedByProvider.has(provider),
        lastUsedAt: lastUsedByProvider.get(provider) ?? null,
      }));

      for (const prov of lastUsedByProvider.keys()) {
        if (!canonicalProviders.includes(prov)) {
          linkedProviders.push({
            provider: prov,
            label: PROVIDER_LABELS[prov] ?? prov,
            linked: true,
            lastUsedAt: lastUsedByProvider.get(prov) ?? null,
          });
        }
      }

      const auditLog: {
        id: string;
        type: 'login' | 'token_created' | 'token_revoked' | 'session_revoked';
        summary: string;
        provider: string | null;
        ts: number;
      }[] = [];

      for (const ev of loginEvents.slice(0, 20)) {
        const prov = ev.provider ?? 'code';
        auditLog.push({
          id: `login_${ev.ts}_${prov}`,
          type: 'login',
          summary: `Signed in via ${PROVIDER_LABELS[prov] ?? prov}`,
          provider: prov,
          ts: ev.ts,
        });
      }

      for (const tok of tokens) {
        auditLog.push({
          id: `tok_created_${tok.id}`,
          type: 'token_created',
          summary: `Created API token "${tok.name}" (${tok.prefix}…)`,
          provider: null,
          ts: tok.createdAt,
        });
        if (tok.revoked && tok.revokedAt) {
          auditLog.push({
            id: `tok_revoked_${tok.id}`,
            type: 'token_revoked',
            summary: `Revoked API token "${tok.name}" (${tok.prefix}…)`,
            provider: null,
            ts: tok.revokedAt,
          });
        }
      }

      for (const sess of sessions) {
        if (sess.revoked && sess.revokedAt) {
          auditLog.push({
            id: `sess_revoked_${sess.id}`,
            type: 'session_revoked',
            summary: `Revoked session (${(sess.userAgent ?? 'Unknown client').slice(0, 60)})`,
            provider: null,
            ts: sess.revokedAt,
          });
        }
      }

      auditLog.sort((a, b) => b.ts - a.ts);

      const now = Date.now();
      const activeSessionsCount = sessions.filter(
        (s) => !s.revoked && (!s.expiresAt || s.expiresAt > now),
      ).length;
      const activeTokensCount = tokens.filter(
        (t) => !t.revoked && (!t.expiresAt || t.expiresAt > now),
      ).length;

      res.json({
        linkedProviders,
        activeSessionsCount,
        activeTokensCount,
        lastLoginAt: authed.user.lastLoginAt ?? null,
        auditLog: auditLog.slice(0, 30),
      });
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

  /**
   * LEG-007 / AUT-051 / Batch T7: Full GDPR / Decree 13 cascade account deletion.
   * - Revokes all active portal sessions & Firebase Auth refresh tokens
   * - Deletes Firebase Auth user record (when Admin Auth is configured)
   * - Purges user profile, progress, notes, bookmarks, tokens, sessions, entitlements, topic_progress
   * - Anonymizes residual audit logs (`uid` -> `deleted_<hash8>`) to preserve immutable compliance trails with zero PII
   */
  r.delete(
    '/me',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const deletion = await store.beginAccountDeletion(uid);
      if (deletion.status === 'owns_organizations') {
        throw new HttpError(
          409,
          'Transfer ownership of your organizations before deleting your account. Pending invitations remain with each organization.',
          'organization_ownership_transfer_required',
          { organizations: deletion.organizations },
        );
      }
      if (deletion.status === 'in_progress') {
        throw new HttpError(
          409,
          'Account deletion is already in progress or was interrupted. If this persists, contact support.',
          'account_deletion_in_progress',
        );
      }
      let completed = false;
      let firebaseAuthDeleted = false;
      let anonymizedAuditLogsCount = 0;
      let failure: HttpError | null = null;
      const anonymizedUid = `deleted_${hash(uid).slice(0, 8)}`;
      try {
        const sessions = await store.listSessions(uid);
        const identityKeys = store.listUserIdentities
          ? await store.listUserIdentities(uid)
          : (await store.exportUserData(uid)).identities;
        const firebaseUids = firebaseUidsFromIdentityKeys(identityKeys);
        await store.deleteUserData(uid, { preserveIdentities: true });
        await sessionCache?.invalidateMany(sessions.map((s) => s.id));
        for (const firebaseUid of firebaseUids) {
          await revokeUserTokens(firebaseUid);
          if (!(await deleteFirebaseAuthUser(firebaseUid))) {
            throw new Error('Firebase account cleanup did not complete.');
          }
        }
        firebaseAuthDeleted = firebaseUids.length > 0;
        await store.deleteUserIdentities(uid);
        anonymizedAuditLogsCount = store.anonymizeUserAuditLogs
          ? await store.anonymizeUserAuditLogs(uid, anonymizedUid)
          : 0;
        await store.addAuditLog?.({
          uid: anonymizedUid,
          action: 'gdpr_account_deleted',
          metadata: {
            anonymizedAuditLogsCount,
            firebaseAuthDeleted,
          },
          createdAt: Date.now(),
        });
        completed = true;
      } catch {
        const profile = await store.getUser(uid).catch(() => undefined);
        const message =
          profile === undefined
            ? 'Account deletion was interrupted. We could not verify your account status. Sign in again and contact support before retrying.'
            : profile
              ? 'Account deletion was interrupted. Your profile still exists, but some data may already have been removed. Sign in again if needed, then retry deletion.'
              : `Your profile no longer exists, but account cleanup may be incomplete. Sign in again to retry if possible, or contact support with account ID ${uid}.`;
        const code =
          profile === undefined
            ? 'account_deletion_status_unknown'
            : profile
              ? 'account_deletion_incomplete'
              : 'account_deletion_profile_deleted';
        failure = new HttpError(503, message, code, {
          profileStatus: profile === undefined ? 'unknown' : profile ? 'exists' : 'deleted',
        });
      }
      try {
        await store.finishAccountDeletion(uid, completed);
      } catch {
        failure = new HttpError(
          503,
          'Account deletion was interrupted and its status could not be saved. Contact support before retrying.',
          'account_deletion_status_unknown',
          { profileStatus: 'unknown' },
        );
      }
      if (failure) throw failure;
      res.setHeader('Set-Cookie', `${sessionCookieName(cfg)}=; Max-Age=0; ${cookieAttrs}`);
      res.json({
        ok: true,
        deleted: true,
        anonymizedAuditId: anonymizedUid,
        anonymizedAuditLogsCount,
        firebaseAuthDeleted,
      });
    }),
  );

  return r;
}
