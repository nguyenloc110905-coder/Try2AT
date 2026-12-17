/**
 * @module apps/orchestrator/isolation
 *
 * Declarative & enforceable Container, Network, and Origin Isolation policy
 * and static auditor for Try2AT Lab Instances (`ISO-001`..`ISO-060`).
 *
 * Enforces Non-Negotiable Platform Invariants:
 * - Invariant 7 (`ISO-017`): ZERO `docker.sock` or Docker API exposure in lab specs/configs.
 * - Invariant 8 (`ISO-005`, `ISO-020`..`ISO-029`, `ORC-014`): Zero host/metadata/DB/orchestrator/
 *   cross-instance network access; closed env-var allowlist (NEVER `MASTER_SECRET` or `INTERNAL_API_KEY`).
 * - Invariant 9 (`ORC-038`..`ORC-043`): Per-instance unique origin distinct from Portal origin so
 *   portal session cookies can NEVER leak to untrusted lab origins, plus COOP/CORP headers.
 */
import { randomBytes } from 'node:crypto';
import { parse as parseYaml } from 'yaml';
import {
  buildSafeLabContainerEnv,
  LAB_CONTAINER_ENV_ALLOWLIST,
  LAB_CONTAINER_ENV_FORBIDDEN,
} from '../../core/internal-contract.ts';
import { sign, verify } from '../../core/crypto.ts';

export type ContainerRuntimeClass = 'runc-hardened' | 'gvisor' | 'kata';

export interface TmpfsMount {
  target: string;
  sizeMb: number;
  options: readonly string[];
}

export interface UlimitSpec {
  soft: number;
  hard: number;
}

export interface SidecarSpecInput {
  name: string;
  image: string;
  port: number;
  env?: Record<string, string>;
  memoryMb?: number;
  cpus?: number;
}

export interface InstanceNetworkSpec {
  networkName: string;
  internal: boolean;
  icc: boolean;
  subnetCidr: string;
  blockedCidrs: readonly string[];
  blockedPorts: readonly number[];
  disableExternalDns: boolean;
  egressAllowlist: readonly string[];
}

export interface HardenedSidecarSpec {
  name: string;
  image: string;
  port: number;
  user: string;
  readOnlyRootfs: boolean;
  capDrop: readonly string[];
  capAdd: readonly string[];
  noNewPrivileges: boolean;
  seccompProfile: string;
  memoryMb: number;
  nanoCpus: number;
  pidsLimit: number;
  tmpfsMounts: readonly TmpfsMount[];
  bindMounts: readonly string[];
  env: Record<string, string>;
}

export interface HardenedContainerSpec {
  name: string;
  labId: string;
  instanceId: string;
  image: string;
  runtime: ContainerRuntimeClass;
  user: string;
  readOnlyRootfs: boolean;
  capDrop: readonly string[];
  capAdd: readonly string[];
  noNewPrivileges: boolean;
  seccompProfile: string;
  memoryMb: number;
  memorySwapMb: number;
  nanoCpus: number;
  pidsLimit: number;
  ulimits: {
    nofile: UlimitSpec;
    nproc?: UlimitSpec;
  };
  tmpfsMounts: readonly TmpfsMount[];
  bindMounts: readonly string[];
  env: Record<string, string>;
  network: InstanceNetworkSpec;
  sidecars: readonly HardenedSidecarSpec[];
  labels: Record<string, string>;
}

export interface IsolationViolation {
  code: string;
  invariant: 'INV-7' | 'INV-8' | 'INV-9' | 'HARDENING';
  severity: 'error' | 'warning';
  field?: string;
  message: string;
}

export interface IsolationAuditResult {
  ok: boolean;
  violations: IsolationViolation[];
}

export class IsolationViolationError extends Error {
  constructor(
    public readonly code: string,
    public readonly invariant: IsolationViolation['invariant'],
    message: string,
  ) {
    super(message);
    this.name = 'IsolationViolationError';
  }
}

/** Strict container environment allowlist for untrusted lab runtimes (`ISO-005`, `ORC-014`). */
export const STRICT_LAB_ENV_ALLOWLIST = LAB_CONTAINER_ENV_ALLOWLIST;

/** Secrets that MUST NEVER enter any lab container environment or image. */
export const FORBIDDEN_LAB_ENV_KEYS = [
  ...LAB_CONTAINER_ENV_FORBIDDEN,
  'INTERNAL_API_KEY',
  'PREVIOUS_INTERNAL_API_KEYS',
  'DATABASE_URL',
  'POSTGRES_PASSWORD',
  'REDIS_PASSWORD',
  'DNS_API_TOKEN',
  'DOCKER_HOST',
] as const;

/** Host/cloud/internal CIDRs blocked from every lab network (`ISO-021`..`ISO-026`). */
export const DEFAULT_BLOCKED_CIDRS = [
  '169.254.169.254/32', // AWS / GCP / Azure / DigitalOcean cloud metadata
  '169.254.0.0/16', // Link-local metadata & host services
  '10.0.0.0/8', // RFC1918 private network
  '172.16.0.0/12', // RFC1918 Docker bridges & internal nets
  '192.168.0.0/16', // RFC1918 LAN
  '127.0.0.0/8', // Host loopback
  'fc00::/7', // IPv6 ULA
  'fe80::/10', // IPv6 link-local
] as const;

