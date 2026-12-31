import type { Request, RequestHandler } from 'express';
import { MemoryStore, type PortalStore } from '../../core/store.ts';
import { type Authed, HttpError } from './http.ts';
import type { LabsService, MaintenanceState } from './labs-service.ts';

/** Parts of the site an operator can pause one by one while everything else keeps running. */
export const SITE_FEATURES = [
  'signups',
  'labLaunch',
  'flagSubmit',
  'exams',
  'billing',
  'community',
] as const;
export type SiteFeature = (typeof SITE_FEATURES)[number];

export interface SiteControls {
  /** A feature is on unless it is listed here. */
  paused: SiteFeature[];
  updatedAt: number | null;
  updatedBy: string | null;
}

/** Used until an operator changes a switch. Purchases stay closed until someone opens them. */
const PAUSED_AT_FIRST: SiteFeature[] = ['billing'];

const STATE_KEY = 'site_controls';
const TTL_MS = 60_000;

const FEATURE_LABEL: Record<SiteFeature, string> = {
  signups: 'New sign-ups are',
  labLaunch: 'Starting labs is',
  flagSubmit: 'Flag submission is',
  exams: 'Starting exams is',
  billing: 'Purchasing is',
  community: 'Community posting is',
};

/** Still answered during a lock: health, sign-in (so staff can enter), verification and webhooks. */
const OPEN_DURING_LOCK = [
  /^\/api\/(healthz|maintenance|version|metrics|login|logout|me)\/?$/,
  /^\/api\/(auth|internal|lab-events|admin|staff|verify|public\/certificates|billing\/webhooks)(\/|$)/,
];

function featureOf(req: Request): SiteFeature | null {
  if (req.method !== 'POST') return null;
  const path = req.path;
  if (/^\/api\/labs\/[^/]+\/(launch|open|reset)\/?$/.test(path)) return 'labLaunch';
  if (/^\/api\/(labs\/[^/]+\/submit|lab-events\/solved)\/?$/.test(path)) return 'flagSubmit';
  if (/^\/api\/exams\/start\/?$/.test(path)) return 'exams';
  if (/^\/api\/billing\/(checkout|sandbox\/confirm|quote-request)\/?$/.test(path)) return 'billing';
  if (/^\/api\/community\//.test(path)) return 'community';
  if (/^\/api\/labs\/[^/]+\/community-writeups\/?$/.test(path)) return 'community';
  return null;
}

export class SiteControlsService {
  private controls: SiteControls = normalize(null);
  private maintenance: MaintenanceState | null = null;
  private readAt = Number.NEGATIVE_INFINITY;
  private loading: Promise<void> | null = null;
  private readonly ttlMs: number;

  constructor(
    private readonly store: PortalStore,
    private readonly labs: LabsService,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.ttlMs = store instanceof MemoryStore ? 0 : TTL_MS;
  }

  /** Current state, at most a minute old. A failed read keeps the last known state. */
  private async refresh(): Promise<void> {
    if (this.now() - this.readAt < this.ttlMs) return;
    this.loading ??= (async () => {
      try {
        const [controls, maintenance] = await Promise.all([
          this.store.getPlatformState<SiteControls>(STATE_KEY),
          this.labs.getMaintenanceStateAsync(),
        ]);
        this.controls = normalize(controls);
        this.maintenance = maintenance;
      } catch (err) {
        console.warn('[site] controls not refreshed:', err instanceof Error ? err.message : err);
      } finally {
        this.readAt = this.now();
        this.loading = null;
      }
    })();
    await this.loading;
  }

  async get(): Promise<SiteControls> {
    return normalize(await this.store.getPlatformState<SiteControls>(STATE_KEY));
  }

  async setPaused(feature: SiteFeature, paused: boolean, actorUid: string): Promise<SiteControls> {
    const next = await this.store.updatePlatformState<SiteControls>(STATE_KEY, (current) => {
      const set = new Set(normalize(current).paused);
      if (paused) set.add(feature);
      else set.delete(feature);
      return { paused: [...set], updatedAt: this.now(), updatedBy: actorUid };
    });
    this.controls = next;
    await this.store.addAuditLog?.({
      uid: actorUid,
      action: paused ? 'admin_feature_paused' : 'admin_feature_resumed',
      targetId: feature,
      createdAt: this.now(),
    });
    return next;
  }

  async isPaused(feature: SiteFeature): Promise<boolean> {
    await this.refresh();
    return this.controls.paused.includes(feature);
  }

  async assertOpen(feature: SiteFeature): Promise<void> {
    if (await this.isPaused(feature)) {
      throw new HttpError(
        503,
        `${FEATURE_LABEL[feature]} paused for now. Please try again later.`,
        'feature_paused',
        { feature },
      );
    }
  }

  /** Enforces the maintenance lock and paused features on the learner API. Staff pass through. */
  middleware(auth: RequestHandler): RequestHandler {
    return (req, res, next) => {
      const feature = featureOf(req);
      const lockable =
        req.path.startsWith('/api/') && !OPEN_DURING_LOCK.some((open) => open.test(req.path));
      // Health checks and sign-in never wait for this lookup.
      if (!lockable && !feature) return next();
      void (async () => {
        await this.refresh();
        const locked = this.maintenance?.enabled === true && this.maintenance.mode === 'lock';
        const featurePaused = feature !== null && this.controls.paused.includes(feature);
        const blockedByLock = locked && lockable;
        if (!blockedByLock && !featurePaused) return next();
        if (await isStaff(auth, req, res)) return next();
        if (blockedByLock) {
          throw new HttpError(
            503,
            this.maintenance?.message ||
              'The platform is under maintenance. Please return shortly.',
            'maintenance',
            { eta: this.maintenance?.eta ?? null },
          );
        }
        await this.assertOpen(feature as SiteFeature);
        next();
      })().catch(next);
    };
  }
}

function normalize(raw: SiteControls | null): SiteControls {
  const known = new Set<string>(SITE_FEATURES);
  return {
    paused: Array.isArray(raw?.paused)
      ? raw.paused.filter((f) => known.has(f))
      : [...PAUSED_AT_FIRST],
    updatedAt: raw?.updatedAt ?? null,
    updatedBy: raw?.updatedBy ?? null,
  };
}

function isStaff(
  auth: RequestHandler,
  req: Request,
  res: Parameters<RequestHandler>[1],
): Promise<boolean> {
  return new Promise((resolve) => {
    void auth(req, res, (err?: unknown) =>
      resolve(!err && (req as Partial<Authed>).user?.role === 'staff'),
    );
  });
}
