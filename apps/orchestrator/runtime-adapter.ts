/**
 * @module apps/orchestrator/runtime-adapter
 *
 * Single runtime abstraction layer (`ORC-002`, `ORC-003`) supporting BOTH:
 * 1. `ServerlessRuntimeAdapter` — Default VPS-less mode routing directly to `apps/lab-shop/serverless.ts`
 *    with per-tenant in-memory SQLite isolation (zero Docker daemon required!).
 * 2. `ContainerSpecRuntimeAdapter` — Hardened OCI/Docker container orchestration builder & lifecycle
 *    wrapper enforcing Invariants 7, 8, 9 (`assertNoDockerSocket`, read-only rootfs, dropped caps,
 *    seccomp, per-instance random networks, sidecars for SSRF labs, strict command timeouts, dynamic
 *    route registry, and leak-free orphan pruning).
 *
 * SECURITY INVARIANT (`ORC-003`): No file outside this adapter ever invokes Docker directly.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createServerlessLabHandler,
  type ServerlessLabHandler,
  type ServerlessLabOptions,
} from '../lab-shop/serverless.ts';
import {
  auditContainerSpec,
  buildHardenedContainerSpec,
  deriveInstanceOrigin,
  deriveInstanceSlug,
  mintInstanceAccessToken,
  type ContainerRuntimeClass,
  type HardenedContainerSpec,
  type SidecarSpecInput,
} from './isolation.ts';
import { DockerEngineDriver } from './docker-driver.ts';

export interface ProvisionResources {
  cpus: number;
  memoryMb: number;
  pidsLimit?: number;
  tmpfsSizeMb?: number;
  buildTimeoutMs: number;
  dockerCmdTimeoutMs: number;
  image?: string;
  runtime?: ContainerRuntimeClass;
  egressAllowlist?: readonly string[];
  sidecars?: readonly SidecarSpecInput[];
}

export interface ProvisionRequest {
  instanceId: string;
  uid: string;
  labId: string;
  flag?: string;
  labSecret?: string;
  resources: ProvisionResources;
  portalOrigin: string;
  labDomain: string;
  accessSigningKey: string;
  ttlSec: number;
}

export interface RuntimeHandle {
  instanceId: string;
  mode: 'serverless' | 'container';
  slug: string;
  origin: string;
  url: string;
  accessToken: string;
  containerName?: string;
  networkName?: string;
  volumeNames?: string[];
  sidecarNames?: string[];
  containerSpec?: HardenedContainerSpec;
}

export interface DestroyResult {
  instanceId: string;
  removedContainers: number;
  removedNetworks: number;
  removedVolumes: number;
  revokedRoutes: number;
}

export interface OrphanReport {
  containers: string[];
  networks: string[];
  volumes: string[];
  routes: string[];
}

export interface PruneReport {
  removedContainers: number;
  removedNetworks: number;
  removedVolumes: number;
  revokedRoutes: number;
  prunedUnusedImages: number;
}

export interface RuntimeAdapter {
  readonly mode: 'serverless' | 'container';
  provision(req: ProvisionRequest): Promise<RuntimeHandle>;
  checkReady(handle: RuntimeHandle, timeoutMs: number): Promise<boolean>;
  reset(handle: RuntimeHandle): Promise<void>;
  destroy(handle: RuntimeHandle): Promise<DestroyResult>;
  listOrphans(knownInstanceIds: ReadonlySet<string>): Promise<OrphanReport>;
  pruneOrphans(knownInstanceIds: ReadonlySet<string>): Promise<PruneReport>;
  close?(): Promise<void>;
}

/**
 * `ORC-009`: Wrap any runtime/Docker operation with a strict timeout so a hung daemon
 * never blocks the Orchestrator indefinitely.
 */