/** Sensitive control-plane & datastore ports blocked from lab networks (`ISO-023`, `ISO-024`). */
export const DEFAULT_BLOCKED_PORTS = [
  2375, // Docker plaintext API
  2376, // Docker TLS API
  3000, // Portal backend
  3001, // Next.js web frontend
  4010, // Orchestrator API
  5432, // PostgreSQL
  6379, // Redis
  8080, // Firestore emulator
  9099, // Firebase Auth emulator
] as const;

export const DEFAULT_SECCOMP_PROFILE = 'deploy/isolation/seccomp-lab.json';

export const DEFAULT_HARDENED_LIMITS = {
  user: '1000:1000',
  memoryMb: 256,
  maxMemoryMb: 1024,
  cpus: 0.5,
  maxCpus: 2,
  pidsLimit: 100,
  maxPidsLimit: 256,
  nofileSoft: 1024,
  nofileHard: 2048,
  tmpfsSizeMb: 64,
  maxTmpfsSizeMb: 128,
} as const;

const DOCKER_SOCKET_PATTERNS = [
  /\/var\/run\/docker\.sock/i,
  /\/run\/docker\.sock/i,
  /docker\.sock/i,
  /\/\/\.\/pipe\/docker_engine/i,
  /npipe:\/\/.*docker/i,
  /tcp:\/\/[^/\s]+:(2375|2376)\b/i,
];

/**
 * Invariant 7 (`ISO-017`): Strictly forbid `/var/run/docker.sock` or Docker API exposure
 * in any container spec, mount list, env map, or IaC file text.
 */
export function assertNoDockerSocket(target: string | HardenedContainerSpec): void {
  const haystack =
    typeof target === 'string'
      ? target
      : JSON.stringify({
          bindMounts: target.bindMounts,
          tmpfsMounts: target.tmpfsMounts,
          env: target.env,
          sidecars: target.sidecars,
        });
  for (const pat of DOCKER_SOCKET_PATTERNS) {
    if (pat.test(haystack)) {
      throw new IsolationViolationError(
        'DOCKER_SOCKET_EXPOSED',
        'INV-7',
        `Invariant 7 violation: Docker socket or daemon API reference matched (${pat.source}). Lab containers must NEVER mount or access docker.sock.`,
      );
    }
  }
}

/**
 * `ISO-018`: Lab containers must NEVER mount host directories (only bounded tmpfs allowed).
 */
export function assertNoHostMounts(
  spec: Pick<HardenedContainerSpec, 'bindMounts' | 'sidecars'>,
): void {
  if (spec.bindMounts.length > 0) {
    throw new IsolationViolationError(
      'HOST_BIND_MOUNT_FORBIDDEN',
      'INV-7',
      `Host bind mounts are forbidden in lab containers: ${spec.bindMounts.join(', ')}`,
    );
  }
  for (const sc of spec.sidecars) {
    if (sc.bindMounts.length > 0) {
      throw new IsolationViolationError(
        'HOST_BIND_MOUNT_FORBIDDEN',
        'INV-7',
        `Host bind mounts are forbidden in lab sidecar "${sc.name}": ${sc.bindMounts.join(', ')}`,
      );
    }
  }
}

/**
 * Invariant 8 (`ORC-014`, `ISO-005`): Enforce closed env-var allowlist on lab containers.
 * Throws immediately if ANY forbidden platform secret (`MASTER_SECRET`, `INTERNAL_API_KEY`, etc.)
 * or non-allowlisted variable is present.
 */
export function assertStrictLabEnv(
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  for (const key of FORBIDDEN_LAB_ENV_KEYS) {
    if (env[key] !== undefined && env[key] !== '') {
      throw new IsolationViolationError(
        'FORBIDDEN_ENV_SECRET',
        'INV-8',
        `Invariant 8 violation: forbidden secret "${key}" must NEVER be injected into lab containers.`,
      );
    }
  }
  const allowed = new Set<string>(STRICT_LAB_ENV_ALLOWLIST);
  for (const key of Object.keys(env)) {
    if (!allowed.has(key)) {
      throw new IsolationViolationError(
        'UNALLOWED_ENV_KEY',
        'INV-8',
        `Invariant 8 violation: environment variable "${key}" is outside the closed lab allowlist.`,
      );
    }
  }
  return buildSafeLabContainerEnv(env);
}

/**
 * Generate a cryptographically unpredictable instance subdomain slug (`ORC-038`).
 * 96 bits of entropy encoded as 24 lowercase hex characters -> DNS label safe & unguessable.
 */
export function deriveInstanceSlug(prefix = 'lab'): string {
  const cleanPrefix =
    prefix
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8) || 'lab';
  return `${cleanPrefix}-${randomBytes(12).toString('hex')}`;
}

/**
 * Generate a cryptographically unpredictable per-instance Docker network name (`ORC-012`, `ISO-020`).
 */
export function deriveInstanceNetworkName(): string {
  return `t2a_net_${randomBytes(10).toString('hex')}`;
}

/**
 * Invariant 9 (`ORC-038`, `ORC-043`): Assert that the lab instance origin is completely
 * distinct from the Portal origin and cannot inherit Portal cookies via Domain-cookie scoping.
 */
