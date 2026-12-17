/**
 * @module apps/orchestrator
 *
 * Production-grade Lab Instance Orchestrator (`ORC-001`..`ORC-060`):
 * - Strict lifecycle state machine: `queued -> starting -> running -> stopping -> stopped | expired | error`
 * - Per-user concurrency limits, global capacity pool, fair FIFO queue with aging & wait estimation
 * - Idempotent instance creation, TTL extension with hard cap, instance reset, on-demand destroy,
 *   maintenance mode, and emergency `stop-all` kill switch
 * - Durable state persistence & restart recovery with orphan container/network/volume pruning
 * - Pluggable runtime adapters: Serverless In-Process (default VPS-less) & Hardened Container Spec
 * - Signed state webhook notifications to Portal `/api/internal/instance-state`
 * - Timing-safe `X-Internal-Key` authentication on all API endpoints (except `/healthz` & `/expired`)
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import express from 'express';
import { redactSecrets, safeEqual } from '../../core/crypto.ts';
import {
  INTERNAL_HTTP_POLICY,
  INTERNAL_KEY_HEADER,
  INTERNAL_SERVICE_HEADER,
  InstanceStateRequestSchema,
  type InstanceLifecycleState,
  type InstanceStateRequest,
} from '../../core/internal-contract.ts';
import { getExpiredPageHeaders, renderExpiredInstancePage } from './expired-page.ts';
import {
  assertStrictLabEnv,
  verifyInstanceAccessToken,
  type ContainerRuntimeClass,
  type SidecarSpecInput,
} from './isolation.ts';
import { QuotaQueueManager, type QueueEntry } from './quota.ts';
import { InstanceReaper, type ReaperSweepStats } from './reaper.ts';
import {
  ServerlessRuntimeAdapter,
  type ProvisionResources,
  type PruneReport,
  type RuntimeAdapter,
  type RuntimeHandle,
} from './runtime-adapter.ts';

export type { QueueEntry } from './quota.ts';
export type { ReaperSweepStats } from './reaper.ts';
export type {
  ContainerEngineDriver,
  DestroyResult,
  OrphanReport,
  ProvisionRequest,
  ProvisionResources,
  PruneReport,
  RuntimeAdapter,
  RuntimeHandle,
} from './runtime-adapter.ts';
export {
  ContainerSpecRuntimeAdapter,
  InMemoryContainerEngineDriver,
  ServerlessRuntimeAdapter,
  createRuntimeAdapterFromEnv,
  withTimeout,
} from './runtime-adapter.ts';
export {
  DEFAULT_DOCKER_API_VERSION,
  DEFAULT_DOCKER_SOCKET,
  DEFAULT_ISOLATED_NETWORK,
  DockerEngineDriver,
  assertSafeContainerSpec,
  buildDockerCreatePayload,
  resolveDockerTransport,
  type DockerCreateContainerPayload,
  type DockerEngineDriverOptions,
  type DockerInspectSummary,
} from './docker-driver.ts';
export { InstanceReaper } from './reaper.ts';
export { QuotaQueueManager } from './quota.ts';
export { getExpiredPageHeaders, renderExpiredInstancePage } from './expired-page.ts';

export interface ContainerResources extends ProvisionResources {}

export interface RawLabResourcesInput {
  cpus?: number;
  cpu?: string | number;
  memoryMb?: number;
  memory?: string | number;
  pidsLimit?: number;
  tmpfsSizeMb?: number;
  buildTimeoutMs?: number;
  dockerCmdTimeoutMs?: number;
  image?: string;
  runtime?: ContainerRuntimeClass;
  egressAllowlist?: readonly string[];
  sidecars?: readonly SidecarSpecInput[];
}

export interface LabInstance {
  id: string;
  uid: string;
  labId: string;
  state: InstanceLifecycleState;
  url?: string;
  origin?: string;
  slug?: string;
  accessToken?: string;
  env: Record<string, string>;
  resources: ContainerResources;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  extensions: number;
  resetCount: number;
  error?: string;
  replacedInstanceId?: string;
  handle?: RuntimeHandle;
}

export interface OrchestratorAlert {
  code: 'high_failure_rate' | 'queue_depth_high';
  severity: 'warn' | 'critical';
  message: string;
  value: number;
  threshold: number;
}

export interface OrchestratorMetrics {
  mode: 'serverless' | 'container';
  maintenance: boolean;
  running: number;
  starting: number;
  queued: number;
  maxConcurrent: number;
  maxQueue: number;
  totalCreated: number;
  totalRunningPeak: number;
  totalFailed: number;
  totalExpired: number;
  totalStopped: number;
  failureRate: number;
  avgProvisionMs: number;
  avgWaitMs: number;
  alerts: OrchestratorAlert[];
}

export interface OrchestratorOpts {
  maxConcurrent: number;
  maxPerUser: number;
  evictOldestOnUserLimit: boolean;
  maxQueue: number;
  defaultTtlMs: number;
  extensionMs: number;
  maxExtensions: number;
  maxTotalTtlMs: number;
  avgDurationMs: number;
  agingThresholdMs: number;
  staleQueueMs: number;
  reaperIntervalMs: number;
  failureRateAlertThreshold: number;
  queueDepthAlertThreshold: number;
  portalOrigin: string;
  labDomain: string;
  portalInternalUrl?: string;
  internalApiKey: string;
  previousInternalApiKeys?: readonly string[];
  accessSigningKey?: string;
  stateFilePath?: string;
  adapter?: RuntimeAdapter;
  readyCheck?: (inst: LabInstance) => Promise<boolean>;
  notifyPortal?: (payload: InstanceStateRequest) => Promise<void>;
  quietLogs?: boolean;
}

const DEFAULT_OPTS: OrchestratorOpts = {
  maxConcurrent: 20,
  maxPerUser: 1,
  evictOldestOnUserLimit: true,
  maxQueue: 50,
  defaultTtlMs: 30 * 60_000,
  extensionMs: 15 * 60_000,
  maxExtensions: 3,
  maxTotalTtlMs: INTERNAL_HTTP_POLICY.maxInstanceExtendMinutes * 60_000, // 120 minutes hard cap
  avgDurationMs: 120_000,
  agingThresholdMs: 90_000,
  staleQueueMs: 120_000,
  reaperIntervalMs: 15_000,
  failureRateAlertThreshold: 0.2,
  queueDepthAlertThreshold: 10,
  portalOrigin: 'https://portal.try2at.local',
  labDomain: 'labs.try2at.local',
  internalApiKey: '',
};

/** Valid lifecycle state transitions (`ORC-*`). */
export const ALLOWED_STATE_TRANSITIONS: Readonly<
  Record<InstanceLifecycleState, readonly InstanceLifecycleState[]>
