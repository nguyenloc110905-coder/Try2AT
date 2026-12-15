import { Router } from 'express';
import { z } from 'zod';
import { type Authed, parse, wrap } from '../http.ts';
import type { PortalStore } from '@core/store.ts';
import type { LabsService } from '../labs-service.ts';

const Submit = z.object({ flag: z.string().min(1).max(200) });
const Note = z.object({ text: z.string().min(1).max(4000) });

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
        pendingReviews: u.role === 'staff' ? (await store.listReviews()).length : null,
      });
    }),
  );
  return r;
}

export function labRoutes(svc: LabsService, auth: any) {
  const r = Router();
  r.use(auth);
  const uid = (req: unknown) => (req as Authed).user.id;

  r.get(
    '/',
    wrap(async (req, res) => res.json(await svc.list(uid(req)))),
  );
  r.get(
    '/:id',
    wrap(async (req, res) => res.json(await svc.detail(uid(req), req.params.id))),
  );
  r.get(
    '/:id/instance',
    wrap(async (req, res) => res.json(await svc.instanceStatus(uid(req), req.params.id))),
  );
  r.post(
    '/:id/launch',
    wrap(async (req, res) => res.json(await svc.launch(uid(req), req.params.id))),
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
    wrap(async (req, res) => res.json(await svc.reset(uid(req), req.params.id))),
  );
  r.post(
    '/:id/submit',
    wrap(async (req, res) =>
      res.json(await svc.submit(uid(req), req.params.id, parse(Submit, req.body).flag)),
    ),
  );
  r.get(
    '/:id/hints',
    wrap(async (req, res) => res.json(await svc.hints(uid(req), req.params.id))),
  );
  r.get(
    '/:id/notes',
    wrap(async (req, res) => res.json(await svc.notes(uid(req), req.params.id))),
  );
  r.post(
    '/:id/notes',
    wrap(async (req, res) =>
      res.json(await svc.addNote(uid(req), req.params.id, parse(Note, req.body).text)),
    ),
  );
  r.post(
    '/:id/open',
    wrap(async (req, res) => res.json(await svc.open(uid(req), req.params.id))),
  );
  r.post(
    '/:id/hints/:level',
    wrap(async (req, res) => res.json(await svc.hints(uid(req), req.params.id))),
  );
  r.get(
    '/:id/steps',
    wrap(async (req, res) => res.json(await svc.getSteps(uid(req), req.params.id))),
  );
  r.post(
    '/:id/steps',
    wrap(async (req, res) =>
      res.json(await svc.recordStep(uid(req), req.params.id, String(req.body?.step ?? ''))),
    ),
  );
  r.post(
    '/:id/writeup',
    wrap(async (req, res) =>
      res
        .status(201)
        .json(await svc.submitWriteup(uid(req), req.params.id, String(req.body?.content ?? ''))),
    ),
  );
  r.post(
    '/:id/feedback',
    wrap(async (req, res) => {
      const kind = req.body?.kind === 'broken' ? 'broken' : 'feedback';
      res
        .status(201)
        .json(
          await svc.submitFeedback(uid(req), req.params.id, kind, String(req.body?.message ?? '')),
        );
    }),
  );
  return r;
}