export function assertDistinctOrigin(instanceOrigin: string, portalOrigin: string): void {
  let instUrl: URL;
  let portalUrl: URL;
  try {
    instUrl = new URL(instanceOrigin);
    portalUrl = new URL(portalOrigin);
  } catch {
    throw new IsolationViolationError(
      'INVALID_ORIGIN_URL',
      'INV-9',
      'Both instanceOrigin and portalOrigin must be valid absolute HTTP(S) URLs.',
    );
  }

  if (instUrl.origin === portalUrl.origin) {
    throw new IsolationViolationError(
      'SAME_ORIGIN_AS_PORTAL',
      'INV-9',
      `Invariant 9 violation: lab origin (${instUrl.origin}) must NOT equal portal origin (${portalUrl.origin}).`,
    );
  }

  const instHost = instUrl.hostname.toLowerCase();
  const portalHost = portalUrl.hostname.toLowerCase();

  if (instHost === portalHost && instUrl.port === portalUrl.port) {
    throw new IsolationViolationError(
      'SAME_HOST_AS_PORTAL',
      'INV-9',
      `Invariant 9 violation: lab host (${instHost}) must NOT share origin with portal (${portalHost}).`,
    );
  }

  // Prevent cookie leak if lab is a direct subdomain of portalHost (e.g., lab1.portal.example.com).
  if (instHost.endsWith(`.${portalHost}`)) {
    throw new IsolationViolationError(
      'SUBDOMAIN_OF_PORTAL',
      'INV-9',
      `Invariant 9 violation: lab host (${instHost}) must NOT be a subdomain of portal host (${portalHost}), which would allow portal cookies to leak.`,
    );
  }
}

/**
 * Derive an isolated per-instance origin (`https://<slug>.<labDomain>`) and verify Invariant 9.
 */
export function deriveInstanceOrigin(
  instanceSlug: string,
  labDomain: string,
  portalOrigin: string,
  protocol: 'https' | 'http' = 'https',
): string {
  const cleanSlug = instanceSlug.toLowerCase().trim();
  if (!/^[a-z0-9][a-z0-9-]{6,61}[a-z0-9]$/.test(cleanSlug)) {
    throw new IsolationViolationError(
      'INVALID_INSTANCE_SLUG',
      'INV-9',
      `Instance slug "${instanceSlug}" must be a valid DNS label (8-63 lowercase alnum/hyphen).`,
    );
  }
  const cleanDomain = labDomain
    .toLowerCase()
    .trim()
    .replace(/^\.+|\.+$/g, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain) && cleanDomain !== 'labs.localhost') {
    throw new IsolationViolationError(
      'INVALID_LAB_DOMAIN',
      'INV-9',
      `Lab domain "${labDomain}" is invalid.`,
    );
  }
  const origin = `${protocol}://${cleanSlug}.${cleanDomain}`;
  assertDistinctOrigin(origin, portalOrigin);
  return origin;
}

/**
 * Invariant 9: Mandatory origin & cross-origin isolation HTTP headers on every lab response.
 */
export function buildLabIsolationHeaders(instanceOrigin?: string): Record<string, string> {
  return {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    ...(instanceOrigin ? { 'X-Try2AT-Instance-Origin': instanceOrigin } : {}),
  };
}

/**
 * `ORC-043`: Mint a short-lived HMAC-signed owner access token bound to `(instanceId, uid)`.
 * Knowing another learner's instance URL alone is insufficient to access their instance.
 */
export function mintInstanceAccessToken(
  signingKey: string,
  instanceId: string,
  uid: string,
  ttlSec = 3600,
): string {
  return sign(signingKey, { kind: 'inst_access', instanceId, uid }, ttlSec);
}

/**
 * `ORC-043`: Verify that the caller holds a valid access token specifically bound to `instanceId`
 * and optionally matches the expected `uid`.
 */
export function verifyInstanceAccessToken(
  signingKey: string,
  token: string | undefined,
  expectedInstanceId: string,
  expectedUid?: string,
): { ok: true; uid: string; instanceId: string } | { ok: false } {
  const payload = verify<{ kind?: string; instanceId?: string; uid?: string }>(signingKey, token);
  if (!payload || payload.kind !== 'inst_access') return { ok: false };
  if (payload.instanceId !== expectedInstanceId) return { ok: false };
  if (typeof payload.uid !== 'string' || !payload.uid) return { ok: false };
  if (expectedUid !== undefined && payload.uid !== expectedUid) return { ok: false };
  return { ok: true, uid: payload.uid, instanceId: payload.instanceId };
}

export interface BuildContainerSpecInput {
  instanceId: string;
  labId: string;
  image: string;
  port?: number;
  labSecret?: string;
  flag?: string;
  memoryMb?: number;
  cpus?: number;
  pidsLimit?: number;
  tmpfsSizeMb?: number;
  runtime?: ContainerRuntimeClass;
  egressAllowlist?: readonly string[];
  sidecars?: readonly SidecarSpecInput[];
  subnetCidr?: string;
  networkName?: string;
}

/**
 * Build a hardened OCI/Docker container spec satisfying Invariants 7, 8, 9 and `ISO-009`..`ISO-029`,
 * then immediately run `auditContainerSpec` to guarantee compliance before returning.
 */
