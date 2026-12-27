/**
 * Guard rails that exist only in the operator's own console (`ADMIN_API=local`):
 * loopback-only access, an account allowlist, an authenticator-code unlock that expires, a written
 * reason for every change, and that reason copied into the audit log.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { consumeBackupCode, verifyTotp } from '../../core/mfa.ts';
import type { PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import {
  type Authed,
  HttpError,
  assertNotRateLimited,
  parse,
  recordRateLimitFailure,
  wrap,
} from './http.ts';

const IDLE_MS = 15 * 60_000;
const MAX_MS = 8 * 60 * 60_000;
const FAIL_LIMIT = 5;
const FAIL_WINDOW_MS = 15 * 60_000;
const MIN_REASON = 5;
const MAX_REASON = 300;
export const ADMIN_REASON_HEADER = 'x-admin-reason';

const UnlockBody = z.object({ code: z.string().trim().min(6).max(32) });

const reasonContext = new AsyncLocalStorage<{ reason: string }>();

/** Every audit entry written while a change is being made also carries the operator's reason. */
export function attachReasonToAudit(store: PortalStore): void {
  const write = store.addAuditLog?.bind(store);
  if (!write) throw new Error('The local admin console needs a store with an audit log');
  store.addAuditLog = (entry) => {
    const ctx = reasonContext.getStore();
    return write(
      ctx ? { ...entry, metadata: { ...entry.metadata, reason: ctx.reason, via: 'local' } } : entry,
    );
  };
}