> = {
  queued: ['starting', 'stopped', 'expired', 'error'],
  starting: ['running', 'stopping', 'error', 'expired'],
  running: ['stopping', 'expired', 'error'],
  stopping: ['stopped', 'expired', 'error'],
  stopped: [],
  expired: [],
  error: ['stopping', 'stopped'],
};

export function canTransitionState(
  from: InstanceLifecycleState,
  to: InstanceLifecycleState,
): boolean {
  if (from === to) return true;
  return ALLOWED_STATE_TRANSITIONS[from].includes(to);
}

export class OrchestratorError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
  ) {
    super(message);
    this.name = 'OrchestratorError';
  }
}

function parseCpuValue(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed.endsWith('m')) {
      const millis = Number(trimmed.slice(0, -1));
      if (Number.isFinite(millis) && millis > 0) return millis / 1000;
    }
    const n = Number(trimmed);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return undefined;
}

function parseMemoryMbValue(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const m = /^(\d+(?:\.\d+)?)\s*(ki|mi|gi|k|m|g)?b?$/i.exec(raw.trim());
    if (!m) return undefined;
    const val = Number(m[1]);
    const unit = (m[2] ?? 'm').toLowerCase();
    if (unit === 'g' || unit === 'gi') return Math.round(val * 1024);
    if (unit === 'k' || unit === 'ki') return Math.max(1, Math.round(val / 1024));
    return Math.round(val);
  }
  return undefined;
}

/** `ORC-011`: Parse container resource declarations from `lab.yaml` or API input with safe bounds. */
export function parseResourceSpec(raw?: RawLabResourcesInput): ContainerResources {
  const cpuVal = parseCpuValue(raw?.cpus ?? raw?.cpu);
  const memVal = parseMemoryMbValue(raw?.memoryMb ?? raw?.memory);
  return {
    cpus: cpuVal ? Math.min(Math.max(cpuVal, 0.1), 2) : 0.5,
    memoryMb: memVal ? Math.min(Math.max(memVal, 64), 1024) : 256,
    pidsLimit:
      typeof raw?.pidsLimit === 'number' && raw.pidsLimit >= 32
        ? Math.min(raw.pidsLimit, 256)
        : 100,
    tmpfsSizeMb:
      typeof raw?.tmpfsSizeMb === 'number' && raw.tmpfsSizeMb >= 16
        ? Math.min(raw.tmpfsSizeMb, 128)
        : 64,
    buildTimeoutMs:
      typeof raw?.buildTimeoutMs === 'number' && raw.buildTimeoutMs > 0
        ? Math.min(raw.buildTimeoutMs, 180_000)
        : 60_000,
    dockerCmdTimeoutMs:
      typeof raw?.dockerCmdTimeoutMs === 'number' && raw.dockerCmdTimeoutMs > 0
        ? Math.min(raw.dockerCmdTimeoutMs, 60_000)
        : 15_000,
    ...(raw?.image ? { image: raw.image } : {}),
    ...(raw?.runtime ? { runtime: raw.runtime } : {}),
    ...(raw?.egressAllowlist ? { egressAllowlist: [...raw.egressAllowlist] } : {}),
    ...(raw?.sidecars ? { sidecars: [...raw.sidecars] } : {}),
  };
}

/** `ORC-008`: Structured JSON logger with automatic flag & secret redaction (`FLG-024`). */
export function logStructured(
  level: 'info' | 'warn' | 'error',
  event: string,
  data: Record<string, unknown> = {},
  opts: { quiet?: boolean; redactValues?: readonly (string | undefined)[] } = {},
): void {
  if (opts.quiet) return;
  const serialized = redactSecrets(
    JSON.stringify({ ts: new Date().toISOString(), level, event, ...data }),
    opts.redactValues,
  );
  if (level === 'error') console.error(serialized);
  else console.log(serialized);
}

interface PersistedOrchestratorState {
  version: 1;
  savedAt: number;
  maintenance: boolean;
  seq: number;
  instances: LabInstance[];
  queue: QueueEntry[];
}

export interface LaunchInput {
  uid: string;
  labId: string;
  flag?: string;
  labSecret?: string;
  resources?: RawLabResourcesInput;
  ttlMs?: number;
}

export type LaunchResult =
  | { state: 'running'; instance: LabInstance; reused: boolean; replacedInstanceId?: string }
  | { state: 'queued'; position: number; estimatedWaitMs: number; queueLength: number };