export function buildHardenedContainerSpec(input: BuildContainerSpecInput): HardenedContainerSpec {
  const memoryMb = Math.min(
    Math.max(Math.round(input.memoryMb ?? DEFAULT_HARDENED_LIMITS.memoryMb), 64),
    DEFAULT_HARDENED_LIMITS.maxMemoryMb,
  );
  const cpus = Math.min(
    Math.max(input.cpus ?? DEFAULT_HARDENED_LIMITS.cpus, 0.1),
    DEFAULT_HARDENED_LIMITS.maxCpus,
  );
  const pidsLimit = Math.min(
    Math.max(Math.round(input.pidsLimit ?? DEFAULT_HARDENED_LIMITS.pidsLimit), 32),
    DEFAULT_HARDENED_LIMITS.maxPidsLimit,
  );
  const tmpfsSizeMb = Math.min(
    Math.max(Math.round(input.tmpfsSizeMb ?? DEFAULT_HARDENED_LIMITS.tmpfsSizeMb), 16),
    DEFAULT_HARDENED_LIMITS.maxTmpfsSizeMb,
  );
  const runtime: ContainerRuntimeClass = input.runtime ?? 'runc-hardened';

  const env = assertStrictLabEnv({
    NODE_ENV: 'production',
    PORT: String(input.port ?? 4100),
    LAB_ID: input.labId,
    ...(input.labSecret ? { LAB_SECRET: input.labSecret } : {}),
    ...(input.flag ? { FLAG: input.flag } : {}),
  });

  const networkName = input.networkName ?? deriveInstanceNetworkName();
  const octet = (randomBytes(1)[0] % 200) + 20;
  const octet2 = randomBytes(1)[0] & 0xf8;
  const subnetCidr = input.subnetCidr ?? `172.30.${octet}.${octet2}/29`;

  const sidecars: HardenedSidecarSpec[] = (input.sidecars ?? []).map((sc) => ({
    name: `${input.instanceId}-${sc.name.replace(/[^a-z0-9-]/gi, '').toLowerCase()}`,
    image: sc.image,
    port: sc.port,
    user: DEFAULT_HARDENED_LIMITS.user,
    readOnlyRootfs: true,
    capDrop: ['ALL'],
    capAdd: [],
    noNewPrivileges: true,
    seccompProfile: DEFAULT_SECCOMP_PROFILE,
    memoryMb: Math.min(Math.max(sc.memoryMb ?? 128, 32), 256),
    nanoCpus: Math.round(Math.min(Math.max(sc.cpus ?? 0.25, 0.1), 1) * 1e9),
    pidsLimit: 64,
    tmpfsMounts: [{ target: '/tmp', sizeMb: 32, options: ['rw', 'noexec', 'nosuid', 'nodev'] }],
    bindMounts: [],
    env: assertStrictLabEnv({
      NODE_ENV: 'production',
      PORT: String(sc.port),
      LAB_ID: input.labId,
      ...(sc.env ?? {}),
    }),
  }));

  const spec: HardenedContainerSpec = {
    name: `t2a_${input.instanceId}`,
    labId: input.labId,
    instanceId: input.instanceId,
    image: input.image,
    runtime,
    user: DEFAULT_HARDENED_LIMITS.user,
    readOnlyRootfs: true,
    capDrop: ['ALL'],
    capAdd: [],
    noNewPrivileges: true,
    seccompProfile: DEFAULT_SECCOMP_PROFILE,
    memoryMb,
    memorySwapMb: memoryMb, // disable swap escape
    nanoCpus: Math.round(cpus * 1e9),
    pidsLimit,
    ulimits: {
      nofile: {
        soft: DEFAULT_HARDENED_LIMITS.nofileSoft,
        hard: DEFAULT_HARDENED_LIMITS.nofileHard,
      },
    },
    tmpfsMounts: [
      {
        target: '/tmp',
        sizeMb: tmpfsSizeMb,
        options: ['rw', 'noexec', 'nosuid', 'nodev'],
      },
    ],
    bindMounts: [],
    env,
    network: {
      networkName,
      internal: true,
      icc: false,
      subnetCidr,
      blockedCidrs: [...DEFAULT_BLOCKED_CIDRS],
      blockedPorts: [...DEFAULT_BLOCKED_PORTS],
      disableExternalDns: true,
      egressAllowlist: [...(input.egressAllowlist ?? [])],
    },
    sidecars,
    labels: {
      'try2at.managed': 'true',
      'try2at.instance_id': input.instanceId,
      'try2at.lab_id': input.labId,
      'try2at.runtime': runtime,
    },
  };

  const audit = auditContainerSpec(spec);
  if (!audit.ok) {
    const first = audit.violations[0];
    throw new IsolationViolationError(first.code, first.invariant, first.message);
  }
  return spec;
}

/**
 * Full static auditor for a `HardenedContainerSpec` (`ISO-009`..`ISO-029`, Invariants 7 & 8).
 */
