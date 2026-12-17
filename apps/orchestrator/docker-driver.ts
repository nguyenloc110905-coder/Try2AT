/**
 * @module apps/orchestrator/docker-driver
 *
 * Production zero-dependency Docker/OCI Engine API driver (`ContainerEngineDriver`)
 * communicating directly over Unix socket (`/var/run/docker.sock`) or TCP (`DOCKER_HOST`)
 * via Node's native `node:http` module.
 *
 * Security invariants enforced on EVERY container creation (`assertSafeContainerSpec`):
 * - `ReadonlyRootfs: true`
 * - `CapDrop: ['ALL']` and `CapAdd: []`
 * - `SecurityOpt: ['no-new-privileges:true', ...]`
 * - `Runtime: 'runsc'` when gVisor is enabled
 * - Explicit `PidsLimit`, `Memory`, `MemorySwap`, and `NanoCpus` caps
 * - Isolated internal network (`try2at_lab_isolated` or per-instance internal network)
 * - ZERO `docker.sock` bind mounts and ZERO host bind mounts (`Binds: []`)
 * - Strict closed environment allowlist (NEVER `MASTER_SECRET` or `INTERNAL_API_KEY`)
 */
import http from 'node:http';
import {
  assertNoDockerSocket,
  assertNoHostMounts,
  assertStrictLabEnv,
  auditContainerSpec,
  IsolationViolationError,
  type HardenedContainerSpec,
} from './isolation.ts';
import type { ContainerEngineDriver } from './runtime-adapter.ts';

export const DEFAULT_ISOLATED_NETWORK = 'try2at_lab_isolated';
export const DEFAULT_DOCKER_SOCKET = '/var/run/docker.sock';
export const DEFAULT_DOCKER_API_VERSION = 'v1.44';

export interface DockerEngineDriverOptions {
  /** Optional `DOCKER_HOST` (`tcp://host:port`, `http://host:port`, or `unix:///path/to/docker.sock`). */
  dockerHost?: string;
  /** Unix socket path used when `dockerHost` is not a TCP URL (defaults to `/var/run/docker.sock`). */
  socketPath?: string;
  /** Docker Engine API version prefix (defaults to `v1.44`). */
  apiVersion?: string;
  /** Per-request HTTP timeout in milliseconds (defaults to `15000`). */
  timeoutMs?: number;
  /** Enforce gVisor (`Runtime: 'runsc'`) on all created containers. */
  gvisorEnabled?: boolean;
  /** Default isolated network name (`try2at_lab_isolated`) when overriding per-instance networks. */
  isolatedNetworkName?: string;
  /** Force every container onto `isolatedNetworkName` instead of per-instance network names. */
  forceSharedIsolatedNetwork?: boolean;
}

export interface DockerCreateContainerPayload {
  Image: string;
  User: string;
  Env: string[];
  Labels: Record<string, string>;
  HostConfig: {
    Runtime?: 'runsc';
    ReadonlyRootfs: true;
    CapDrop: ['ALL'];
    CapAdd: [];
    SecurityOpt: string[];
    PidsLimit: number;
    Memory: number;
    MemorySwap: number;
    NanoCpus: number;
    Ulimits: Array<{ Name: string; Soft: number; Hard: number }>;
    Tmpfs: Record<string, string>;
    Binds: [];
    NetworkMode: string;
    AutoRemove: false;
  };
  NetworkingConfig: {
    EndpointsConfig: Record<string, Record<string, unknown>>;
  };
}

export interface DockerInspectSummary {
  id: string;
  name: string;
  running: boolean;
  status: string;
  raw: Record<string, unknown>;
}

/**
 * Defense-in-depth validator run before every Docker Engine API container creation.
 * Guarantees Invariants 7 & 8: zero `docker.sock`, zero host binds, read-only rootfs,
 * dropped capabilities, no-new-privileges, bounded resources, and strict env allowlist.
 */
