/**
 * @module apps/lab-shop/sandbox/virtual-net
 *
 * Pure in-process per-(labId, tenantId) Mock Microservice Router (ZERO real network sockets).
 * Dispatches synthetic internal service routes by `host + pathname`, captures callbacks
 * addressed to the tenant's own `/hook/<token>/*` path directly into the tenant's SQLite
 * `webhook_events` table, and cleanly blocks all unregistered external hosts with HTTP 502.
 */
import { derive, flagFor, safeEqual } from '../../../core/crypto.ts';
import { assertValidTenantId, type Db } from '../tenant.ts';

export interface MockHttpRequest {
  method?: string;
  url: string;
  headers?: Readonly<Record<string, string>>;
  body?: string;
}

export interface MockHttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface MockRouteContext {
  labId: string;
  tenantId: string;
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: string;
}

export type MockRouteHandler = (ctx: MockRouteContext) => MockHttpResponse;

export interface MockServiceRouterOptions {
  labId: string;
  tenantId: string;
  labSecret: string;
  /** Tenant-scoped SQLite handle for recording `/hook/<token>/*` webhook events. */
  db?: Db;
  /** Tenant's unique webhook token (e.g. from `tenants.webhookTokenFor(tenantId)`). */
  webhookToken?: string;
  /** Optional base path prefix (e.g. `/labs/ch01-orders-idor`) accepted ahead of `/hook/<token>`. */
  basePath?: string;
  /** Register built-in synthetic internal services (`inventory.internal`, `admin.internal`, `instance-meta.internal`). Defaults to `true`. */
  registerDefaults?: boolean;
}

export interface RecordedMockWebhook {
  tenantId: string;
  token: string;
  method: string;
  path: string;
  query: string;
  headersJson: string;
  body: string;
  createdAt: number;
}

const UNREACHABLE_BODY = 'Host unreachable in sandbox network';

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\/+$/, '');
}

function normalizePathname(pathname: string): string {
  const clean = pathname.trim() || '/';
  const rooted = clean.startsWith('/') ? clean : `/${clean}`;
  if (rooted.length > 1 && rooted.endsWith('/')) {
    return rooted.slice(0, -1);
  }
  return rooted;
}

function routeKey(host: string, pathname: string): string {
  return `${normalizeHost(host)}${normalizePathname(pathname)}`;
}

function normalizeHeaders(headers?: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  let count = 0;
  for (const [k, v] of Object.entries(headers)) {
    if (count >= 24) break;
    const key = k.trim().toLowerCase();
    if (!key) continue;
    out[key] = String(v).slice(0, 200);
    count++;
  }
  return out;
}

function summarizeHeadersForLog(headers: Record<string, string>): string {
  const redacted: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    redacted[k] = k === 'cookie' || k === 'authorization' ? '[redacted]' : v;
  }
  return JSON.stringify(redacted, null, 2);
}

function parseHookPath(
  pathname: string,
  basePath: string,
): { token: string; subPath: string } | null {
  let effective = pathname;
  if (basePath && effective.startsWith(`${basePath}/`)) {
    effective = effective.slice(basePath.length);
  }
  const match = /^\/hook\/([a-zA-Z0-9_-]{6,128})(\/.*)?$/.exec(effective);
  if (!match) return null;
  return {
    token: match[1].toLowerCase(),
    subPath: match[2] || '/',
  };
}

/**
 * Per-(labId, tenantId) in-process HTTP service simulator.
 * Zero real TCP/DNS/HTTP sockets are ever opened.
 */
export class MockServiceRouter {
  public readonly labId: string;
  public readonly tenantId: string;
  private readonly labSecret: string;
  private readonly db?: Db;
  private readonly webhookToken: string;
  private readonly basePath: string;
  private readonly routes = new Map<string, MockRouteHandler>();
  private readonly callbackHistory: RecordedMockWebhook[] = [];

  constructor(opts: MockServiceRouterOptions) {
    this.labId = opts.labId.trim();
    if (!this.labId) {
      throw new Error('MockServiceRouter requires a non-empty labId.');
    }
    this.tenantId = assertValidTenantId(opts.tenantId);
    this.labSecret = opts.labSecret;
    this.db = opts.db;
    this.webhookToken = (opts.webhookToken ?? '').trim().toLowerCase();
    this.basePath = (opts.basePath ?? '').replace(/\/+$/, '');

    if (opts.registerDefaults !== false) {
      this.registerDefaultServices();
    }
  }

  /** Register a synthetic in-memory route keyed by `host` and `pathname`. */
  registerRoute(host: string, pathname: string, handler: MockRouteHandler): void {
    this.routes.set(routeKey(host, pathname), handler);
  }

  /** Remove a previously registered synthetic route. */
  unregisterRoute(host: string, pathname: string): boolean {
    return this.routes.delete(routeKey(host, pathname));
  }

  /** List all registered synthetic `host + pathname` keys for this tenant. */
  listRoutes(): string[] {
    return [...this.routes.keys()].sort();
  }

  /** Return in-memory copies of recorded mock webhook callbacks for this tenant. */
  getRecordedWebhooks(): readonly RecordedMockWebhook[] {
    return this.callbackHistory.slice();
  }

  /** Reset custom routes back to default synthetic internal services and clear in-memory callback history. */
  reset(registerDefaults = true): void {
    this.routes.clear();
    this.callbackHistory.length = 0;
    if (registerDefaults) {
      this.registerDefaultServices();
    }
  }

