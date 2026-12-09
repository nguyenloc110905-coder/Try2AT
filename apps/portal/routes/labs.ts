import { Router } from 'express';
import { z } from 'zod';
import { type Authed, parse, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';

const Submit = z.object({ flag: z.string().min(1).max(200) });
const Note = z.object({ text: z.string().min(1).max(4000) });

export function labRoutes(svc: LabsService, auth: any) {
  const r = Router();
  r.use(auth);
  const uid = (req: unknown) => (req as Authed).user.id;

  r.get('/', wrap(async (req, res) => res.json(await svc.list(uid(req)))));
  r.get('/:id', wrap(async (req, res) => res.json(await svc.detail(uid(req), req.params.id))));
  r.post('/:id/launch', wrap(async (req, res) => res.json(await svc.launch(uid(req), req.params.id))));
  r.post('/:id/heartbeat', wrap(async (req, res) => { await svc.heartbeat(uid(req), req.params.id); res.json({ ok: true }); }));
  r.post('/:id/submit', wrap(async (req, res) => res.json(await svc.submit(uid(req), req.params.id, parse(Submit, req.body).flag))));
  r.get('/:id/hints', wrap(async (req, res) => res.json(await svc.hints(uid(req), req.params.id))));
  r.get('/:id/notes', wrap(async (req, res) => res.json(await svc.notes(uid(req), req.params.id))));
  r.post('/:id/notes', wrap(async (req, res) => res.json(await svc.addNote(uid(req), req.params.id, parse(Note, req.body).text))));
  return r;
}
