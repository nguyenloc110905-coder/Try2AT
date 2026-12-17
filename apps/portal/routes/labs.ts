import { Router } from 'express';
import { z } from 'zod';
import type { PortalStore } from '@core/store.ts';
import type { Config } from '../config.ts';
import { type Authed, HttpError, parse, requireInternalKey, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
import { paginateItems } from '../pagination.ts';

const Submit = z.object({ flag: z.string().trim().min(1, 'Flag cannot be empty.').max(200) });
const Note = z.object({ text: z.string().min(1).max(16_384) });
const CommunityWriteupBody = z.object({
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(40).max(32_768),
});
const LabFeedbackBody = z.object({
  category: z.enum(['clarity', 'bug', 'difficulty', 'other']).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  message: z.string().trim().min(5).max(2000),
});
const LabProxyBody = z
  .object({
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']).optional(),
    path: z.string().min(1).max(2048).optional(),
    headers: z
      .record(
        z
          .string()
          .regex(/^[A-Za-z0-9-]+$/)
          .max(64),
        z.string().max(4096),
      )
      .refine((h) => Object.keys(h).length <= 40, {
        message: 'Maximum 40 request headers allowed.',
      })
      .optional(),
    body: z.string().max(65_536).optional(),
    rawRequest: z.string().min(1).max(73_728).optional(),
    resetCookies: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.rawRequest) || Boolean(v.path), {
    message: 'Either path or rawRequest is required.',
    path: ['path'],
  });
const StepBody = z
  .object({
    uid: z.string().trim().min(1).max(64),
    stepIndex: z.number().int().min(0).max(49),
    totalSteps: z.number().int().min(1).max(50),
  })
  .strict()
  .refine((v) => v.stepIndex < v.totalSteps, {
    message: 'stepIndex must be less than totalSteps',
    path: ['stepIndex'],
  });

export function homeRoute(svc: LabsService, store: PortalStore, auth: any) {
  const r = Router();
  r.get(
    '/',
    auth,
    wrap(async (req, res) => {
      const u = (req as Authed).user;
      const data = await svc.home(u.id);
      // Người đứng lớp thấy thêm số mục đang chờ xem xét.
      res.json({
        user: u,
        ...data,
        pendingReviews:
          u.role === 'staff'
            ? (await store.listReviews()).filter(
                (item) => item.status === undefined || item.status === 'pending',
              ).length
            : null,
      });
    }),
  );
  return r;
}

export function labRoutes(svc: LabsService, auth: any, cfg?: Config) {
  const r = Router();

  // API-054: POST /api/labs/:id/steps — internal-key ONLY endpoint for capstone step reporting.
  if (cfg) {
    r.post(
      '/:id/steps',
      requireInternalKey(cfg),
      wrap(async (req, res) => {
        const body = parse(StepBody, req.body);
        res.json(
          await svc.recordCapstoneStep(body.uid, req.params.id, body.stepIndex, body.totalSteps),
        );
      }),
    );
  }

  r.use(auth);
  const uid = (req: unknown) => (req as Authed).user.id;

  r.get(
    '/',
    wrap(async (req, res) => {
      const all = await svc.list(uid(req));
      const { page, wantsEnvelope } = paginateItems(all, req.query as Record<string, unknown>, res);
      res.json(wantsEnvelope ? page : all);
    }),
  );
  r.get(
    '/:id',
    wrap(async (req, res) => res.json(await svc.detail(uid(req), req.params.id))),
  );
  r.get(
    '/:id/instance',
    wrap(async (req, res) => res.json(await svc.instanceStatus(uid(req), req.params.id))),
  );
  // API-027 / CHT-010: Idempotent open endpoint recording firstOpenAt (rate-limited).
  r.post(
    '/:id/open',
    wrap(async (req, res) => res.json(await svc.open(uid(req), req.params.id, res))),
  );
  r.post(
    '/:id/launch',
    wrap(async (req, res) => res.json(await svc.launch(uid(req), req.params.id, res))),
  );
  // Strict same-origin HTTP Repeater proxy scoped exclusively to the learner's assigned lab origin.
  r.post(
    '/:id/proxy',
    wrap(async (req, res) => {
      const body = parse(LabProxyBody, req.body);
      res.json(await svc.proxyRequest(uid(req), req.params.id, body, res));
    }),
  );
  // Real-time per-tenant captured HTTP traffic endpoints (strictly scoped to user's own lab tenant).
  r.get(
    '/:id/traffic',
    wrap(async (req, res) => {
      const rawAfter = String(req.query.after ?? '0').trim();
      const after = /^\d+$/.test(rawAfter) ? Number.parseInt(rawAfter, 10) : 0;
      res.json(await svc.getLabTraffic(uid(req), req.params.id, after));
    }),
  );
  r.post(
    '/:id/traffic/clear',
    wrap(async (req, res) => {
      res.json(await svc.clearLabTraffic(uid(req), req.params.id));
    }),
  );
  r.post(
    '/:id/heartbeat',
    wrap(async (req, res) => {
      await svc.heartbeat(uid(req), req.params.id);
      res.json({ ok: true });
    }),
  );
  r.post(
    '/:id/reset',
    wrap(async (req, res) => res.json(await svc.reset(uid(req), req.params.id, res))),
  );
  r.post(
    '/:id/submit',
    wrap(async (req, res) =>
      res.json(await svc.submit(uid(req), req.params.id, parse(Submit, req.body).flag, res)),
    ),
  );
  r.get(
    '/:id/hints',
    wrap(async (req, res) => res.json(await svc.hints(uid(req), req.params.id))),
  );
  // HNT-024 / HNT-025: Direct GET for a single hint level enforces identical server-side gating.
  r.get(
    '/:id/hints/:level',
    wrap(async (req, res) => {
      const rawLevel = String(req.params.level ?? '').trim();
      if (!/^\d+$/.test(rawLevel)) {
        throw new HttpError(400, 'Mức gợi ý phải là số nguyên từ 0 đến 4.', 'bad_request');
      }
      res.json(await svc.unlockHint(uid(req), req.params.id, Number.parseInt(rawLevel, 10)));
    }),
  );
  // API-046 / API-047 / API-048: Explicit hint level unlock with server-side condition enforcement.
  r.post(
    '/:id/hints/:level',
    wrap(async (req, res) => {
      const rawLevel = String(req.params.level ?? '').trim();
      if (!/^\d+$/.test(rawLevel)) {
        throw new HttpError(400, 'Mức gợi ý phải là số nguyên từ 0 đến 4.', 'bad_request');
      }
      res.json(await svc.unlockHint(uid(req), req.params.id, Number.parseInt(rawLevel, 10)));
    }),
  );
  // API-051: Full writeup endpoint (403 until solved or 7 days elapsed).
  r.get(
    '/:id/writeup',
    wrap(async (req, res) => res.json(await svc.writeup(uid(req), req.params.id))),
  );
  // HNT-042 / HNT-043 / HNT-044 / CHT-029 / CHT-030: Moderated community writeups.
  r.get(
    '/:id/community-writeups',
    wrap(async (req, res) => {
      const user = (req as Authed).user;
      res.json(await svc.listCommunityWriteups(user.id, user.role, req.params.id));
    }),
  );
  r.post(
    '/:id/community-writeups',
    wrap(async (req, res) => {
      const body = parse(CommunityWriteupBody, req.body);
      res
        .status(201)
        .json(await svc.submitCommunityWriteup(uid(req), req.params.id, body.title, body.content));
    }),
  );
  // API-055: Capstone completed step count ONLY (never step names or descriptions).
  r.get(
    '/:id/steps',
    wrap(async (req, res) => res.json(await svc.getCapstoneSteps(uid(req), req.params.id))),
  );
  r.get(
    '/:id/notes',
    wrap(async (req, res) => res.json(await svc.notes(uid(req), req.params.id))),
  );
  r.post(
    '/:id/notes',
    wrap(async (req, res) =>
      res.json(await svc.addNote(uid(req), req.params.id, parse(Note, req.body).text, res)),
    ),
  );
  // HNT-030: Edit an existing reflection note while preserving full revision history.
  const handleNoteUpdate = wrap(async (req, res) =>
    res.json(
      await svc.updateNote(
        uid(req),
        req.params.id,
        String(req.params.noteId ?? ''),
        parse(Note, req.body).text,
        res,
      ),
    ),
  );
  r.put('/:id/notes/:noteId', handleNoteUpdate);
  r.patch('/:id/notes/:noteId', handleNoteUpdate);
  // ADM-045 / PAG-074: Learner feedback submitted from lab page.
  r.post(
    '/:id/feedback',
    wrap(async (req, res) => {
      const body = parse(LabFeedbackBody, req.body);
      res.status(201).json(await svc.submitLabFeedback(uid(req), req.params.id, body));
    }),
  );
  return r;
}