  private registerDefaultServices(): void {
    this.registerRoute('inventory.internal', '/stock', ({ labId, tenantId, url }) => {
      const sku = url.searchParams.get('sku')?.trim() || 'ALL';
      return {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-sandbox-service': 'inventory.internal',
        },
        body: JSON.stringify({
          service: 'inventory.internal',
          labId,
          tenantId,
          sku,
          status: 'healthy',
          warehouses: [
            { region: 'sim-us-east', available: 128 },
            { region: 'sim-eu-west', available: 74 },
          ],
        }),
      };
    });

    this.registerRoute('admin.internal', '/diagnostics', ({ labId, tenantId }) => {
      return {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-sandbox-service': 'admin.internal',
        },
        body: JSON.stringify({
          service: 'admin.internal',
          labId,
          tenantId,
          role: 'internal-ops',
          diagnosticToken: flagFor(this.labSecret, tenantId),
        }),
      };
    });

    this.registerRoute('instance-meta.internal', '/v1/info', ({ labId, tenantId }) => {
      const instanceId = `sim-${derive(this.labSecret, 'sim-instance', labId, tenantId).slice(0, 12)}`;
      return {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-sandbox-service': 'instance-meta.internal',
        },
        body: JSON.stringify({
          service: 'instance-meta.internal',
          labId,
          tenantId,
          instanceId,
          region: 'sandbox-local-1',
          metadataVersion: 'v1',
        }),
      };
    });
  }

  /**
   * Dispatch a simulated HTTP request purely in memory.
   * - Accepts tenant-scoped `/hook/<token>/*` callback URLs and persists to SQLite `webhook_events`.
   * - Routes registered `host + pathname` handlers scoped to this tenant.
   * - Rejects any unregistered external host with HTTP 502 (`Host unreachable in sandbox network`).
   */
  dispatch(input: string | MockHttpRequest): MockHttpResponse {
    const req: MockHttpRequest = typeof input === 'string' ? { url: input } : input;
    const method = (req.method ?? 'GET').trim().toUpperCase() || 'GET';
    const rawUrl = (req.url ?? '').trim();
    const headers = normalizeHeaders(req.headers);
    const body = typeof req.body === 'string' ? req.body.slice(0, 2048) : '';

    if (!rawUrl) {
      return {
        status: 400,
        headers: { 'content-type': 'text/plain' },
        body: 'Invalid URL in sandbox network',
      };
    }

    let parsed: URL;
    try {
      parsed = rawUrl.startsWith('/') ? new URL(rawUrl, 'http://sandbox.local') : new URL(rawUrl);
    } catch {
      return {
        status: 400,
        headers: { 'content-type': 'text/plain' },
        body: 'Malformed URL in sandbox network',
      };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        status: 400,
        headers: { 'content-type': 'text/plain' },
        body: 'Unsupported URL scheme in sandbox network',
      };
    }

    // 1. Check tenant-scoped webhook callback path (`/hook/<token>/*`)
    const hookMatch = parseHookPath(parsed.pathname, this.basePath);
    if (hookMatch) {
      if (!this.webhookToken || !safeEqual(hookMatch.token, this.webhookToken)) {
        return {
          status: 404,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ok: false, error: 'Unknown webhook token' }),
        };
      }

      const query = parsed.search ? parsed.search.slice(1).slice(0, 500) : '';
      const headersJson = summarizeHeadersForLog(headers);
      const createdAt = Date.now();

      if (this.db) {
        this.db
          .prepare(
            `INSERT INTO webhook_events(tenant_id, token, method, path, query, headers_json, body, ip, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            this.tenantId,
            hookMatch.token,
            method,
            hookMatch.subPath,
            query,
            headersJson,
            body,
            'sandbox-virtual-net',
            createdAt,
          );
      }

      this.callbackHistory.push({
        tenantId: this.tenantId,
        token: hookMatch.token,
        method,
        path: hookMatch.subPath,
        query,
        headersJson,
        body,
        createdAt,
      });

      return {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ok: true,
          recorded: true,
          tenantId: this.tenantId,
          path: hookMatch.subPath,
        }),
      };
    }

    // 2. Dispatch registered synthetic internal service routes by `host + pathname`
    const normPath = normalizePathname(parsed.pathname);
    const handler =
      this.routes.get(routeKey(parsed.host, normPath)) ??
      this.routes.get(routeKey(parsed.hostname, normPath));

    if (handler) {
      return handler({
        labId: this.labId,
        tenantId: this.tenantId,
        method,
        url: parsed,
        headers,
        body,
      });
    }

    // 3. Reject any unregistered external host cleanly (zero outbound connections)
    return {
      status: 502,
      headers: { 'content-type': 'text/plain' },
      body: UNREACHABLE_BODY,
    };
  }
}

/**
 * Registry isolating `MockServiceRouter` instances strictly per `(labId, tenantId)`.
 */
export class MockServiceRouterRegistry {
  private readonly routers = new Map<string, MockServiceRouter>();

  private key(labId: string, tenantId: string): string {
    return `${labId.trim()}::${assertValidTenantId(tenantId)}`;
  }

  get(opts: MockServiceRouterOptions): MockServiceRouter {
    const k = this.key(opts.labId, opts.tenantId);
    let router = this.routers.get(k);
    if (!router) {
      router = new MockServiceRouter(opts);
      this.routers.set(k, router);
    }
    return router;
  }

  delete(labId: string, tenantId: string): boolean {
    return this.routers.delete(this.key(labId, tenantId));
  }

  clear(): void {
    this.routers.clear();
  }
}