export function auditContainerSpec(spec: HardenedContainerSpec): IsolationAuditResult {
  const violations: IsolationViolation[] = [];

  // Invariant 7: No docker.sock
  try {
    assertNoDockerSocket(spec);
  } catch (err) {
    violations.push({
      code: 'DOCKER_SOCKET_EXPOSED',
      invariant: 'INV-7',
      severity: 'error',
      field: 'bindMounts',
      message: err instanceof Error ? err.message : String(err),
    });
  }

  // ISO-018: No host bind mounts
  try {
    assertNoHostMounts(spec);
  } catch (err) {
    violations.push({
      code: 'HOST_BIND_MOUNT_FORBIDDEN',
      invariant: 'INV-7',
      severity: 'error',
      field: 'bindMounts',
      message: err instanceof Error ? err.message : String(err),
    });
  }

  // Invariant 8: Closed env allowlist
  try {
    assertStrictLabEnv(spec.env);
  } catch (err) {
    violations.push({
      code: 'ENV_ALLOWLIST_VIOLATION',
      invariant: 'INV-8',
      severity: 'error',
      field: 'env',
      message: err instanceof Error ? err.message : String(err),
    });
  }

  // ISO-002: Non-root user
  const u = spec.user.trim().toLowerCase();
  if (!u || u === 'root' || u === '0' || u.startsWith('0:')) {
    violations.push({
      code: 'ROOT_USER_FORBIDDEN',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'user',
      message: `Container user "${spec.user}" must be non-root.`,
    });
  }

  // ISO-006: Pinned image tag (no :latest)
  if (/:latest$/i.test(spec.image) || !spec.image.includes(':')) {
    violations.push({
      code: 'UNPINNED_IMAGE_TAG',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'image',
      message: `Container image "${spec.image}" must use a pinned version tag or digest, never :latest.`,
    });
  }

  // ISO-009: Drop ALL capabilities, no capAdd
  if (!spec.capDrop.includes('ALL') || spec.capAdd.length > 0) {
    violations.push({
      code: 'CAPABILITIES_NOT_DROPPED',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'capDrop',
      message: 'Container must set capDrop: ["ALL"] and capAdd: [].',
    });
  }

  // ISO-010: no-new-privileges
  if (!spec.noNewPrivileges) {
    violations.push({
      code: 'NO_NEW_PRIVILEGES_MISSING',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'noNewPrivileges',
      message: 'Container must enable noNewPrivileges: true.',
    });
  }

  // ISO-011 / ISO-012: read-only rootfs + bounded tmpfs
  if (!spec.readOnlyRootfs) {
    violations.push({
      code: 'ROOTFS_NOT_READONLY',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'readOnlyRootfs',
      message: 'Container must enable readOnlyRootfs: true.',
    });
  }
  const tmpMount = spec.tmpfsMounts.find((m) => m.target === '/tmp');
  if (
    !tmpMount ||
    tmpMount.sizeMb <= 0 ||
    tmpMount.sizeMb > DEFAULT_HARDENED_LIMITS.maxTmpfsSizeMb
  ) {
    violations.push({
      code: 'TMPFS_UNBOUNDED',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'tmpfsMounts',
      message: `Container must mount bounded /tmp tmpfs (<= ${DEFAULT_HARDENED_LIMITS.maxTmpfsSizeMb}MB).`,
    });
  } else if (!tmpMount.options.includes('noexec') || !tmpMount.options.includes('nosuid')) {
    violations.push({
      code: 'TMPFS_UNSAFE_OPTIONS',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'tmpfsMounts',
      message: '/tmp tmpfs mount must include noexec and nosuid options.',
    });
  }

  // ISO-013..ISO-016: Memory, CPU, PIDs, nofile limits
  if (spec.memoryMb <= 0 || spec.memoryMb > DEFAULT_HARDENED_LIMITS.maxMemoryMb) {
    violations.push({
      code: 'MEMORY_LIMIT_INVALID',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'memoryMb',
      message: `memoryMb must be between 1 and ${DEFAULT_HARDENED_LIMITS.maxMemoryMb}.`,
    });
  }
  if (spec.nanoCpus <= 0 || spec.nanoCpus > DEFAULT_HARDENED_LIMITS.maxCpus * 1e9) {
    violations.push({
      code: 'CPU_LIMIT_INVALID',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'nanoCpus',
      message: `nanoCpus must be > 0 and <= ${DEFAULT_HARDENED_LIMITS.maxCpus} CPUs.`,
    });
  }
  if (spec.pidsLimit <= 0 || spec.pidsLimit > DEFAULT_HARDENED_LIMITS.maxPidsLimit) {
    violations.push({
      code: 'PIDS_LIMIT_INVALID',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'pidsLimit',
      message: `pidsLimit must be between 1 and ${DEFAULT_HARDENED_LIMITS.maxPidsLimit}.`,
    });
  }
  if (!spec.ulimits?.nofile || spec.ulimits.nofile.hard <= 0 || spec.ulimits.nofile.soft <= 0) {
    violations.push({
      code: 'NOFILE_LIMIT_MISSING',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'ulimits.nofile',
      message: 'ulimits.nofile soft and hard limits must be explicitly configured.',
    });
  }

  // ISO-019: Seccomp profile required
  if (!spec.seccompProfile || spec.seccompProfile === 'unconfined') {
    violations.push({
      code: 'SECCOMP_UNCONFINED',
      invariant: 'HARDENING',
      severity: 'error',
      field: 'seccompProfile',
      message: 'Seccomp profile must be configured and never "unconfined".',
    });
  }

  // ISO-020..ISO-027: Isolated internal network blocking metadata/private/control-plane
  if (!spec.network.internal) {
    violations.push({
      code: 'NETWORK_NOT_INTERNAL',
      invariant: 'INV-8',
      severity: 'error',
      field: 'network.internal',
      message: 'Lab instance network must set internal: true to block direct internet egress.',
    });
  }
  if (spec.network.icc !== false) {
    violations.push({
      code: 'NETWORK_ICC_ENABLED',
      invariant: 'INV-8',
      severity: 'error',
      field: 'network.icc',
      message: 'Inter-container communication (icc) must be disabled across unrelated instances.',
    });
  }
  if (!spec.network.blockedCidrs.includes('169.254.169.254/32')) {
    violations.push({
      code: 'METADATA_CIDR_NOT_BLOCKED',
      invariant: 'INV-8',
      severity: 'error',
      field: 'network.blockedCidrs',
      message: 'Cloud metadata endpoint 169.254.169.254/32 must be explicitly blocked.',
    });
  }
  if (!spec.network.blockedPorts.includes(5432) || !spec.network.blockedPorts.includes(4010)) {
    violations.push({
      code: 'CONTROL_PLANE_PORTS_NOT_BLOCKED',
      invariant: 'INV-8',
      severity: 'error',
      field: 'network.blockedPorts',
      message: 'Database (5432) and Orchestrator (4010) ports must be blocked from lab networks.',
    });
  }

  // Sidecar hardening check (`ORC-015`, `ISO-029`)
  for (const sc of spec.sidecars) {
    try {
      assertStrictLabEnv(sc.env);
    } catch (err) {
      violations.push({
        code: 'SIDECAR_ENV_VIOLATION',
        invariant: 'INV-8',
        severity: 'error',
        field: `sidecars.${sc.name}.env`,
        message: err instanceof Error ? err.message : String(err),
      });
    }
    if (!sc.readOnlyRootfs || !sc.capDrop.includes('ALL') || !sc.noNewPrivileges) {
      violations.push({
        code: 'SIDECAR_NOT_HARDENED',
        invariant: 'HARDENING',
        severity: 'error',
        field: `sidecars.${sc.name}`,
        message: `Sidecar "${sc.name}" must enforce readOnlyRootfs, capDrop: ["ALL"], and noNewPrivileges.`,
      });
    }
  }

  return {
    ok: violations.every((v) => v.severity !== 'error'),
    violations,
  };
}

