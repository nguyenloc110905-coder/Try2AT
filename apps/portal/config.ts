export interface Invite {
  code: string;
  id: string;
  name: string;
  role: 'student' | 'staff';
}

/**
 * Where `/api/admin` and `/api/staff` exist.
 * - `off`: the routes answer 404. Default in production.
 * - `hosted`: mounted for staff next to the learner API (development and tests).
 * - `local`: this process is the operator's own admin console, reachable from this machine only.
 */
export type AdminSurface = 'off' | 'hosted' | 'local';

export interface Config {
  /** `loadConfig` always sets this; a Config built by hand (tests) counts as `hosted`. */
  adminSurface?: AdminSurface;
  /** Local console only: accounts allowed to operate it. */
  adminUids?: string[];
  /** Local console only: ask for an authenticator code before unlocking. */
  adminRequireMfa?: boolean;
  master: string;
  previousMasters?: string[];
  labKeyVersions?: Record<string, string>;
  internalApiKey?: string;
  previousInternalApiKeys?: string[];
  internalRequirePrivateIp?: boolean;
  port: number;
  labUrlTemplate: string;
  orchestratorUrl?: string;
  webOrigin: string;
  allowUnverified: boolean;
  secureCookies: boolean;
  trustProxy: boolean;
  healthFile: string;
  codeLogin: boolean;
  socialLogin: boolean;
  openSignup?: boolean;
  requireRulesAcceptance?: boolean;
  writeupUnlockDays?: number;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  payosClientId?: string;
  payosApiKey?: string;
  payosChecksumKey?: string;
  payosWebhookSecret?: string;
  billingSandbox?: boolean;
  invites: Map<string, Invite>;
}

export function assertSafeEnvironment(env: NodeJS.ProcessEnv = process.env): void {
  const projectId = (env.FIREBASE_PROJECT_ID ?? '').trim();
  if (!projectId) return;
  const isProdRuntime = env.NODE_ENV === 'production';
  const usingEmulator = Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST);
  const prodOverride = env.ALLOW_DEV_TO_PROD === '1';
  const explicitProdId = (env.PROD_FIREBASE_PROJECT_ID ?? '').trim();
  const looksLikeProd =
    (explicitProdId !== '' && projectId === explicitProdId) ||
    /(^|[-_])(prod|production)$/i.test(projectId);
  if (!isProdRuntime && !usingEmulator && !prodOverride && looksLikeProd) {
    throw new Error(
      `INF-010: Refusing to start non-production environment against production Firebase project "${projectId}". Set NODE_ENV=production or use the Firebase Emulator Suite.`,
    );
  }
}

function resolveAdminSurface(env: NodeJS.ProcessEnv): AdminSurface {
  const raw = (env.ADMIN_API ?? '').trim().toLowerCase();
  if (!raw) return env.NODE_ENV === 'production' ? 'off' : 'hosted';
  if (raw === 'local' || raw === 'hosted' || raw === 'off') return raw;
  if (raw === '0') return 'off';
  throw new Error(`ADMIN_API must be off, hosted or local (got "${raw}")`);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  assertSafeEnvironment(env);
  const master = env.MASTER_SECRET ?? '';
  if (master.length < 32) throw new Error('MASTER_SECRET phải có ≥32 ký tự (xem .env.example)');
  const previousMasters = (env.PREVIOUS_MASTER_SECRETS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 32);
  const internalApiKey = env.INTERNAL_API_KEY?.trim() || undefined;
  const previousInternalApiKeys = (env.PREVIOUS_INTERNAL_API_KEYS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  const internalRequirePrivateIp = env.INTERNAL_REQUIRE_PRIVATE_IP === '1';
  const labKeyVersions: Record<string, string> = {};
  for (const entry of (env.LAB_KEY_VERSIONS ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)) {
    const [labId, version] = entry.split(':');
    if (labId && version) labKeyVersions[labId.trim()] = version.trim();
  }
  const invites = new Map<string, Invite>();
  // INVITES="code:userId:Tên[:staff]"
  for (const e of (env.INVITES ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)) {
    const [code, id, name, role] = e.split(':');
    if (!code || !id) throw new Error(`INVITES sai định dạng: ${e}`);
    invites.set(code, { code, id, name: name || id, role: role === 'staff' ? 'staff' : 'student' });
  }
  const adminSurface = resolveAdminSurface(env);
  const adminUids = (env.ADMIN_UIDS ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const adminRequireMfa = env.ADMIN_REQUIRE_MFA !== '0';
  if (adminSurface === 'local') {
    if (!adminUids.length) throw new Error('ADMIN_API=local needs ADMIN_UIDS');
    if (!adminRequireMfa && env.STORE === 'firestore')
      throw new Error('ADMIN_REQUIRE_MFA=0 is only allowed for the demo store');
  }
  return {
    adminSurface,
    ...(adminSurface === 'local' ? { adminUids, adminRequireMfa } : {}),
    master,
    ...(previousMasters.length ? { previousMasters } : {}),
    ...(Object.keys(labKeyVersions).length ? { labKeyVersions } : {}),
    ...(internalApiKey ? { internalApiKey } : {}),
    ...(previousInternalApiKeys.length ? { previousInternalApiKeys } : {}),
    ...(internalRequirePrivateIp ? { internalRequirePrivateIp } : {}),
    invites,
    port: Number(env.PORTAL_PORT ?? 3000),
    labUrlTemplate: env.LAB_URL_TEMPLATE ?? 'http://localhost:4100',
    orchestratorUrl: env.LAB_ORCHESTRATOR_URL?.trim() || undefined,
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:3001',
    allowUnverified: env.ALLOW_UNVERIFIED === '1',
    secureCookies: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY === '1',
    healthFile: env.HEALTH_FILE ?? 'data/health.json',
    // Production nên đặt CODE_LOGIN=0 để chỉ cho vào bằng Google/Facebook (mã mời chỉ dùng để gắn danh tính lần đầu).
    codeLogin: env.CODE_LOGIN !== '0',
    socialLogin:
      env.SOCIAL_LOGIN !== '0' && !!(env.FIREBASE_PROJECT_ID || env.FIREBASE_AUTH_EMULATOR_HOST),
    openSignup: env.OPEN_SIGNUP !== '0',
    requireRulesAcceptance: env.REQUIRE_RULES_ACCEPTANCE === '1',
    ...(env.STRIPE_SECRET_KEY?.trim() ? { stripeSecretKey: env.STRIPE_SECRET_KEY.trim() } : {}),
    ...(env.STRIPE_WEBHOOK_SECRET?.trim()
      ? { stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET.trim() }
      : {}),
    ...(env.PAYOS_CLIENT_ID?.trim() ? { payosClientId: env.PAYOS_CLIENT_ID.trim() } : {}),
    ...(env.PAYOS_API_KEY?.trim() ? { payosApiKey: env.PAYOS_API_KEY.trim() } : {}),
    ...(env.PAYOS_CHECKSUM_KEY?.trim() ? { payosChecksumKey: env.PAYOS_CHECKSUM_KEY.trim() } : {}),
    ...(env.PAYOS_WEBHOOK_SECRET?.trim()
      ? { payosWebhookSecret: env.PAYOS_WEBHOOK_SECRET.trim() }
      : {}),
    ...(env.BILLING_SANDBOX === '1' ? { billingSandbox: true } : {}),
    ...(env.WRITEUP_UNLOCK_DAYS && Number(env.WRITEUP_UNLOCK_DAYS) > 0
      ? { writeupUnlockDays: Number(env.WRITEUP_UNLOCK_DAYS) }
      : {}),
  };
}