export function assertSafeContainerSpec(spec: HardenedContainerSpec): void {
  assertNoDockerSocket(spec);
  assertNoHostMounts(spec);
  assertStrictLabEnv(spec.env);
  const audit = auditContainerSpec(spec);
  if (!audit.ok) {
    const first = audit.violations[0];
    throw new IsolationViolationError(first.code, first.invariant, first.message);
  }
}

/**
 * Translate a validated `HardenedContainerSpec` into a hardened Docker Engine API
 * `POST /containers/create` request payload.
 */
export function buildDockerCreatePayload(
  spec: HardenedContainerSpec,
  opts: {
    gvisorEnabled?: boolean;
    isolatedNetworkName?: string;
    forceSharedIsolatedNetwork?: boolean;
  } = {},
): DockerCreateContainerPayload {
  assertSafeContainerSpec(spec);

  const useGvisor = Boolean(opts.gvisorEnabled || spec.runtime === 'gvisor');
  const networkMode = opts.forceSharedIsolatedNetwork
    ? (opts.isolatedNetworkName ?? DEFAULT_ISOLATED_NETWORK)
    : spec.network.networkName || opts.isolatedNetworkName || DEFAULT_ISOLATED_NETWORK;

  const tmpfs: Record<string, string> = {};
  for (const mount of spec.tmpfsMounts) {
    const mountOpts = [...mount.options, `size=${mount.sizeMb}m`].join(',');
    tmpfs[mount.target] = mountOpts;
  }

  const securityOpt = ['no-new-privileges:true'];
  if (spec.seccompProfile && spec.seccompProfile !== 'unconfined') {
    securityOpt.push(`seccomp=${spec.seccompProfile}`);
  }

  const payload: DockerCreateContainerPayload = {
    Image: spec.image,
    User: spec.user,
    Env: Object.entries(spec.env).map(([k, v]) => `${k}=${v}`),
    Labels: {
      ...spec.labels,
      'try2at.managed': 'true',
      'try2at.instance_id': spec.instanceId,
      'try2at.lab_id': spec.labId,
      'try2at.runtime': useGvisor ? 'gvisor' : spec.runtime,
    },
    HostConfig: {
      ...(useGvisor ? { Runtime: 'runsc' as const } : {}),
      ReadonlyRootfs: true,
      CapDrop: ['ALL'],
      CapAdd: [],
      SecurityOpt: securityOpt,
      PidsLimit: spec.pidsLimit,
      Memory: spec.memoryMb * 1024 * 1024,
      MemorySwap: spec.memorySwapMb * 1024 * 1024,
      NanoCpus: spec.nanoCpus,
      Ulimits: [
        {
          Name: 'nofile',
          Soft: spec.ulimits.nofile.soft,
          Hard: spec.ulimits.nofile.hard,
        },
      ],
      Tmpfs: tmpfs,
      Binds: [],
      NetworkMode: networkMode,
      AutoRemove: false,
    },
    NetworkingConfig: {
      EndpointsConfig: {
        [networkMode]: {},
      },
    },
  };

  // Final serialized check guarantees zero docker.sock references ever cross the wire
  assertNoDockerSocket(JSON.stringify(payload));
  return payload;
}

interface DockerTransportConfig {
  mode: 'unix' | 'tcp';
  socketPath?: string;
  hostname?: string;
  port?: number;
}

export function resolveDockerTransport(
  dockerHost?: string,
  socketPath = DEFAULT_DOCKER_SOCKET,
): DockerTransportConfig {
  const raw = (dockerHost ?? '').trim();
  if (!raw) {
    return { mode: 'unix', socketPath };
  }
  if (raw.startsWith('unix://')) {
    return { mode: 'unix', socketPath: raw.slice('unix://'.length) || socketPath };
  }
  const normalized = raw.startsWith('tcp://') ? `http://${raw.slice('tcp://'.length)}` : raw;
  if (normalized.startsWith('http://')) {
    const parsed = new URL(normalized);
    return {
      mode: 'tcp',
      hostname: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 2375,
    };
  }
  // Treat plain filesystem paths as Unix socket paths
  return { mode: 'unix', socketPath: raw };
}

