import type express from 'express';
import type { LabSpec } from '@try2at/lab-contract';
import type { ThemeTokens } from './themes/tokens.ts';
import type { Db, Tenants } from './tenant.ts';
import type { ShopPermission, ShopRole, TenantRepo } from './tenant-repo.ts';

export type Sess = {
  /** Authenticated tenant ID (strictly validated; never from client params). */
  tenant: string;
  /** Lab ID cryptographically bound inside the signed session token (TEN-018 / TEN-046). */
  lab?: string;
  actor?: number;
  mfaPending?: number;
  checkoutStep?: number;
  checkoutData?: {
    address?: string;
    paymentMethod?: string;
    couponCode?: string;
  };
  oauthState?: string;
  exp?: number;
};

export interface LabReq extends express.Request {
  s: Sess;
  db: Db;
  repo: TenantRepo;
}

export interface SandboxRequestEvent {
  db: Db;
  s: Sess;
  path: string;
  statusCode: number;
  statusText: string;
  headers: string;
  body: string;
}

export interface StructuredLabLog {
  ts: string;
  labId: string;
  tenant: string | null;
  actor: number | null;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}

export interface CapstoneStepPayload {
  uid: string;
  labId: string;
  stepIndex: number;
  totalSteps: number;
}

export interface LabContext {
  spec: LabSpec;
  secret: string;
  basePath: string;
  portalOrigin: string;
  cookieName: string;
  theme: ThemeTokens;
  tenants: Tenants;
  topicLabel: string;
  difficulty: string;
  briefSummary: string;
  navItems?: { href: string; label: string; key: string }[];
  extraNav: { href: string; label: string; key: string }[];
  onSandboxSimulate?: (ev: SandboxRequestEvent) => void | Promise<void>;
  reportCapstoneStep: (tenantId: string, stepIndex: number, totalSteps: number) => void;
  getSess: (req: express.Request) => Sess | null;
  setSess: (res: express.Response, s: Sess) => void;
  clearSess: (res: express.Response) => void;
  csrfTokenFor: (s: Sess) => string;
  verifyCsrf: (req: express.Request, s: Sess) => boolean;
  requireCsrf: express.RequestHandler;
  needTenant: express.RequestHandler;
  needActor: express.RequestHandler;
  requirePermission: (perm: ShopPermission) => express.RequestHandler;
  requireRole: (role: ShopRole) => express.RequestHandler;
  loadActor: (
    db: Db,
    actorId?: number,
  ) => {
    id: number;
    username: string;
    display: string;
    role: string;
    email: string;
    balance: number;
    api_key: string;
  } | null;
  renderLabPage: (
    req: express.Request,
    opts: {
      activeNav: string;
      body: string;
      topicLabel?: string;
      actor?: {
        id: number;
        username: string;
        display: string;
        role: string;
        balance?: number;
      } | null;
      db?: Db | null;
      session?: Sess | null;
    },
  ) => string;
}

export function flagBannerHtml(flag: string, reason: string): string {
  return `<div class="alert alert-ok"><strong>Lab objective achieved!</strong> ${reason}<div style="margin-top:0.5rem;display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap"><span class="badge-flag">${flag}</span><button type="button" class="btn btn-secondary try2at-copy-flag" data-flag="${flag}">Copy Flag</button></div></div>`;
}

/**
 * Look up the primary non-admin demo account seeded in the current tenant SQLite DB
 * so `/account` login forms automatically display & prefill each lab's real demo credentials
 * (e.g. `reader/reader123`, `employee/employee123`, `candidate/candidate123`, or `alice/alice123`).
 */
export function getDemoUserCredentials(db?: Db | null): { username: string; password: string } {
  if (db) {
    try {
      const row = db
        .prepare(
          "SELECT username, password FROM users WHERE role != 'admin' ORDER BY id ASC LIMIT 1",
        )
        .get() as { username?: string; password?: string } | undefined;
      if (
        row?.username &&
        row?.password &&
        !row.password.startsWith('$2') &&
        !row.password.startsWith('scrypt:')
      ) {
        return { username: row.username, password: row.password };
      }
    } catch {
      // Fallback to default customer credentials if users table is unavailable
    }
  }
  return { username: 'alice', password: 'alice123' };
}