/**
 * Static Dockerfile auditor (`ISO-001`..`ISO-006`, `ISO-017`).
 */
export function auditDockerfileContent(
  content: string,
  filePath = 'Dockerfile',
): IsolationAuditResult {
  const violations: IsolationViolation[] = [];
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  const activeLines = lines.filter((l) => l.length > 0 && !l.startsWith('#'));

  // Invariant 7: zero docker.sock
  try {
    assertNoDockerSocket(content);
  } catch (err) {
    violations.push({
      code: 'DOCKER_SOCKET_IN_DOCKERFILE',
      invariant: 'INV-7',
      severity: 'error',
      field: filePath,
      message: err instanceof Error ? err.message : String(err),
    });
  }

  // ISO-006: Pinned FROM tags (must contain explicit patch version X.Y.Z or @sha256: digest)
  const fromLines = activeLines.filter((l) => /^FROM\s+/i.test(l));
  if (fromLines.length === 0) {
    violations.push({
      code: 'MISSING_FROM',
      invariant: 'HARDENING',
      severity: 'error',
      field: filePath,
      message: `${filePath}: missing FROM instruction.`,
    });
  }
  for (const fl of fromLines) {
    const match = /^FROM\s+(?:--platform=\S+\s+)?(\S+)/i.exec(fl);
    const ref = match?.[1] ?? '';
    const isDigest = /@sha256:[a-f0-9]{64}$/i.test(ref);
    const isPinnedSemver = /:[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z0-9.-]+)?$/i.test(ref);
    if (!isDigest && !isPinnedSemver) {
      violations.push({
        code: 'FLOATING_BASE_IMAGE',
        invariant: 'HARDENING',
        severity: 'error',
        field: filePath,
        message: `${filePath}: base image "${ref}" must pin an exact patch version (e.g., node:24.12.0-slim) or @sha256 digest.`,
      });
    }
  }

  // ISO-002: Final stage must set non-root USER
  const lastFromIdx = activeLines.reduce(
    (acc, line, idx) => (/^FROM\s+/i.test(line) ? idx : acc),
    -1,
  );
  const finalStageLines = lastFromIdx >= 0 ? activeLines.slice(lastFromIdx) : activeLines;
  const userLines = finalStageLines.filter((l) => /^USER\s+/i.test(l));
  const lastUser =
    userLines
      .at(-1)
      ?.replace(/^USER\s+/i, '')
      .trim()
      .toLowerCase() ?? '';
  if (!lastUser || lastUser === 'root' || lastUser === '0' || lastUser.startsWith('0:')) {
    violations.push({
      code: 'FINAL_STAGE_ROOT_USER',
      invariant: 'HARDENING',
      severity: 'error',
      field: filePath,
      message: `${filePath}: final stage must drop privileges with a non-root USER instruction.`,
    });
  }

  // ISO-003 / ISO-004: Build compilers must not be installed in the final runtime stage
  const finalStageText = finalStageLines.join('\n');
  if (/\bapt-get\s+install\b.*\b(g\+\+|gcc|make|python3)\b/i.test(finalStageText)) {
    violations.push({
      code: 'BUILD_TOOLS_IN_RUNTIME_STAGE',
      invariant: 'HARDENING',
      severity: 'error',
      field: filePath,
      message: `${filePath}: build toolchain (gcc/g++/make/python3) must be confined to a builder stage, never installed in runtime stage.`,
    });
  }

  // ISO-005: No baked secrets or flags
  const secretPatterns = [
    /MASTER_SECRET\s*=/i,
    /INTERNAL_API_KEY\s*=/i,
    /FIREBASE_SERVICE_ACCOUNT/i,
    /FLAG\{[0-9a-fA-F]{8,64}\}/,
    /sk_live_[a-zA-Z0-9]+/,
  ];
  for (const pat of secretPatterns) {
    if (pat.test(content)) {
      violations.push({
        code: 'BAKED_SECRET_IN_DOCKERFILE',
        invariant: 'INV-8',
        severity: 'error',
        field: filePath,
        message: `${filePath}: potential secret baked into Dockerfile (${pat.source}).`,
      });
    }
  }

  return {
    ok: violations.every((v) => v.severity !== 'error'),
    violations,
  };
}

/**
 * Static Docker Compose auditor (`ISO-017`, `ISO-018`, `ISO-009`..`ISO-016`, Invariants 7 & 8).
 */