interface DockerHttpResponse {
  status: number;
  bodyText: string;
  json: unknown;
}

/**
 * Zero-dependency production Docker Engine HTTP driver (`ContainerEngineDriver`).
 */
export class DockerEngineDriver implements ContainerEngineDriver {
  readonly transport: DockerTransportConfig;
  private readonly apiVersion: string;
  private readonly timeoutMs: number;
  private readonly gvisorEnabled: boolean;
  private readonly isolatedNetworkName: string;
  private readonly forceSharedIsolatedNetwork: boolean;
  private readonly routes = new Map<string, { instanceId: string; upstream: string }>();

  constructor(opts: DockerEngineDriverOptions = {}) {
    this.transport = resolveDockerTransport(
      opts.dockerHost ?? process.env.DOCKER_HOST,
      opts.socketPath ?? DEFAULT_DOCKER_SOCKET,
    );
    this.apiVersion = (opts.apiVersion ?? DEFAULT_DOCKER_API_VERSION).replace(/^\/+|\/+$/g, '');
    this.timeoutMs = Math.max(500, opts.timeoutMs ?? 15_000);
    this.gvisorEnabled = opts.gvisorEnabled ?? process.env.ORCHESTRATOR_GVISOR === '1';
    this.isolatedNetworkName =
      opts.isolatedNetworkName ??
      process.env.ORCHESTRATOR_ISOLATED_NETWORK ??
      DEFAULT_ISOLATED_NETWORK;
    this.forceSharedIsolatedNetwork = Boolean(opts.forceSharedIsolatedNetwork);
  }