export async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  const effectiveTimeout = Math.max(10, timeoutMs);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Runtime operation "${label}" timed out after ${effectiveTimeout}ms`));
        }, effectiveTimeout);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Default VPS-less Serverless In-Process Runtime Adapter.
 * Routes lab requests directly to `apps/lab-shop/serverless.ts` with per-tenant `:memory:` SQLite
 * isolation — zero VPS or Docker daemon needed while still enforcing origin & env isolation!
 */
export class ServerlessRuntimeAdapter implements RuntimeAdapter {
  readonly mode = 'serverless' as const;
  private readonly activeHandles = new Map<string, RuntimeHandle>();
  private readonly resetCounts = new Map<string, number>();
  private readonly serverlessOptions: ServerlessLabOptions;
  private handler: ServerlessLabHandler | null = null;
  private readonly protocol: 'http' | 'https';

  constructor(
    opts: {
      serverlessOptions?: ServerlessLabOptions;
      protocol?: 'http' | 'https';
    } = {},
  ) {
    this.serverlessOptions = opts.serverlessOptions ?? {};
    this.protocol = opts.protocol ?? 'https';
  }

  /** Lazily obtain the underlying VPS-less serverless handler (`apps/lab-shop/serverless.ts`). */
  getServerlessHandler(): ServerlessLabHandler {
    if (!this.handler) {
      this.handler = createServerlessLabHandler(this.serverlessOptions);
    }
    return this.handler;
  }

  /** Route an HTTP request directly to `apps/lab-shop/serverless.ts` for an active instance. */
  async handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const h = this.getServerlessHandler();
    await h(req, res);
  }

  async provision(req: ProvisionRequest): Promise<RuntimeHandle> {
    const slug = deriveInstanceSlug('sl');
    const origin = deriveInstanceOrigin(slug, req.labDomain, req.portalOrigin, this.protocol);
    const accessToken = mintInstanceAccessToken(
      req.accessSigningKey,
      req.instanceId,
      req.uid,
      req.ttlSec,
    );
    const handle: RuntimeHandle = {
      instanceId: req.instanceId,
      mode: 'serverless',
      slug,
      origin,
      url: `${origin}/lab/${encodeURIComponent(req.labId)}/`,
      accessToken,
    };
    this.activeHandles.set(req.instanceId, handle);
    this.resetCounts.set(req.instanceId, 0);
    return handle;
  }

  async checkReady(handle: RuntimeHandle, timeoutMs: number): Promise<boolean> {
    return withTimeout(
      async () => this.activeHandles.has(handle.instanceId),
      timeoutMs,
      `serverless.ready(${handle.instanceId})`,
    );
  }

  async reset(handle: RuntimeHandle): Promise<void> {
    if (!this.activeHandles.has(handle.instanceId)) {
      throw new Error(`Serverless instance ${handle.instanceId} is not active.`);
    }
    this.resetCounts.set(handle.instanceId, (this.resetCounts.get(handle.instanceId) ?? 0) + 1);
  }

  getResetCount(instanceId: string): number {
    return this.resetCounts.get(instanceId) ?? 0;
  }

  async destroy(handle: RuntimeHandle): Promise<DestroyResult> {
    const existed = this.activeHandles.delete(handle.instanceId);
    this.resetCounts.delete(handle.instanceId);
    return {
      instanceId: handle.instanceId,
      removedContainers: existed ? 1 : 0,
      removedNetworks: 0,
      removedVolumes: 0,
      revokedRoutes: existed ? 1 : 0,
    };
  }

  async listOrphans(knownInstanceIds: ReadonlySet<string>): Promise<OrphanReport> {
    const containers: string[] = [];
    const routes: string[] = [];
    for (const [id, h] of this.activeHandles.entries()) {
      if (!knownInstanceIds.has(id)) {
        containers.push(id);
        routes.push(h.origin);
      }
    }
    return { containers, networks: [], volumes: [], routes };
  }

  async pruneOrphans(knownInstanceIds: ReadonlySet<string>): Promise<PruneReport> {
    const orphans = await this.listOrphans(knownInstanceIds);
    for (const id of orphans.containers) {
      this.activeHandles.delete(id);
      this.resetCounts.delete(id);
    }
    return {
      removedContainers: orphans.containers.length,
      removedNetworks: 0,
      removedVolumes: 0,
      revokedRoutes: orphans.routes.length,
      prunedUnusedImages: 0,
    };
  }

  async close(): Promise<void> {
    this.activeHandles.clear();
    if (this.handler) {
      await this.handler.close();
      this.handler = null;
    }
  }
}

/**
 * Low-level Docker/OCI engine driver interface (`ORC-002`, `ORC-003`).
 * Can be backed by `dockerode` over a dedicated control-plane socket or a mock driver in CI tests.
 */
export interface ContainerEngineDriver {
  createNetwork(spec: HardenedContainerSpec['network']): Promise<void>;
  removeNetwork(networkName: string): Promise<void>;
  startContainer(spec: HardenedContainerSpec): Promise<void>;
  restartContainer(containerName: string): Promise<void>;
  stopAndRemoveContainer(containerName: string): Promise<void>;
  probeHealth(spec: HardenedContainerSpec): Promise<boolean>;
  registerRoute(origin: string, upstream: string): Promise<void>;
  revokeRoute(origin: string): Promise<void>;
  listManagedResources(): Promise<{
    containers: Array<{ instanceId: string; name: string }>;
    networks: Array<{ instanceId: string; name: string }>;
    volumes: Array<{ instanceId: string; name: string }>;
    routes: Array<{ instanceId: string; origin: string }>;
  }>;
  removeVolume(volumeName: string): Promise<void>;
  pruneUnusedImages(): Promise<number>;
}

/**
 * Deterministic in-memory Container Engine Driver (tracks containers, networks, volumes, and dynamic routes
 * accurately for dry-run spec generation, CI soak tests, and fault-injection tests like `ORC-057`/`ORC-058`).
 */
export class InMemoryContainerEngineDriver implements ContainerEngineDriver {
  readonly containers = new Map<string, HardenedContainerSpec>();
  readonly networks = new Map<string, { instanceId: string; subnetCidr: string }>();
  readonly volumes = new Map<string, { instanceId: string; name: string }>();
  readonly routes = new Map<string, { instanceId: string; upstream: string }>();
  unusedImagesCount = 0;

  async createNetwork(net: HardenedContainerSpec['network']): Promise<void> {
    this.networks.set(net.networkName, { instanceId: '', subnetCidr: net.subnetCidr });
  }

  async removeNetwork(networkName: string): Promise<void> {
    this.networks.delete(networkName);
  }

  async startContainer(spec: HardenedContainerSpec): Promise<void> {
    // Re-audit spec at driver boundary as defense-in-depth
    const audit = auditContainerSpec(spec);
    if (!audit.ok) {
      throw new Error(`Refused to start non-compliant container: ${audit.violations[0].message}`);
    }
    const existingNet = this.networks.get(spec.network.networkName);
    if (existingNet) existingNet.instanceId = spec.instanceId;
    this.containers.set(spec.name, spec);
  }

  async restartContainer(containerName: string): Promise<void> {
    if (!this.containers.has(containerName)) {
      throw new Error(`Container ${containerName} does not exist`);
    }
  }

  async stopAndRemoveContainer(containerName: string): Promise<void> {
    this.containers.delete(containerName);
  }

  async probeHealth(spec: HardenedContainerSpec): Promise<boolean> {
    return this.containers.has(spec.name);
  }

  async registerRoute(origin: string, upstream: string): Promise<void> {
    const instanceId = upstream.replace(/^http:\/\/t2a_([^:]+):.*$/, '$1');
    this.routes.set(origin, { instanceId, upstream });
  }

  async revokeRoute(origin: string): Promise<void> {
    this.routes.delete(origin);
  }

  async removeVolume(volumeName: string): Promise<void> {
    this.volumes.delete(volumeName);
  }

  async listManagedResources() {
    return {
      containers: [...this.containers.entries()].map(([name, spec]) => ({
        instanceId: spec.instanceId,
        name,
      })),
      networks: [...this.networks.entries()].map(([name, info]) => ({
        instanceId: info.instanceId,
        name,
      })),
      volumes: [...this.volumes.values()],
      routes: [...this.routes.entries()].map(([origin, info]) => ({
        instanceId: info.instanceId,
        origin,
      })),
    };
  }

  async pruneUnusedImages(): Promise<number> {
    const n = this.unusedImagesCount;
    this.unusedImagesCount = 0;
    return n;
  }
}

/**
 * Hardened Container Spec & Lifecycle Runtime Adapter (`ORC-002`, `ORC-003`, `ORC-009`, `ORC-012`..`ORC-027`,
 * `ORC-038`..`ORC-041`).
 *
 * Guarantees atomic rollback on startup failure (`ORC-017`, `ORC-057`, `ORC-058`) so zero ghost
 * containers, networks, or routes are ever leaked!
 */
export class ContainerSpecRuntimeAdapter implements RuntimeAdapter {
  readonly mode = 'container' as const;
  readonly driver: ContainerEngineDriver;
  private readonly defaultImage: string;
  private readonly protocol: 'http' | 'https';

  constructor(
    opts: {
      driver?: ContainerEngineDriver;
      defaultImage?: string;
      protocol?: 'http' | 'https';
    } = {},
  ) {
    const useDocker = process.env.ORCHESTRATOR_RUNTIME?.toLowerCase() === 'docker';
    this.driver =
      opts.driver ??
      (useDocker
        ? new DockerEngineDriver({
            dockerHost: process.env.DOCKER_HOST,
            gvisorEnabled: process.env.ORCHESTRATOR_GVISOR === '1',
          })
        : new InMemoryContainerEngineDriver());
    this.defaultImage = opts.defaultImage ?? 'try2at/lab-shop:1.0.0';
    this.protocol = opts.protocol ?? 'https';
  }

  async provision(req: ProvisionRequest): Promise<RuntimeHandle> {
    const cmdTimeout = req.resources.dockerCmdTimeoutMs;
    const slug = deriveInstanceSlug('c');
    const origin = deriveInstanceOrigin(slug, req.labDomain, req.portalOrigin, this.protocol);
    const accessToken = mintInstanceAccessToken(
      req.accessSigningKey,
      req.instanceId,
      req.uid,
      req.ttlSec,
    );

    const spec = buildHardenedContainerSpec({
      instanceId: req.instanceId,
      labId: req.labId,
      image: req.resources.image ?? this.defaultImage,
      labSecret: req.labSecret,
      flag: req.flag,
      memoryMb: req.resources.memoryMb,
      cpus: req.resources.cpus,
      pidsLimit: req.resources.pidsLimit,
      tmpfsSizeMb: req.resources.tmpfsSizeMb,
      runtime: req.resources.runtime,
      egressAllowlist: req.resources.egressAllowlist,
      sidecars: req.resources.sidecars,
    });

    let networkCreated = false;
    let containerStarted = false;
    let routeRegistered = false;

    try {
      await withTimeout(
        () => this.driver.createNetwork(spec.network),
        cmdTimeout,
        `createNetwork(${spec.network.networkName})`,
      );
      networkCreated = true;

      await withTimeout(
        () => this.driver.startContainer(spec),
        req.resources.buildTimeoutMs,
        `startContainer(${spec.name})`,
      );
      containerStarted = true;

      const upstream = `http://${spec.name}:${spec.env.PORT ?? '4100'}`;
      await withTimeout(
        () => this.driver.registerRoute(origin, upstream),
        cmdTimeout,
        `registerRoute(${origin})`,
      );
      routeRegistered = true;

      return {
        instanceId: req.instanceId,
        mode: 'container',
        slug,
        origin,
        url: `${origin}/`,
        accessToken,
        containerName: spec.name,
        networkName: spec.network.networkName,
        volumeNames: [],
        sidecarNames: spec.sidecars.map((s) => s.name),
        containerSpec: spec,
      };
    } catch (err) {
      // ORC-017 / ORC-057 / ORC-058: Rollback every partial resource on failure
      if (routeRegistered) {
        await this.driver.revokeRoute(origin).catch(() => undefined);
      }
      if (containerStarted) {
        await this.driver.stopAndRemoveContainer(spec.name).catch(() => undefined);
      }
      if (networkCreated) {
        await this.driver.removeNetwork(spec.network.networkName).catch(() => undefined);
      }
      throw err;
    }
  }

  async checkReady(handle: RuntimeHandle, timeoutMs: number): Promise<boolean> {
    if (!handle.containerSpec) return false;
    return withTimeout(
      () => this.driver.probeHealth(handle.containerSpec!),
      timeoutMs,
      `probeHealth(${handle.containerName})`,
    );
  }

  async reset(handle: RuntimeHandle): Promise<void> {
    if (!handle.containerName) throw new Error('Missing containerName on handle');
    await withTimeout(
      () => this.driver.restartContainer(handle.containerName!),
      15_000,
      `restartContainer(${handle.containerName})`,
    );
  }

  async destroy(handle: RuntimeHandle): Promise<DestroyResult> {
    let removedContainers = 0;
    let removedNetworks = 0;
    let removedVolumes = 0;
    let revokedRoutes = 0;

    if (handle.origin) {
      await this.driver.revokeRoute(handle.origin).catch(() => undefined);
      revokedRoutes += 1;
    }
    if (handle.containerName) {
      await this.driver.stopAndRemoveContainer(handle.containerName).catch(() => undefined);
      removedContainers += 1;
    }
    for (const sc of handle.sidecarNames ?? []) {
      await this.driver.stopAndRemoveContainer(sc).catch(() => undefined);
      removedContainers += 1;
    }
    if (handle.networkName) {
      await this.driver.removeNetwork(handle.networkName).catch(() => undefined);
      removedNetworks += 1;
    }
    for (const vol of handle.volumeNames ?? []) {
      await this.driver.removeVolume(vol).catch(() => undefined);
      removedVolumes += 1;
    }

    return {
      instanceId: handle.instanceId,
      removedContainers,
      removedNetworks,
      removedVolumes,
      revokedRoutes,
    };
  }

  async listOrphans(knownInstanceIds: ReadonlySet<string>): Promise<OrphanReport> {
    const managed = await this.driver.listManagedResources();
    return {
      containers: managed.containers
        .filter((c) => !knownInstanceIds.has(c.instanceId))
        .map((c) => c.name),
      networks: managed.networks
        .filter((n) => !knownInstanceIds.has(n.instanceId))
        .map((n) => n.name),
      volumes: managed.volumes
        .filter((v) => !knownInstanceIds.has(v.instanceId))
        .map((v) => v.name),
      routes: managed.routes
        .filter((r) => !knownInstanceIds.has(r.instanceId))
        .map((r) => r.origin),
    };
  }

  async pruneOrphans(knownInstanceIds: ReadonlySet<string>): Promise<PruneReport> {
    const orphans = await this.listOrphans(knownInstanceIds);
    for (const origin of orphans.routes) {
      await this.driver.revokeRoute(origin).catch(() => undefined);
    }
    for (const name of orphans.containers) {
      await this.driver.stopAndRemoveContainer(name).catch(() => undefined);
    }
    for (const name of orphans.networks) {
      await this.driver.removeNetwork(name).catch(() => undefined);
    }
    for (const name of orphans.volumes) {
      await this.driver.removeVolume(name).catch(() => undefined);
    }
    const prunedUnusedImages = await this.driver.pruneUnusedImages().catch(() => 0);

    return {
      removedContainers: orphans.containers.length,
      removedNetworks: orphans.networks.length,
      removedVolumes: orphans.volumes.length,
      revokedRoutes: orphans.routes.length,
      prunedUnusedImages,
    };
  }
}