const ACTIVE_STATES = new Set<InstanceLifecycleState>(['starting', 'running']);

export class Orchestrator {
  private readonly opts: OrchestratorOpts;
  private readonly adapter: RuntimeAdapter;
  private readonly quota: QuotaQueueManager;
  private readonly reaper: InstanceReaper;
  private readonly accessSigningKey: string;
  private readonly instances = new Map<string, LabInstance>();
  private seq = 0;
  private maintenance = false;

  // Metrics counters (`ORC-045`..`ORC-047`)
  private totalCreated = 0;
  private totalFailed = 0;
  private totalExpired = 0;
  private totalStopped = 0;
  private totalRunningPeak = 0;
  private provisionDurationsMs: number[] = [];

  constructor(opts: Partial<OrchestratorOpts> = {}) {
    this.opts = { ...DEFAULT_OPTS, ...opts };
    this.adapter = opts.adapter ?? new ServerlessRuntimeAdapter();
    this.accessSigningKey =
      opts.accessSigningKey ??
      (opts.internalApiKey ? `inst:${opts.internalApiKey}` : randomBytes(32).toString('hex'));

    this.quota = new QuotaQueueManager({
      maxConcurrent: this.opts.maxConcurrent,
      maxPerUser: this.opts.maxPerUser,
      maxQueue: this.opts.maxQueue,
      defaultAvgDurationMs: this.opts.avgDurationMs,
      agingThresholdMs: this.opts.agingThresholdMs,
      staleQueueMs: this.opts.staleQueueMs,
    });

    this.reaper = new InstanceReaper(this, { intervalMs: this.opts.reaperIntervalMs });
    if (this.opts.stateFilePath) {
      this.loadPersistedState();
    }
  }

  get runtimeMode(): 'serverless' | 'container' {
    return this.adapter.mode;
  }

  get runtimeAdapter(): RuntimeAdapter {
    return this.adapter;
  }

  get isMaintenanceMode(): boolean {
    return this.maintenance;
  }

  /** `ORC-048`: Toggle maintenance mode (stops accepting new launches, keeps running instances intact). */
  setMaintenanceMode(enabled: boolean): boolean {
    this.maintenance = enabled;
    this.persistState();
    logStructured(
      'warn',
      'orchestrator_maintenance_toggled',
      { enabled, activeInstances: this.listRunning().length },
      { quiet: this.opts.quietLogs },
    );
    return this.maintenance;
  }

  startReaper(): void {
    this.reaper.start();
  }

  stopReaper(): void {
    this.reaper.stop();
  }

  async shutdown(): Promise<void> {
    this.reaper.stop();
    this.persistState();
    if (this.adapter.close) {
      await this.adapter.close();
    }
  }