  private request(
    method: 'GET' | 'POST' | 'DELETE',
    apiPath: string,
    body?: unknown,
  ): Promise<DockerHttpResponse> {
    const fullPath = `/${this.apiVersion}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    const headers: Record<string, string | number> = {
      Accept: 'application/json',
    };
    if (payload !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload, 'utf8');
    }

    const reqOpts: http.RequestOptions =
      this.transport.mode === 'tcp'
        ? {
            hostname: this.transport.hostname,
            port: this.transport.port,
            path: fullPath,
            method,
            headers,
            timeout: this.timeoutMs,
          }
        : {
            socketPath: this.transport.socketPath,
            path: fullPath,
            method,
            headers,
            timeout: this.timeoutMs,
          };

    return new Promise<DockerHttpResponse>((resolve, reject) => {
      const req = http.request(reqOpts, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        });
        res.on('end', () => {
          const bodyText = Buffer.concat(chunks).toString('utf8');
          let json: unknown = null;
          if (bodyText.trim()) {
            try {
              json = JSON.parse(bodyText);
            } catch {
              json = null;
            }
          }
          resolve({ status: res.statusCode ?? 0, bodyText, json });
        });
      });

      req.on('timeout', () => {
        req.destroy(new Error(`Docker Engine request timed out (${method} ${fullPath})`));
      });
      req.on('error', (err) => reject(err));

      if (payload !== undefined) {
        req.write(payload);
      }
      req.end();
    });
  }

  private assertOk(res: DockerHttpResponse, label: string, allowedStatuses: number[] = []): void {
    if ((res.status >= 200 && res.status < 300) || allowedStatuses.includes(res.status)) {
      return;
    }
    const detail =
      res.json && typeof res.json === 'object' && 'message' in res.json
        ? String((res.json as { message?: unknown }).message)
        : res.bodyText.slice(0, 200);
    throw new Error(`Docker Engine ${label} failed (HTTP ${res.status}): ${detail}`);
  }

  /** Create a hardened lab container via `POST /containers/create`. */
  async createContainer(
    spec: HardenedContainerSpec,
  ): Promise<{ id: string; payload: DockerCreateContainerPayload }> {
    const payload = buildDockerCreatePayload(spec, {
      gvisorEnabled: this.gvisorEnabled,
      isolatedNetworkName: this.isolatedNetworkName,
      forceSharedIsolatedNetwork: this.forceSharedIsolatedNetwork,
    });
    const res = await this.request(
      'POST',
      `/containers/create?name=${encodeURIComponent(spec.name)}`,
      payload,
    );
    this.assertOk(res, `createContainer(${spec.name})`);
    const id =
      res.json && typeof res.json === 'object' && 'Id' in res.json
        ? String((res.json as { Id?: unknown }).Id ?? spec.name)
        : spec.name;
    return { id, payload };
  }

  /** Start an existing container by ID or name via `POST /containers/{id}/start`. */
  async startContainerById(containerIdOrName: string): Promise<void> {
    const res = await this.request(
      'POST',
      `/containers/${encodeURIComponent(containerIdOrName)}/start`,
    );
    this.assertOk(res, `startContainer(${containerIdOrName})`, [304]);
  }

  /** Stop a running container via `POST /containers/{id}/stop`. */
  async stopContainer(containerIdOrName: string, timeoutSec = 5): Promise<void> {
    const res = await this.request(
      'POST',
      `/containers/${encodeURIComponent(containerIdOrName)}/stop?t=${Math.max(0, Math.floor(timeoutSec))}`,
    );
    this.assertOk(res, `stopContainer(${containerIdOrName})`, [304, 404]);
  }

  /** Remove a container (and anonymous volumes) via `DELETE /containers/{id}`. */
  async removeContainer(containerIdOrName: string, force = true): Promise<void> {
    const res = await this.request(
      'DELETE',
      `/containers/${encodeURIComponent(containerIdOrName)}?force=${force ? 'true' : 'false'}&v=true`,
    );
    this.assertOk(res, `removeContainer(${containerIdOrName})`, [404]);
  }

  /** Inspect container runtime state via `GET /containers/{id}/json`. */
  async inspectContainer(containerIdOrName: string): Promise<DockerInspectSummary | null> {
    const res = await this.request(
      'GET',
      `/containers/${encodeURIComponent(containerIdOrName)}/json`,
    );
    if (res.status === 404) return null;
    this.assertOk(res, `inspectContainer(${containerIdOrName})`);
    const raw = (res.json && typeof res.json === 'object' ? res.json : {}) as Record<
      string,
      unknown
    >;
    const state = (raw.State && typeof raw.State === 'object' ? raw.State : {}) as Record<
      string,
      unknown
    >;
    return {
      id: typeof raw.Id === 'string' ? raw.Id : containerIdOrName,
      name: typeof raw.Name === 'string' ? raw.Name.replace(/^\//, '') : containerIdOrName,
      running: Boolean(state.Running),
      status: typeof state.Status === 'string' ? state.Status : 'unknown',
      raw,
    };
  }

  // --- ContainerEngineDriver implementation ---

  async createNetwork(spec: HardenedContainerSpec['network']): Promise<void> {
    const name = this.forceSharedIsolatedNetwork
      ? this.isolatedNetworkName
      : spec.networkName || this.isolatedNetworkName;
    const res = await this.request('POST', '/networks/create', {
      Name: name,
      Driver: 'bridge',
      Internal: true,
      EnableIPv6: false,
      CheckDuplicate: true,
      Options: {
        'com.docker.network.bridge.enable_icc': 'false',
      },
      Labels: {
        'try2at.managed': 'true',
      },
    });
    this.assertOk(res, `createNetwork(${name})`, [409]);
  }

  async removeNetwork(networkName: string): Promise<void> {
    if (this.forceSharedIsolatedNetwork && networkName === this.isolatedNetworkName) {
      return;
    }
    const res = await this.request('DELETE', `/networks/${encodeURIComponent(networkName)}`);
    this.assertOk(res, `removeNetwork(${networkName})`, [404]);
  }

  async startContainer(spec: HardenedContainerSpec): Promise<void> {
    const { id } = await this.createContainer(spec);
    await this.startContainerById(id);
  }

  async restartContainer(containerName: string): Promise<void> {
    const res = await this.request(
      'POST',
      `/containers/${encodeURIComponent(containerName)}/restart?t=5`,
    );
    this.assertOk(res, `restartContainer(${containerName})`);
  }

  async stopAndRemoveContainer(containerName: string): Promise<void> {
    await this.stopContainer(containerName, 5);
    await this.removeContainer(containerName, true);
  }

  async probeHealth(spec: HardenedContainerSpec): Promise<boolean> {
    const info = await this.inspectContainer(spec.name);
    return Boolean(info?.running);
  }

  async registerRoute(origin: string, upstream: string): Promise<void> {
    const instanceId = upstream.replace(/^http:\/\/t2a_([^:]+):.*$/, '$1');
    this.routes.set(origin, { instanceId, upstream });
  }

  async revokeRoute(origin: string): Promise<void> {
    this.routes.delete(origin);
  }

  async listManagedResources(): Promise<{
    containers: Array<{ instanceId: string; name: string }>;
    networks: Array<{ instanceId: string; name: string }>;
    volumes: Array<{ instanceId: string; name: string }>;
    routes: Array<{ instanceId: string; origin: string }>;
  }> {
    const filters = encodeURIComponent(JSON.stringify({ label: ['try2at.managed=true'] }));
    const [cRes, nRes] = await Promise.all([
      this.request('GET', `/containers/json?all=true&filters=${filters}`),
      this.request('GET', `/networks?filters=${filters}`),
    ]);
    this.assertOk(cRes, 'listManagedResources(containers)');
    this.assertOk(nRes, 'listManagedResources(networks)');

    const rawContainers = Array.isArray(cRes.json) ? cRes.json : [];
    const containers = rawContainers.map((item) => {
      const c = item as {
        Id?: unknown;
        Names?: unknown[];
        Labels?: Record<string, unknown>;
      };
      return {
        instanceId: String(c?.Labels?.['try2at.instance_id'] ?? ''),
        name: String(
          Array.isArray(c?.Names) && c.Names[0]
            ? String(c.Names[0]).replace(/^\//, '')
            : (c?.Id ?? ''),
        ),
      };
    });

    const rawNetworks = Array.isArray(nRes.json) ? nRes.json : [];
    const networks = rawNetworks
      .map((item) => item as { Name?: unknown; Labels?: Record<string, unknown> })
      .filter((n) => n?.Name !== this.isolatedNetworkName)
      .map((n) => ({
        instanceId: String(n?.Labels?.['try2at.instance_id'] ?? ''),
        name: String(n?.Name ?? ''),
      }));

    const routes = [...this.routes.entries()].map(([origin, info]) => ({
      instanceId: info.instanceId,
      origin,
    }));

    return { containers, networks, volumes: [], routes };
  }

  async removeVolume(volumeName: string): Promise<void> {
    const res = await this.request(
      'DELETE',
      `/volumes/${encodeURIComponent(volumeName)}?force=true`,
    );
    this.assertOk(res, `removeVolume(${volumeName})`, [404]);
  }

  async pruneUnusedImages(): Promise<number> {
    const filters = encodeURIComponent(JSON.stringify({ dangling: ['true'] }));
    const res = await this.request('POST', `/images/prune?filters=${filters}`);
    this.assertOk(res, 'pruneUnusedImages');
    const deleted =
      res.json &&
      typeof res.json === 'object' &&
      'ImagesDeleted' in res.json &&
      Array.isArray((res.json as { ImagesDeleted?: unknown }).ImagesDeleted)
        ? (res.json as { ImagesDeleted: unknown[] }).ImagesDeleted.length
        : 0;
    return deleted;
  }
}