function isLoopback(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

/** The learner API is not served here: this process signs with its own secret, not production's. */
const LOCAL_PATHS =
  /^\/(healthz|api\/(healthz|version|maintenance|login|logout|me\/mfa\/(status|setup|enable)|auth\/(config|social)|admin(\/.*)?|staff(\/.*)?|admin-session(\/.*)?))\/?$/;

export const localSurfaceOnly: RequestHandler = (req, _res, next) => {
  if (!isLoopback(req.socket.remoteAddress))
    return next(new HttpError(403, 'This console only answers on its own machine.', 'forbidden'));
  if (!LOCAL_PATHS.test(req.path) && !(req.method === 'GET' && req.path === '/api/me'))
    return next(new HttpError(404, 'Not available in the local admin console.', 'not_found'));
  next();
};

function readReason(req: Request): string {
  const raw = req.headers[ADMIN_REASON_HEADER];
  let reason = '';
  try {
    reason = decodeURIComponent(typeof raw === 'string' ? raw : '').trim();
  } catch {
    // Malformed encoding counts as no reason.
  }
  if (reason.length < MIN_REASON || reason.length > MAX_REASON)
    throw new HttpError(
      400,
      `Write a reason of ${MIN_REASON} to ${MAX_REASON} characters for this change.`,
      'reason_required',
    );
  return reason;
}

export class AdminLocalGate {
  private readonly unlocked = new Map<string, { since: number; lastUsed: number }>();
  /** An accepted code cannot be used twice, even within its 30-second window. */
  private readonly usedCodes = new Map<string, number>();

  constructor(
    private readonly cfg: Config,
    private readonly store: PortalStore,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private assertOperator(req: Request): { uid: string; sid: string } {
    const { user, sessionId, authMethod } = req as Authed;
    if (authMethod !== 'session' || !sessionId)
      throw new HttpError(403, 'API tokens cannot operate the admin console.', 'forbidden');
    if (user.role !== 'staff' || !this.cfg.adminUids?.includes(user.id))
      throw new HttpError(403, 'This account may not operate the admin console.', 'forbidden');
    return { uid: user.id, sid: sessionId };
  }

  private expiresAt(sid: string): number | null {
    const s = this.unlocked.get(sid);
    if (!s) return null;
    const end = Math.min(s.lastUsed + IDLE_MS, s.since + MAX_MS);
    if (end > this.now()) return end;
    this.unlocked.delete(sid);
    return null;
  }

  /** Mounted after `requireAuth`, in front of every admin route. */
  readonly requireUnlocked: RequestHandler = (req, _res, next) => {
    try {
      const { sid } = this.assertOperator(req);
      if (!this.expiresAt(sid))
        throw new HttpError(403, 'The admin console is locked.', 'admin_locked');
      this.unlocked.get(sid)!.lastUsed = this.now();
      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
      reasonContext.run({ reason: readReason(req) }, next);
    } catch (err) {
      next(err);
    }
  };

  routes(auth: RequestHandler): Router {
    const r = Router();
    r.use(auth);

    r.get(
      '/',
      wrap(async (req, res) => {
        const { user } = req as Authed;
        const { sid } = this.assertOperator(req);
        res.json({
          operator: { id: user.id, name: user.name },
          mfaRequired: this.cfg.adminRequireMfa !== false,
          mfaEnrolled: Boolean(user.mfaEnabled && user.mfaSecret),
          unlockedUntil: this.expiresAt(sid),
          store: process.env.STORE === 'firestore' ? 'firestore' : 'demo',
          projectId: process.env.STORE === 'firestore' ? process.env.FIREBASE_PROJECT_ID : null,
        });
      }),
    );

    r.post(
      '/unlock',
      wrap(async (req, res) => {
        const { uid, sid } = this.assertOperator(req);
        const now = this.now();
        if (this.cfg.adminRequireMfa !== false) {
          const { code } = parse(UnlockBody, req.body ?? {});
          const key = `admin_unlock_${uid}`;
          await assertNotRateLimited(this.store, res, key, FAIL_LIMIT, FAIL_WINDOW_MS);
          if (!(await this.acceptCode(uid, code, now))) {
            await recordRateLimitFailure(this.store, res, key, FAIL_LIMIT, FAIL_WINDOW_MS);
            await this.store.addAuditLog?.({
              uid,
              action: 'admin_unlock_failed',
              createdAt: now,
            });
            throw new HttpError(401, 'That code is wrong or already used.', 'invalid_mfa_code');
          }
        }
        this.unlocked.set(sid, { since: now, lastUsed: now });
        await this.store.addAuditLog?.({ uid, action: 'admin_unlocked', createdAt: now });
        res.json({ ok: true, unlockedUntil: this.expiresAt(sid) });
      }),
    );

    r.post(
      '/lock',
      wrap(async (req, res) => {
        const { uid, sid } = this.assertOperator(req);
        if (this.unlocked.delete(sid))
          await this.store.addAuditLog?.({ uid, action: 'admin_locked', createdAt: this.now() });
        res.json({ ok: true });
      }),
    );
    return r;
  }

  private async acceptCode(uid: string, code: string, now: number): Promise<boolean> {
    const user = await this.store.getUser(uid);
    if (!user?.mfaEnabled || !user.mfaSecret)
      throw new HttpError(403, 'Set up an authenticator app first.', 'mfa_not_enabled');
    for (const [k, until] of this.usedCodes) if (until <= now) this.usedCodes.delete(k);
    const digits = code.replace(/[\s-]+/g, ''); // same normalization as verifyTotp
    if (verifyTotp(user.mfaSecret, digits, { timeMs: now })) {
      const used = `${uid}:${digits}`;
      if (this.usedCodes.has(used)) return false;
      this.usedCodes.set(used, now + 120_000);
      return true;
    }
    const backup = consumeBackupCode(code, user.mfaBackupCodeHashes ?? []);
    if (!backup.matched) return false;
    await this.store.putUser({ ...user, mfaBackupCodeHashes: backup.remainingHashes });
    return true;
  }
}

/** Saved before an account is deleted, because the deletion itself cannot be undone. */
export async function backupUserBeforeDelete(
  store: PortalStore,
  uid: string,
  dir = process.env.ADMIN_BACKUP_DIR ?? '.admin-backups',
): Promise<string> {
  const data = await store.exportUserData(uid);
  const file = resolve(
    join(
      dir,
      `${uid.replace(/[^a-zA-Z0-9_-]/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
    ),
  );
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  return file;
}