  /** `ORC-007`: Atomically persist current instance table & queue to disk so restarts lose zero state. */
  private persistState(): void {
    if (!this.opts.stateFilePath) return;
    try {
      const dir = dirname(this.opts.stateFilePath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      const snapshot: PersistedOrchestratorState = {
        version: 1,
        savedAt: Date.now(),
        maintenance: this.maintenance,
        seq: this.seq,
        instances: [...this.instances.values()],
        queue: this.quota.list(),
      };
      const tmp = `${this.opts.stateFilePath}.tmp.${process.pid}`;
      writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf8');
      renameSync(tmp, this.opts.stateFilePath);
    } catch (err) {
      logStructured(
        'error',
        'state_persist_failed',
        { error: err instanceof Error ? err.message : String(err) },
        { quiet: this.opts.quietLogs },
      );
    }
  }

  /** `ORC-007` / `ORC-056`: Restore persisted instance state on startup. */
  private loadPersistedState(): void {
    if (!this.opts.stateFilePath || !existsSync(this.opts.stateFilePath)) return;
    try {
      const raw = JSON.parse(
        readFileSync(this.opts.stateFilePath, 'utf8'),
      ) as PersistedOrchestratorState;
      if (raw.version !== 1 || !Array.isArray(raw.instances)) return;
      this.maintenance = Boolean(raw.maintenance);
      this.seq = typeof raw.seq === 'number' ? raw.seq : 0;
      this.instances.clear();
      for (const inst of raw.instances) {
        this.instances.set(inst.id, inst);
      }
      if (Array.isArray(raw.queue)) {
        this.quota.restore(raw.queue);
      }
      logStructured(
        'info',
        'state_restored',
        { instances: this.instances.size, queued: this.quota.size() },
        { quiet: this.opts.quietLogs },
      );
    } catch (err) {
      logStructured(
        'error',
        'state_restore_failed',
        { error: err instanceof Error ? err.message : String(err) },
        { quiet: this.opts.quietLogs },
      );
    }
  }

  /** Enforce strict state machine transitions. */
  private transition(inst: LabInstance, next: InstanceLifecycleState, errorMessage?: string): void {
    if (!canTransitionState(inst.state, next)) {
      throw new OrchestratorError(
        409,
        `Invalid lifecycle transition for ${inst.id}: ${inst.state} -> ${next}`,
        'invalid_transition',
      );
    }
    inst.state = next;
    inst.updatedAt = Date.now();
    if (errorMessage !== undefined) inst.error = errorMessage;
    this.persistState();
  }

  /** `ORC-028`: Emit signed state webhook to Portal `/api/internal/instance-state`. */
  private async notifyPortalState(inst: LabInstance): Promise<void> {
    const rawPayload: InstanceStateRequest = {
      instanceId: inst.id,
      uid: inst.uid,
      labId: inst.labId,
      state: inst.state,
      ...(inst.url ? { url: inst.url } : {}),
      ...(inst.expiresAt ? { expiresAt: inst.expiresAt } : {}),
      ...(inst.error ? { errorMessage: inst.error.slice(0, 300) } : {}),
      ts: Date.now(),
    };
    const parsed = InstanceStateRequestSchema.safeParse(rawPayload);
    if (!parsed.success) return;

    if (this.opts.notifyPortal) {
      await this.opts.notifyPortal(parsed.data).catch((err) => {
        logStructured(
          'warn',
          'portal_webhook_failed',
          { instanceId: inst.id, error: err instanceof Error ? err.message : String(err) },
          { quiet: this.opts.quietLogs },
        );
      });
      return;
    }

    if (!this.opts.portalInternalUrl || !this.opts.internalApiKey) return;

    const endpoint = `${this.opts.portalInternalUrl.replace(/\/$/, '')}/api/internal/instance-state`;
    const attempts = INTERNAL_HTTP_POLICY.maxRetries + 1;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), INTERNAL_HTTP_POLICY.defaultTimeoutMs);
        try {
          const resp = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              [INTERNAL_KEY_HEADER]: this.opts.internalApiKey,
              [INTERNAL_SERVICE_HEADER]: 'orchestrator',
            },
            body: JSON.stringify(parsed.data),
            signal: controller.signal,
          });
          if (resp.ok) return;
          if (resp.status >= 400 && resp.status < 500) return; // non-retryable client error
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // retry with bounded backoff
      }
      if (attempt < attempts) {
        await new Promise((r) =>
          setTimeout(
            r,
            Math.min(
              INTERNAL_HTTP_POLICY.baseBackoffMs * attempt,
              INTERNAL_HTTP_POLICY.maxBackoffMs,
            ),
          ),
        );
      }
    }
  }

  /** `ORC-044`: List currently active (`starting` | `running`) instances. */
  listRunning(): LabInstance[] {
    return [...this.instances.values()].filter((i) => ACTIVE_STATES.has(i.state));
  }

  /** List all known instances (active + terminal). */
  listAll(): LabInstance[] {
    return [...this.instances.values()];
  }

  /** Get a single instance by ID. */
  getInstance(instanceId: string): LabInstance | null {
    return this.instances.get(instanceId) ?? null;
  }

  /** Look up a learner's active instance for a specific lab (`ORC-028` / idempotency). */
  getUserInstance(uid: string, labId: string): LabInstance | null {
    for (const inst of this.instances.values()) {
      if (inst.uid === uid && inst.labId === labId && ACTIVE_STATES.has(inst.state)) {
        return inst;
      }
    }
    return null;
  }

  /** List all active instances belonging to a learner (`ORC-035`). */
  listUserActiveInstances(uid: string): LabInstance[] {
    return [...this.instances.values()]
      .filter((i) => i.uid === uid && ACTIVE_STATES.has(i.state))
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  /** `ORC-043`: Verify whether a caller's token authorizes access to `instanceId`. */
  verifyInstanceAccess(
    instanceId: string,
    token: string | undefined,
    expectedUid?: string,
  ): boolean {
    const inst = this.instances.get(instanceId);
    if (!inst || inst.state !== 'running') return false;
    const res = verifyInstanceAccessToken(
      this.accessSigningKey,
      token,
      instanceId,
      expectedUid ?? inst.uid,
    );
    return res.ok;
  }

  /**
   * Idempotent instance creation (`POST /instances`, `ORC-010`..`ORC-018`, `ORC-029`..`ORC-037`).
   * - If `(uid, labId)` already has a running/starting instance -> returns it idempotently (`reused: true`).
   * - If maintenance mode is active -> throws `503 maintenance_mode` (`ORC-048`).
   * - Enforces per-user concurrency limit (`ORC-035`): either evicts the oldest active instance
   *   (with `replacedInstanceId`) or rejects with `409 user_concurrency_limit`.
   * - Enforces global pool capacity (`ORC-029`): enqueues into fair FIFO queue with aging (`ORC-030`..`ORC-037`).
   */
  async launch(input: LaunchInput): Promise<LaunchResult> {
    if (!input.uid?.trim() || !input.labId?.trim()) {
      throw new OrchestratorError(400, 'uid and labId are required.', 'invalid_request');
    }

    // Idempotent check: return existing active instance for the same (uid, labId)
    const existing = this.getUserInstance(input.uid, input.labId);
    if (existing && existing.state === 'running') {
      return { state: 'running', instance: existing, reused: true };
    }

    if (this.maintenance) {
      throw new OrchestratorError(
        503,
        'Orchestrator is in maintenance mode; new lab launches are temporarily paused.',
        'maintenance_mode',
      );
    }

    // Per-user concurrency enforcement (`ORC-035`, `ORC-059`)
    let replacedInstanceId: string | undefined;
    const userActive = this.listUserActiveInstances(input.uid).filter(
      (i) => i.labId !== input.labId,
    );
    if (userActive.length >= this.opts.maxPerUser) {
      if (!this.opts.evictOldestOnUserLimit) {
        throw new OrchestratorError(
          409,
          `Per-user concurrency limit reached (max ${this.opts.maxPerUser} active instance(s)). Stop your current lab first.`,
          'user_concurrency_limit',
        );
      }
      const oldest = userActive[0];
      replacedInstanceId = oldest.id;
      await this.stopInstance(oldest.id, { promoteQueue: false, reason: 'replaced_by_new_lab' });
    }

    // Global pool capacity check (`ORC-029`..`ORC-037`)
    const activeCount = this.listRunning().length;
    if (activeCount >= this.opts.maxConcurrent) {
      const queued = this.quota.enqueue({
        uid: input.uid,
        labId: input.labId,
        flag: input.flag,
        labSecret: input.labSecret,
        resources: input.resources as Record<string, unknown> | undefined,
      });
      if (!queued) {
        throw new OrchestratorError(
          503,
          'Lab instance queue is currently full. Please retry shortly.',
          'queue_full',
        );
      }
      this.persistState();
      logStructured(
        'info',
        'instance_queued',
        { uid: input.uid, labId: input.labId, position: queued.position },
        { quiet: this.opts.quietLogs },
      );
      return {
        state: 'queued',
        position: queued.position,
        estimatedWaitMs: queued.estimatedWaitMs,
        queueLength: queued.queueLength,
      };
    }

    const inst = await this.provisionInstance(input, replacedInstanceId);
    return {
      state: 'running',
      instance: inst,
      reused: false,
      ...(replacedInstanceId ? { replacedInstanceId } : {}),
    };
  }

  private async provisionInstance(
    input: LaunchInput,
    replacedInstanceId?: string,
  ): Promise<LabInstance> {
    const startedAt = Date.now();
    const id = `inst_${++this.seq}_${randomBytes(4).toString('hex')}`;
    const resources = parseResourceSpec(input.resources);
    const ttlMs = Math.min(
      Math.max(input.ttlMs ?? this.opts.defaultTtlMs, 60_000),
      this.opts.maxTotalTtlMs,
    );

    // Strictly enforce Invariant 8 closed env allowlist (NEVER MASTER_SECRET or INTERNAL_API_KEY)
    const safeEnv = assertStrictLabEnv({
      NODE_ENV: 'production',
      PORT: '4100',
      LAB_ID: input.labId,
      ...(input.labSecret ? { LAB_SECRET: input.labSecret } : {}),
      ...(input.flag ? { FLAG: input.flag } : {}),
    });

    const inst: LabInstance = {
      id,
      uid: input.uid,
      labId: input.labId,
      state: 'starting',
      env: safeEnv,
      resources,
      createdAt: startedAt,
      updatedAt: startedAt,
      expiresAt: startedAt + ttlMs,
      extensions: 0,
      resetCount: 0,
      ...(replacedInstanceId ? { replacedInstanceId } : {}),
    };

    this.instances.set(id, inst);
    this.totalCreated += 1;
    this.persistState();
    await this.notifyPortalState(inst);

    let handle: RuntimeHandle | undefined;
    try {
      handle = await this.adapter.provision({
        instanceId: id,
        uid: input.uid,
        labId: input.labId,
        flag: input.flag,
        labSecret: input.labSecret,
        resources,
        portalOrigin: this.opts.portalOrigin,
        labDomain: this.opts.labDomain,
        accessSigningKey: this.accessSigningKey,
        ttlSec: Math.ceil(this.opts.maxTotalTtlMs / 1000),
      });

      inst.handle = handle;
      inst.url = handle.url;
      inst.origin = handle.origin;
      inst.slug = handle.slug;
      inst.accessToken = handle.accessToken;

      const ready = this.opts.readyCheck
        ? await this.opts.readyCheck(inst)
        : await this.adapter.checkReady(handle, resources.buildTimeoutMs);

      if (!ready) {
        throw new Error('Container did not pass readiness check within build timeout');
      }

      this.transition(inst, 'running');
      const provisionMs = Math.max(1, Date.now() - startedAt);
      this.provisionDurationsMs.push(provisionMs);
      if (this.provisionDurationsMs.length > 100) this.provisionDurationsMs.shift();
      this.totalRunningPeak = Math.max(this.totalRunningPeak, this.listRunning().length);

      logStructured(
        'info',
        'instance_running',
        {
          instanceId: inst.id,
          uid: inst.uid,
          labId: inst.labId,
          mode: this.adapter.mode,
          origin: inst.origin,
          provisionMs,
        },
        { quiet: this.opts.quietLogs, redactValues: [input.flag, input.labSecret] },
      );

      await this.notifyPortalState(inst);
      return inst;
    } catch (err) {
      this.totalFailed += 1;
      const errMsg = err instanceof Error ? err.message : 'Failed to start lab instance';

      // ORC-017 / ORC-057 / ORC-058: Clean up any partially created runtime handle immediately
      if (handle) {
        await this.adapter.destroy(handle).catch(() => undefined);
      }

      this.transition(inst, 'error', errMsg);
      logStructured(
        'error',
        'instance_start_failed',
        { instanceId: inst.id, uid: inst.uid, labId: inst.labId, error: errMsg },
        { quiet: this.opts.quietLogs, redactValues: [input.flag, input.labSecret] },
      );
      await this.notifyPortalState(inst);

      throw new OrchestratorError(
        502,
        `Failed to start lab environment: ${errMsg}`,
        'container_failed',
      );
    }
  }

  /** `ORC-021` / `ORC-022`: Extend an active instance TTL with hard extension count & total TTL cap. */
  extend(instanceId: string, extraMs?: number): LabInstance {
    const inst = this.instances.get(instanceId);
    if (!inst || inst.state !== 'running') {
      throw new OrchestratorError(404, 'Active running instance not found.', 'not_found');
    }
    if (inst.extensions >= this.opts.maxExtensions) {
      throw new OrchestratorError(
        400,
        `Maximum extension count reached (${this.opts.maxExtensions}).`,
        'extension_limit',
      );
    }

    const maxAllowedExpiresAt = inst.createdAt + this.opts.maxTotalTtlMs;
    if (inst.expiresAt >= maxAllowedExpiresAt) {
      throw new OrchestratorError(
        400,
        `Instance has reached the maximum total TTL cap (${Math.round(this.opts.maxTotalTtlMs / 60_000)} minutes).`,
        'ttl_cap_reached',
      );
    }

    const delta =
      typeof extraMs === 'number' && extraMs > 0
        ? Math.min(extraMs, this.opts.extensionMs)
        : this.opts.extensionMs;
    inst.expiresAt = Math.min(inst.expiresAt + delta, maxAllowedExpiresAt);
    inst.extensions += 1;
    inst.updatedAt = Date.now();
    this.persistState();

    logStructured(
      'info',
      'instance_extended',
      {
        instanceId: inst.id,
        uid: inst.uid,
        labId: inst.labId,
        extensions: inst.extensions,
        expiresAt: inst.expiresAt,
      },
      { quiet: this.opts.quietLogs },
    );
    return inst;
  }

  /** Reset a running instance to a fresh state while keeping its URL & TTL. */
  async resetInstance(instanceId: string): Promise<LabInstance> {
    const inst = this.instances.get(instanceId);
    if (!inst || inst.state !== 'running' || !inst.handle) {
      throw new OrchestratorError(404, 'Active running instance not found.', 'not_found');
    }
    await this.adapter.reset(inst.handle);
    inst.resetCount += 1;
    inst.updatedAt = Date.now();
    this.persistState();

    logStructured(
      'info',
      'instance_reset',
      { instanceId: inst.id, uid: inst.uid, labId: inst.labId, resetCount: inst.resetCount },
      { quiet: this.opts.quietLogs },
    );
    return inst;
  }

  /**
   * `ORC-023` / `ORC-041`: Stop & destroy a single instance, reclaim container/network/volume/route,
   * notify Portal, and promote the next learner waiting in queue (`ORC-033`).
   */
  async stopInstance(
    instanceId: string,
    opts: { promoteQueue?: boolean; terminalState?: 'stopped' | 'expired'; reason?: string } = {},
  ): Promise<LabInstance> {
    const inst = this.instances.get(instanceId);
    if (!inst) {
      throw new OrchestratorError(404, 'Instance not found.', 'not_found');
    }
    const targetTerminal = opts.terminalState ?? 'stopped';

    if (inst.state === 'stopped' || inst.state === 'expired') {
      return inst;
    }

    if (canTransitionState(inst.state, 'stopping')) {
      this.transition(inst, 'stopping');
      await this.notifyPortalState(inst);
    }

    if (inst.handle) {
      await this.adapter.destroy(inst.handle).catch((err) => {
        logStructured(
          'warn',
          'adapter_destroy_error',
          { instanceId: inst.id, error: err instanceof Error ? err.message : String(err) },
          { quiet: this.opts.quietLogs },
        );
      });
    }

    this.transition(inst, targetTerminal);
    if (targetTerminal === 'expired') this.totalExpired += 1;
    else this.totalStopped += 1;

    const lifetimeMs = Math.max(1_000, Date.now() - inst.createdAt);
    this.quota.recordDurationSample(lifetimeMs);

    logStructured(
      'info',
      targetTerminal === 'expired' ? 'instance_expired' : 'instance_stopped',
      {
        instanceId: inst.id,
        uid: inst.uid,
        labId: inst.labId,
        reason: opts.reason ?? targetTerminal,
      },
      { quiet: this.opts.quietLogs },
    );

    await this.notifyPortalState(inst);

    if (opts.promoteQueue !== false) {
      await this.promoteNextFromQueue();
    }

    return inst;
  }

  /** `ORC-033`: Automatically launch waiting learners from queue when capacity frees up. */
  async promoteNextFromQueue(): Promise<LabInstance[]> {
    const promoted: LabInstance[] = [];
    if (this.maintenance) return promoted;

    while (this.listRunning().length < this.opts.maxConcurrent) {
      const next = this.quota.dequeueNext();
      if (!next) break;
      try {
        const inst = await this.provisionInstance({
          uid: next.uid,
          labId: next.labId,
          flag: next.flag,
          labSecret: next.labSecret,
          resources: next.resources as RawLabResourcesInput | undefined,
        });
        promoted.push(inst);
      } catch {
        // Error already logged & reported to portal; proceed to next queued learner
      }
    }
    this.persistState();
    return promoted;
  }

  /** `ORC-034`: Remove learner from queue when they close the tab or cancel. */
  leaveQueue(uid: string, labId?: string): boolean {
    const removed = this.quota.leave(uid, labId);
    if (removed) this.persistState();
    return removed;
  }

  /** `ORC-031`: Query a queued learner's position & wait estimate. */
  getQueuePosition(
    uid: string,
    labId: string,
  ): { position: number; estimatedWaitMs: number } | null {
    return this.quota.getPosition(uid, labId);
  }

  /** `ORC-049`: Emergency admin kill switch — stop ALL active instances & clear queue immediately. */
  async stopAll(reason = 'emergency_stop_all'): Promise<{
    stoppedCount: number;
    clearedQueueCount: number;
  }> {
    const clearedQueueCount = this.quota.clear();
    const active = this.listRunning();
    await Promise.all(
      active.map((inst) =>
        this.stopInstance(inst.id, { promoteQueue: false, terminalState: 'stopped', reason }),
      ),
    );
    logStructured(
      'warn',
      'orchestrator_stop_all',
      { stoppedCount: active.length, clearedQueueCount, reason },
      { quiet: this.opts.quietLogs },
    );
    return { stoppedCount: active.length, clearedQueueCount };
  }

  /**
   * `ORC-020` / `ORC-024`..`ORC-027` / `ORC-055`: Sweep expired or timed-out instances,
   * reclaim runtime resources, prune orphans, and promote queued learners.
   */
  async sweepExpired(now = Date.now()): Promise<ReaperSweepStats> {
    this.quota.pruneStale(now);

    const toExpire: LabInstance[] = [];
    for (const inst of this.instances.values()) {
      if (inst.state === 'running' && inst.expiresAt <= now) {
        toExpire.push(inst);
      } else if (
        inst.state === 'starting' &&
        now - inst.createdAt > inst.resources.buildTimeoutMs
      ) {
        toExpire.push(inst);
      }
    }

    for (const inst of toExpire) {
      await this.stopInstance(inst.id, {
        promoteQueue: false,
        terminalState: 'expired',
        reason: 'ttl_expired',
      });
    }

    const promoted = await this.promoteNextFromQueue();
    const pruneReport = await this.reconcileOrphans();

    const prunedOrphans =
      pruneReport.removedContainers + pruneReport.removedNetworks + pruneReport.removedVolumes;

    return {
      sweptAt: now,
      expiredCount: toExpire.length,
      promotedCount: promoted.length,
      prunedOrphans,
    };
  }

  /** `ORC-024`..`ORC-027` / `ORC-056`: Prune orphaned runtime containers/networks/volumes/images not in active state. */
  async reconcileOrphans(): Promise<PruneReport> {
    const activeIds = new Set(this.listRunning().map((i) => i.id));
    const report = await this.adapter.pruneOrphans(activeIds);
    if (
      report.removedContainers > 0 ||
      report.removedNetworks > 0 ||
      report.removedVolumes > 0 ||
      report.prunedUnusedImages > 0
    ) {
      logStructured('info', 'orphans_pruned', { ...report }, { quiet: this.opts.quietLogs });
    }
    return report;
  }

  /** Backward-compatible helper alias for `sweepExpired`. */
  async cleanupOrphans(now = Date.now()): Promise<number> {
    const res = await this.sweepExpired(now);
    return res.expiredCount + res.prunedOrphans;
  }

  /** `ORC-045`..`ORC-047`: Export operational metrics & active threshold alerts. */
  getMetrics(): OrchestratorMetrics {
    const active = this.listRunning();
    const running = active.filter((i) => i.state === 'running').length;
    const starting = active.filter((i) => i.state === 'starting').length;
    const queued = this.quota.size();
    const failureRate =
      this.totalCreated > 0 ? Number((this.totalFailed / this.totalCreated).toFixed(4)) : 0;
    const avgProvisionMs =
      this.provisionDurationsMs.length > 0
        ? Math.round(
            this.provisionDurationsMs.reduce((a, b) => a + b, 0) / this.provisionDurationsMs.length,
          )
        : 0;
    const avgWaitMs = queued > 0 ? this.quota.estimateWaitMs(queued) : 0;

    const alerts: OrchestratorAlert[] = [];
    if (this.totalCreated >= 5 && failureRate > this.opts.failureRateAlertThreshold) {
      alerts.push({
        code: 'high_failure_rate',
        severity: 'critical',
        message: `Instance launch failure rate (${(failureRate * 100).toFixed(1)}%) exceeded threshold (${(this.opts.failureRateAlertThreshold * 100).toFixed(1)}%).`,
        value: failureRate,
        threshold: this.opts.failureRateAlertThreshold,
      });
    }
    if (queued > this.opts.queueDepthAlertThreshold) {
      alerts.push({
        code: 'queue_depth_high',
        severity: 'warn',
        message: `Lab launch queue depth (${queued}) exceeded threshold (${this.opts.queueDepthAlertThreshold}).`,
        value: queued,
        threshold: this.opts.queueDepthAlertThreshold,
      });
    }

    return {
      mode: this.adapter.mode,
      maintenance: this.maintenance,
      running,
      starting,
      queued,
      maxConcurrent: this.opts.maxConcurrent,
      maxQueue: this.opts.maxQueue,
      totalCreated: this.totalCreated,
      totalRunningPeak: this.totalRunningPeak,
      totalFailed: this.totalFailed,
      totalExpired: this.totalExpired,
      totalStopped: this.totalStopped,
      failureRate,
      avgProvisionMs,
      avgWaitMs,
      alerts,
    };
  }
}