export function auditComposeContent(
  content: string,
  filePath = 'docker-compose.yml',
): IsolationAuditResult {
  const violations: IsolationViolation[] = [];

  // Invariant 7: ZERO docker.sock anywhere in lab compose files (strip comments first)
  const uncommented = content
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, ''))
    .join('\n');

  try {
    assertNoDockerSocket(uncommented);
  } catch (err) {
    violations.push({
      code: 'DOCKER_SOCKET_IN_COMPOSE',
      invariant: 'INV-7',
      severity: 'error',
      field: filePath,
      message: `${filePath}: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  let doc: { services?: Record<string, Record<string, unknown>> } | null = null;
  try {
    doc = parseYaml(content) as { services?: Record<string, Record<string, unknown>> } | null;
  } catch (err) {
    violations.push({
      code: 'COMPOSE_YAML_INVALID',
      invariant: 'HARDENING',
      severity: 'error',
      field: filePath,
      message: `${filePath}: invalid YAML (${err instanceof Error ? err.message : String(err)})`,
    });
    return { ok: false, violations };
  }

  const services = doc?.services ?? {};
  for (const [name, svc] of Object.entries(services)) {
    if (!svc || typeof svc !== 'object') continue;
    if (svc.privileged === true) {
      violations.push({
        code: 'PRIVILEGED_CONTAINER_FORBIDDEN',
        invariant: 'HARDENING',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `${filePath}:${name}: privileged: true is strictly forbidden.`,
      });
    }
    if (svc.network_mode === 'host') {
      violations.push({
        code: 'HOST_NETWORK_FORBIDDEN',
        invariant: 'INV-8',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `${filePath}:${name}: network_mode: host is strictly forbidden.`,
      });
    }

    if (!/^lab[-_]/i.test(name)) continue;

    if (svc.read_only !== true) {
      violations.push({
        code: 'LAB_SERVICE_NOT_READONLY',
        invariant: 'HARDENING',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `Lab service "${name}" must set read_only: true.`,
      });
    }
    const capDrop = Array.isArray(svc.cap_drop) ? svc.cap_drop.map(String) : [];
    if (!capDrop.includes('ALL')) {
      violations.push({
        code: 'LAB_SERVICE_CAP_DROP_MISSING',
        invariant: 'HARDENING',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `Lab service "${name}" must drop ALL capabilities.`,
      });
    }
    const secOpt = Array.isArray(svc.security_opt) ? svc.security_opt.map(String) : [];
    if (!secOpt.some((o) => /no-new-privileges\s*:\s*true/i.test(o))) {
      violations.push({
        code: 'LAB_SERVICE_NO_NEW_PRIVS_MISSING',
        invariant: 'HARDENING',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `Lab service "${name}" must set security_opt no-new-privileges:true.`,
      });
    }
    const deployLimits = (
      svc.deploy as { resources?: { limits?: { memory?: unknown } } } | undefined
    )?.resources?.limits;
    if (!svc.mem_limit && !deployLimits?.memory) {
      violations.push({
        code: 'LAB_SERVICE_MEM_LIMIT_MISSING',
        invariant: 'HARDENING',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `Lab service "${name}" must declare a memory limit.`,
      });
    }
    if (!svc.pids_limit) {
      violations.push({
        code: 'LAB_SERVICE_PIDS_LIMIT_MISSING',
        invariant: 'HARDENING',
        severity: 'error',
        field: `${filePath}:${name}`,
        message: `Lab service "${name}" must declare pids_limit.`,
      });
    }
    const envRaw = svc.environment;
    const envKeys = Array.isArray(envRaw)
      ? envRaw.map((e) => String(e).split('=')[0])
      : envRaw && typeof envRaw === 'object'
        ? Object.keys(envRaw)
        : [];
    for (const key of envKeys) {
      if ((FORBIDDEN_LAB_ENV_KEYS as readonly string[]).includes(key)) {
        violations.push({
          code: 'LAB_SERVICE_FORBIDDEN_SECRET',
          invariant: 'INV-8',
          severity: 'error',
          field: `${filePath}:${name}`,
          message: `Lab service "${name}" must NEVER receive forbidden secret "${key}".`,
        });
      }
    }
  }

  return {
    ok: violations.every((v) => v.severity !== 'error'),
    violations,
  };
}

/**
 * Generate host-level `nftables` egress firewall rules for lab container bridges (`ISO-021`..`ISO-028`).
 * Enforced on the host kernel — never trusts container-internal settings.
 */
export function generateHostEgressFirewallRules(
  opts: {
    labSubnetCidr?: string;
    egressAllowlist?: readonly string[];
  } = {},
): string {
  const labCidr = opts.labSubnetCidr ?? '172.30.0.0/16';
  const allowRules = (opts.egressAllowlist ?? [])
    .filter((ip) => /^[0-9a-fA-F.:/]+$/.test(ip))
    .map((dest) => `    ip saddr ${labCidr} ip daddr ${dest} accept`)
    .join('\n');

  return [
    '# Host-enforced egress isolation for Try2AT Lab containers (ISO-021..ISO-028)',
    'table inet try2at_lab_isolation {',
    '  chain forward {',
    '    type filter hook forward priority -10; policy accept;',
    `    ip saddr ${labCidr} ct state established,related accept`,
    // Explicitly drop metadata, RFC1918, host, DNS, and all remaining internet egress
    `    ip saddr ${labCidr} ip daddr 169.254.169.254/32 counter drop comment "ISO-022 block cloud metadata"`,
    `    ip saddr ${labCidr} ip daddr 169.254.0.0/16 counter drop comment "ISO-022 block link-local"`,
    `    ip saddr ${labCidr} ip daddr 10.0.0.0/8 counter drop comment "ISO-023/024 block RFC1918 10/8"`,
    `    ip saddr ${labCidr} ip daddr 172.16.0.0/12 counter drop comment "ISO-025 block inter-instance bridges"`,
    `    ip saddr ${labCidr} ip daddr 192.168.0.0/16 counter drop comment "ISO-026 block LAN/host"`,
    `    ip saddr ${labCidr} tcp dport { 2375, 2376, 3000, 3001, 4010, 5432, 6379, 8080, 9099 } counter drop comment "ISO-023/024 block control-plane"`,
    `    ip saddr ${labCidr} udp dport 53 counter drop comment "ISO-027 block external DNS UDP"`,
    `    ip saddr ${labCidr} tcp dport 53 counter drop comment "ISO-027 block external DNS TCP"`,
    ...(allowRules ? [allowRules] : []),
    `    ip saddr ${labCidr} counter drop comment "ISO-021 default-deny all internet egress"`,
    '  }',
    '  chain input {',
    '    type filter hook input priority -10; policy accept;',
    `    ip saddr ${labCidr} counter drop comment "ISO-026 block lab-to-host services"`,
    '  }',
    '}',
  ].join('\n');
}

/**
 * Compromise detection telemetry & thresholds (`ISO-053`..`ISO-056`).
 */
export type AnomalySignalType =
  | 'unexpected_process'
  | 'egress_blocked_burst'
  | 'cpu_sustained_cap'
  | 'memory_pressure'
  | 'pids_spike'
  | 'rootfs_write_attempt';

export interface ContainerTelemetry {
  instanceId: string;
  labId: string;
  uid: string;
  unexpectedProcesses: readonly string[];
  egressBlockedPerMin: number;
  cpuUtilizationPct: number;
  cpuSustainedSec: number;
  memoryUtilizationPct: number;
  activePids: number;
  pidsLimit: number;
  rootfsWriteDeniedCount: number;
}

export interface CompromiseAlert {
  signal: AnomalySignalType;
  severity: 'warn' | 'critical';
  recommendedAction: 'observe' | 'throttle' | 'kill_instance';
  message: string;
}

export const ANOMALY_THRESHOLDS = {
  egressBlockedPerMinWarn: 15,
  egressBlockedPerMinCritical: 50,
  cpuPctThreshold: 95,
  cpuSustainedSecCritical: 60,
  memoryPctWarn: 90,
  pidsRatioWarn: 0.8,
  rootfsWriteDeniedCritical: 3,
} as const;

/**
 * Evaluate runtime container telemetry to detect suspected compromise (`ISO-053`..`ISO-056`)
 * while keeping normal lab exploitation noise-free.
 */
export function evaluateContainerTelemetry(t: ContainerTelemetry): CompromiseAlert[] {
  const alerts: CompromiseAlert[] = [];

  if (t.unexpectedProcesses.length > 0) {
    alerts.push({
      signal: 'unexpected_process',
      severity: 'critical',
      recommendedAction: 'kill_instance',
      message: `Unexpected process(es) detected in ${t.instanceId}: ${t.unexpectedProcesses.join(', ')}`,
    });
  }

  if (t.egressBlockedPerMin >= ANOMALY_THRESHOLDS.egressBlockedPerMinCritical) {
    alerts.push({
      signal: 'egress_blocked_burst',
      severity: 'critical',
      recommendedAction: 'kill_instance',
      message: `High blocked-egress burst (${t.egressBlockedPerMin}/min) from ${t.instanceId} — possible reverse-shell/SSRF scan.`,
    });
  } else if (t.egressBlockedPerMin >= ANOMALY_THRESHOLDS.egressBlockedPerMinWarn) {
    alerts.push({
      signal: 'egress_blocked_burst',
      severity: 'warn',
      recommendedAction: 'observe',
      message: `Elevated blocked-egress attempts (${t.egressBlockedPerMin}/min) from ${t.instanceId}.`,
    });
  }

  if (
    t.cpuUtilizationPct >= ANOMALY_THRESHOLDS.cpuPctThreshold &&
    t.cpuSustainedSec >= ANOMALY_THRESHOLDS.cpuSustainedSecCritical
  ) {
    alerts.push({
      signal: 'cpu_sustained_cap',
      severity: 'critical',
      recommendedAction: 'kill_instance',
      message: `Sustained CPU saturation (${t.cpuUtilizationPct}% for ${t.cpuSustainedSec}s) in ${t.instanceId} — possible DoS/miner.`,
    });
  }

  if (t.memoryUtilizationPct >= ANOMALY_THRESHOLDS.memoryPctWarn) {
    alerts.push({
      signal: 'memory_pressure',
      severity: 'warn',
      recommendedAction: 'throttle',
      message: `High memory utilization (${t.memoryUtilizationPct}%) in ${t.instanceId}.`,
    });
  }

  if (t.pidsLimit > 0 && t.activePids / t.pidsLimit >= ANOMALY_THRESHOLDS.pidsRatioWarn) {
    alerts.push({
      signal: 'pids_spike',
      severity: 'warn',
      recommendedAction: 'throttle',
      message: `PID count nearing limit (${t.activePids}/${t.pidsLimit}) in ${t.instanceId}.`,
    });
  }

  if (t.rootfsWriteDeniedCount >= ANOMALY_THRESHOLDS.rootfsWriteDeniedCritical) {
    alerts.push({
      signal: 'rootfs_write_attempt',
      severity: 'critical',
      recommendedAction: 'kill_instance',
      message: `Repeated read-only rootfs write attempts (${t.rootfsWriteDeniedCount}) in ${t.instanceId}.`,
    });
  }

  return alerts;
}
