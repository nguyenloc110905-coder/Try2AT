/**
 * @module core/internal-contract
 *
 * Shared service-to-service contracts between Try2AT Portal, Lab Hub/Runtimes,
 * Class B Orchestrator, and Admin Bot (`INT-001`..`INT-025`).
 *
 * Security invariants:
 * - Lab runtimes are untrusted by design (`INT-012`): every payload from a lab is
 *   strictly schema-validated and rate-limited on Portal.
 * - Lab runtimes NEVER write progress directly (`INT-014`): they emit narrow signals
 *   (`activity-ping`, `capstone-step`) and Portal decides what state to persist.
 * - Container environments use a closed allowlist (`INT-009`, `INT-020`): MASTER_SECRET,
 *   Firebase credentials, user tokens, and admin keys are NEVER injected into labs.
 */
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { safeEqual } from './crypto.ts';

export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const INTERNAL_SERVICE_HEADER = 'x-internal-service';

export const INTERNAL_SERVICES = [
  'lab-hub',
  'lab-runtime',
  'orchestrator',
  'admin-bot',
  'worker',
] as const;
export type InternalServiceName = (typeof INTERNAL_SERVICES)[number];

export const INSTANCE_STATES = [
  'queued',
  'starting',
  'running',
  'stopping',
  'stopped',
  'expired',
  'error',
] as const;
export type InstanceLifecycleState = (typeof INSTANCE_STATES)[number];

/** Standard timeout & retry policy for internal service-to-service HTTP calls (`API-018`, `INT-001`). */
export const INTERNAL_HTTP_POLICY = {
  defaultTimeoutMs: 5_000,
  provisionTimeoutMs: 15_000,
  pingTimeoutMs: 3_000,
  maxRetries: 2,
  baseBackoffMs: 250,
  maxBackoffMs: 2_000,
  activityPingThrottleMs: 30_000,
  maxInstanceExtendMinutes: 120,
} as const;

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/;
const SAFE_LAB_ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;

export const ActivityPingRequestSchema = z
  .object({
    uid: z.string().trim().regex(SAFE_ID_RE, 'Invalid uid format'),
    labId: z.string().trim().regex(SAFE_LAB_ID_RE, 'Invalid labId format'),
    ts: z.number().int().positive().optional(),
  })
  .strict();

export type ActivityPingRequest = z.infer<typeof ActivityPingRequestSchema>;

export interface ActivityPingResponse {
  ok: true;
  uid: string;
  labId: string;
  accepted: boolean;
  throttled: boolean;
  nextAllowedAt: number;
  activeMinutes: number;
}

export const CapstoneStepRequestSchema = z
  .object({
    uid: z.string().trim().regex(SAFE_ID_RE, 'Invalid uid format'),
    labId: z.string().trim().regex(SAFE_LAB_ID_RE, 'Invalid labId format'),
    stepIndex: z.number().int().min(0).max(49),
    totalSteps: z.number().int().min(1).max(50),
    ts: z.number().int().positive().optional(),
  })
  .strict()
  .refine((v) => v.stepIndex < v.totalSteps, {
    message: 'stepIndex must be less than totalSteps',
    path: ['stepIndex'],
  });

export type CapstoneStepRequest = z.infer<typeof CapstoneStepRequestSchema>;

export interface CapstoneStepResponse {
  ok: true;
  uid: string;
  labId: string;
  completedCount: number;
  totalSteps: number;
  recorded: boolean;
  duplicate: boolean;
}

export const InstanceStateRequestSchema = z
  .object({
    instanceId: z.string().trim().regex(SAFE_ID_RE, 'Invalid instanceId format'),
    uid: z.string().trim().regex(SAFE_ID_RE, 'Invalid uid format'),
    labId: z.string().trim().regex(SAFE_LAB_ID_RE, 'Invalid labId format'),
    state: z.enum(INSTANCE_STATES),
    url: z
      .string()
      .trim()
      .max(512)
      .refine((val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      }, 'Instance URL must be http:// or https://')
      .optional(),
    expiresAt: z.number().int().positive().optional(),
    errorMessage: z.string().trim().max(300).optional(),
    ts: z.number().int().positive().optional(),
  })
  .strict();

export type InstanceStateRequest = z.infer<typeof InstanceStateRequestSchema>;

export interface InstanceStateResponse {
  ok: true;
  instanceId: string;
  uid: string;
  labId: string;
  state: InstanceLifecycleState;
  recordedAt: number;
}

export interface InternalLabManifest {
  labId: string;
  version: number;
  chapter: number;
  class: 'A' | 'B' | 'C' | 'D';
  template: string;
  theme: string;
  mode: 'guided' | 'capstone';
  title: string;
  modules: string[];
  resources?: Record<string, unknown>;
  flagMode: 'hmac' | 'container-env';
  issuedAt: number;
  expiresAt: number;
}

export interface SignedLabManifestResponse {
  manifest: InternalLabManifest;
  signature: string;
  algorithm: 'hmac-sha256';
}

/** Sign an internal lab manifest with the internal service key (never MASTER_SECRET or labSecret). */
export function signInternalManifest(internalKey: string, manifest: InternalLabManifest): string {
  const canonical = JSON.stringify(manifest);
  return createHmac('sha256', internalKey).update(`manifest:${canonical}`).digest('hex');
}

/** Verify a signed internal lab manifest using constant-time comparison. */
export function verifyInternalManifest(
  internalKey: string,
  manifest: InternalLabManifest,
  signature: string,
): boolean {
  const expected = signInternalManifest(internalKey, manifest);
  return safeEqual(expected, signature);
}

/**
 * Closed allowlist of environment variables permitted inside a lab container (`INT-009`, `INT-020`).
 * No MASTER_SECRET, Firebase credentials, user tokens, or admin secrets may ever appear here.
 */
export const LAB_CONTAINER_ENV_ALLOWLIST = [
  'NODE_ENV',
  'PORT',
  'LAB_ID',
  'LAB_CLASS',
  'LAB_SECRET',
  'FLAG',
  'TENANT_TTL_MS',
  'PORTAL_INTERNAL_URL',
  'LAB_INTERNAL_PING_KEY',
] as const;

export const LAB_CONTAINER_ENV_FORBIDDEN = [
  'MASTER_SECRET',
  'PREVIOUS_MASTER_SECRETS',
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIREBASE_PROJECT_ID',
  'INVITES',
  'ADMIN_API_KEY',
  'ORCHESTRATOR_ADMIN_KEY',
] as const;

/**
 * Filter a candidate environment map for launching a lab container, keeping ONLY explicitly
 * allowlisted variables and throwing if any forbidden secret key is detected (`INT-009`, `INT-020`).
 */
export function buildSafeLabContainerEnv(
  rawEnv: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  for (const forbidden of LAB_CONTAINER_ENV_FORBIDDEN) {
    if (rawEnv[forbidden] !== undefined && rawEnv[forbidden] !== '') {
      throw new Error(`Forbidden secret "${forbidden}" must never be injected into lab containers`);
    }
  }
  const allowed = new Set<string>(LAB_CONTAINER_ENV_ALLOWLIST);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawEnv)) {
    if (allowed.has(k) && typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

/** Check whether a remote address belongs to loopback or RFC1918/ULA private internal networks (`INT-024`, `INT-025`). */
export function isPrivateOrLoopbackIp(rawIp: string | undefined): boolean {
  if (!rawIp) return false;
  const ip = rawIp.trim().replace(/^::ffff:/i, '');
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(ip)) return true;
  const m172 = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(ip);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return true;
  return false;
}