export interface OrchestratorAppOptions {
  internalApiKey: string;
  previousInternalApiKeys?: readonly string[];
  portalOrigin?: string;
}

/**
 * Timing-safe `X-Internal-Key` authentication middleware (`ORC-004`).
 * Rejects missing or mismatched keys with `401 Unauthorized`.
 */
export function requireOrchestratorKey(opts: OrchestratorAppOptions): express.RequestHandler {
  const validKeys = [opts.internalApiKey, ...(opts.previousInternalApiKeys ?? [])].filter(Boolean);
  return (req, res, next) => {
    if (validKeys.length === 0) {
      return void res.status(503).json({
        error: 'Orchestrator internal authentication key is not configured.',
        code: 'internal_key_unconfigured',
      });
    }
    const provided = req.header(INTERNAL_KEY_HEADER) ?? '';
    let matched = false;
    for (const key of validKeys) {
      if (safeEqual(provided, key)) matched = true;
    }
    if (!matched) {
      return void res.status(401).json({
        error: 'Missing or invalid X-Internal-Key header.',
        code: 'unauthorized',
      });
    }
    next();
  };
}

/** Build the Express HTTP server for the Lab Instance Orchestrator (`ORC-001`..`ORC-049`). */
export function createOrchestratorApp(
  orc: Orchestrator,
  opts: OrchestratorAppOptions,
): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  const portalOrigin = opts.portalOrigin ?? 'https://portal.try2at.local';

  // Public health check (`ORC-001`) — intentionally unauthenticated for load balancers/probes
  app.get('/healthz', (_req, res) => {
    const m = orc.getMetrics();
    res.status(200).json({
      ok: true,
      service: 'orchestrator',
      mode: m.mode,
      maintenance: m.maintenance,
      running: m.running,
      queued: m.queued,
    });
  });

  // Public clean expired-instance landing page (`ORC-042`)
  app.get('/expired', (req, res) => {
    const html = renderExpiredInstancePage({
      portalUrl: portalOrigin,
      labId: typeof req.query.labId === 'string' ? req.query.labId : undefined,
      instanceId: typeof req.query.instanceId === 'string' ? req.query.instanceId : undefined,
      reason:
        req.query.reason === 'stopped' || req.query.reason === 'maintenance'
          ? req.query.reason
          : 'expired',
    });
    res.set(getExpiredPageHeaders()).status(410).send(html);
  });

  app.get('/instances/:id/expired', (req, res) => {
    const inst = orc.getInstance(String(req.params.id));
    const html = renderExpiredInstancePage({
      portalUrl: portalOrigin,
      labId: inst?.labId,
      instanceId: String(req.params.id),
      reason: inst?.state === 'stopped' ? 'stopped' : 'expired',
    });
    res.set(getExpiredPageHeaders()).status(410).send(html);
  });

  // Everything below requires timing-safe X-Internal-Key authentication (`ORC-004`)
  const auth = requireOrchestratorKey(opts);
  app.use(auth);

  const handleError = (err: unknown, res: express.Response) => {
    if (err instanceof OrchestratorError) {
      return void res.status(err.status).json({ error: err.message, code: err.code });
    }
    return void res
      .status(500)
      .json({ error: 'Internal orchestrator error.', code: 'internal_error' });
  };

  // `ORC-045`..`ORC-047`: Operational metrics & threshold alerts
  app.get('/metrics', (_req, res) => {
    res.json(orc.getMetrics());
  });

  // `ORC-048`: Maintenance mode inspection & toggle
  app.get('/maintenance', (_req, res) => {
    res.json({ enabled: orc.isMaintenanceMode });
  });
  app.post('/maintenance', (req, res) => {
    const enabled = Boolean((req.body as { enabled?: unknown } | undefined)?.enabled);
    res.json({ enabled: orc.setMaintenanceMode(enabled) });
  });

  // `ORC-044`: List active (or all) instances
  app.get('/instances', (req, res) => {
    const all = req.query.all === '1' || req.query.all === 'true';
    res.json({ instances: all ? orc.listAll() : orc.listRunning() });
  });

  // `ORC-049`: Emergency kill switch — MUST be registered before `/instances/:id`
  app.post('/instances/stop-all', async (req, res) => {
    try {
      const reason =
        typeof (req.body as { reason?: unknown } | undefined)?.reason === 'string'
          ? String((req.body as { reason: string }).reason).slice(0, 120)
          : 'emergency_stop_all';
      const result = await orc.stopAll(reason);
      res.json({ ok: true, ...result });
    } catch (err) {
      handleError(err, res);
    }
  });

  // Idempotent create handler (`POST /instances` + backward-compatible `POST /instances/launch`)
  const handleCreate: express.RequestHandler = async (req, res) => {
    try {
      const body = (req.body ?? {}) as LaunchInput;
      if (!body.uid || !body.labId) {
        return void res.status(400).json({
          error: 'Missing required fields: uid and labId.',
          code: 'invalid_request',
        });
      }
      const out = await orc.launch(body);
      if (out.state === 'queued') {
        return void res.status(202).json(out);
      }
      res.status(out.reused ? 200 : 201).json(out);
    } catch (err) {
      handleError(err, res);
    }
  };
  app.post('/instances', handleCreate);
  app.post('/instances/launch', handleCreate);

  // Get single instance details
  app.get('/instances/:id', (req, res) => {
    const inst = orc.getInstance(String(req.params.id));
    if (!inst) {
      return void res.status(404).json({ error: 'Instance not found.', code: 'not_found' });
    }
    res.json({ instance: inst });
  });

  // `ORC-021` / `ORC-022`: Extend instance TTL with hard cap
  app.post('/instances/:id/extend', (req, res) => {
    try {
      const extraMs = (req.body as { extraMs?: number } | undefined)?.extraMs;
      const inst = orc.extend(String(req.params.id), extraMs);
      res.json({ instance: inst });
    } catch (err) {
      handleError(err, res);
    }
  });

  // Reset instance state
  app.post('/instances/:id/reset', async (req, res) => {
    try {
      const inst = await orc.resetInstance(String(req.params.id));
      res.json({ instance: inst });
    } catch (err) {
      handleError(err, res);
    }
  });

  // `ORC-023` / `ORC-041`: Destroy instance & promote next queued learner
  app.delete('/instances/:id', async (req, res) => {
    try {
      const inst = await orc.stopInstance(String(req.params.id));
      res.json({ ok: true, instance: inst });
    } catch (err) {
      handleError(err, res);
    }
  });

  // `ORC-034`: Leave launch queue
  app.delete('/queue', (req, res) => {
    const uid = String(req.query.uid ?? '');
    const labId =
      typeof req.query.labId === 'string' && req.query.labId ? req.query.labId : undefined;
    res.json({ removed: orc.leaveQueue(uid, labId) });
  });

  return app;
}