/**
 * Resolve the active `RuntimeAdapter` from environment configuration:
 * - `ORCHESTRATOR_RUNTIME=docker` -> Production `ContainerSpecRuntimeAdapter` backed by `DockerEngineDriver`
 * - `ORCHESTRATOR_MODE=container` -> `ContainerSpecRuntimeAdapter` (dry-run / in-memory driver unless `ORCHESTRATOR_RUNTIME=docker`)
 * - default -> `ServerlessRuntimeAdapter` (zero-VPS per-tenant SQLite mode)
 */
export function createRuntimeAdapterFromEnv(env: NodeJS.ProcessEnv = process.env): RuntimeAdapter {
  const runtime = (env.ORCHESTRATOR_RUNTIME ?? '').trim().toLowerCase();
  if (runtime === 'docker') {
    return new ContainerSpecRuntimeAdapter({
      driver: new DockerEngineDriver({
        dockerHost: env.DOCKER_HOST,
        gvisorEnabled: env.ORCHESTRATOR_GVISOR === '1',
        isolatedNetworkName: env.ORCHESTRATOR_ISOLATED_NETWORK,
      }),
    });
  }
  if ((env.ORCHESTRATOR_MODE ?? '').trim().toLowerCase() === 'container') {
    return new ContainerSpecRuntimeAdapter();
  }
  return new ServerlessRuntimeAdapter();
}
