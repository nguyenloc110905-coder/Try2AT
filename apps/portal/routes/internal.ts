import { Router } from 'express';
import {
  ActivityPingRequestSchema,
  CapstoneStepRequestSchema,
  InstanceStateRequestSchema,
  signInternalManifest,
  type InternalLabManifest,
  type SignedLabManifestResponse,
} from '../../../core/internal-contract.ts';
import type { PortalStore } from '../../../core/store.ts';
import type { Config } from '../config.ts';
import { checkRateLimit, parse, requireInternalKey, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';

/**
 * INT-001..INT-025: Internal service-to-service API routes (`/api/internal/*`).
 *
 * Security invariants:
 * - Strictly authenticated by `X-Internal-Key` via constant-time comparison (`requireInternalKey`).
 * - Never accessible using learner/staff session cookies or personal API tokens.
 * - All payloads from lab runtimes are treated as untrusted (`INT-012`), validated with strict
 *   Zod schemas, and rate-limited (`INT-013`) so a compromised lab cannot flood Portal.
 * - Lab runtimes NEVER write progress directly (`INT-014`): Portal decides all persistence.
 */
export function internalRoutes(cfg: Config, store: PortalStore, labs: LabsService) {
  const r = Router();
  r.use(requireInternalKey(cfg));

  /** INT-010 / INT-013 / INT-014: Learner active heartbeat from lab runtime (30s throttle per uid+lab). */
  r.post(
    '/activity-ping',
    wrap(async (req, res) => {
      const body = parse(ActivityPingRequestSchema, req.body);
      await checkRateLimit(
        store,
        res,
        `internal_ping_${body.labId}_${body.uid}`,
        60,
        60_000,
        'Tần suất activity-ping nội bộ vượt giới hạn.',
      );
      const result = await labs.recordActivityPing(body.uid, body.labId);
      res.json(result);
    }),
  );

  /** INT-011 / INT-013 / INT-014: Idempotent capstone step completion signal (never exposes hints/answers). */
  r.post(
    '/capstone-step',
    wrap(async (req, res) => {
      const body = parse(CapstoneStepRequestSchema, req.body);
      await checkRateLimit(
        store,
        res,
        `internal_step_${body.labId}_${body.uid}`,
        60,
        60_000,
        'Tần suất capstone-step nội bộ vượt giới hạn.',
      );
      const result = await labs.recordCapstoneStep(
        body.uid,
        body.labId,
        body.stepIndex,
        body.totalSteps,
      );
      res.json(result);
    }),
  );

  /** INT-019: Orchestrator / serverless hub instance lifecycle update (`starting|running|stopping|expired|error`). */
  r.post(
    '/instance-state',
    wrap(async (req, res) => {
      const body = parse(InstanceStateRequestSchema, req.body);
      await checkRateLimit(
        store,
        res,
        `internal_state_${body.labId}_${body.instanceId}`,
        120,
        60_000,
        'Tần suất cập nhật instance-state nội bộ vượt giới hạn.',
      );
      const result = await labs.recordInstanceState(body);
      res.json(result);
    }),
  );

  /** INT-008 / INT-009: Signed, non-secret lab metadata manifest for internal workers. */
  r.get(
    '/lab-manifest/:labId',
    wrap(async (req, res) => {
      const labId = String(req.params.labId ?? '').trim();
      await checkRateLimit(
        store,
        res,
        `internal_manifest_${req.ip ?? 'local'}`,
        120,
        60_000,
        'Tần suất truy vấn lab-manifest vượt giới hạn.',
      );
      const spec = labs.get(labId);
      const issuedAt = Date.now();
      const manifest: InternalLabManifest = {
        labId: spec.id,
        version: spec.version,
        chapter: spec.chapter,
        class: spec.class,
        template: spec.template,
        theme: spec.theme,
        mode: spec.mode,
        title: spec.title,
        modules: [...spec.modules],
        ...(spec.resources ? { resources: spec.resources } : {}),
        flagMode: spec.flag,
        issuedAt,
        expiresAt: issuedAt + 5 * 60_000,
      };
      const signingKey = cfg.internalApiKey || cfg.previousInternalApiKeys?.[0] || '';
      const payload: SignedLabManifestResponse = {
        manifest,
        signature: signInternalManifest(signingKey, manifest),
        algorithm: 'hmac-sha256',
      };
      res.json(payload);
    }),
  );

  return r;
}
