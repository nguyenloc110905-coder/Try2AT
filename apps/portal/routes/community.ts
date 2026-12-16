import { Router } from 'express';
import { z } from 'zod';
import { type Authed, parse, wrap } from '../http.ts';
import type { CommunityService } from '../community.ts';
import type { ProfileService } from '../profile.ts';

const Feedback = z.object({ difficulty: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() });
const Report = z.object({ title: z.string().trim().min(3).max(100), body: z.string().trim().min(10).max(2000) });

export function communityRoutes(c: CommunityService, p: ProfileService, auth: any) {
  const r = Router();
  const user = (req: unknown) => (req as Authed).user;

  r.get('/profile', auth, wrap(async (req, res) => res.json(await p.profile(user(req)))));
  r.get('/certificates/:chapter', auth, wrap(async (req, res) => res.json(await p.certificate(user(req), Number(req.params.chapter)))));
  r.get('/verify/:token', wrap(async (req, res) => res.json(await p.verify(String(req.params.token)))));  // công khai

  r.get('/labs/:id/feedback', auth, wrap(async (req, res) => res.json(await c.myFeedback(user(req).id, req.params.id))));
  r.post('/labs/:id/feedback', auth, wrap(async (req, res) => {
    const b = parse(Feedback, req.body);
    await c.submitFeedback(user(req).id, req.params.id, b.difficulty, b.comment);
    res.json({ ok: true });
  }));

  r.get('/announcements', auth, wrap(async (_req, res) => res.json(await c.listAnnouncements(5))));

  r.get('/reports', auth, wrap(async (req, res) => res.json(await c.myReports(user(req).id))));
  r.post('/reports', auth, wrap(async (req, res) => {
    const b = parse(Report, req.body);
    res.status(201).json(await c.createReport(user(req).id, b.title, b.body));
  }));
  return r;
}
