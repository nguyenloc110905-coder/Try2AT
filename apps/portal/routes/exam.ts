import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { ExamService } from '../exams.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';

const StartExamBody = z.object({
  tierId: z.enum(['tcwa', 'tcwp', 'tcae']),
});

const SubmitExamFlagBody = z.object({
  stageIndex: z.number().int().min(0).max(20),
  flag: z.string().min(1).max(200),
});

export function examRoutes(exams: ExamService, auth: RequestHandler) {
  const r = Router();
  r.use(auth);
  const uid = (req: unknown) => (req as Authed).user.id;

  /** GET /api/exams — Certification tiers, active attempt (if any), and chronological past exam transcript */
  r.get(
    '/',
    wrap(async (req, res) => {
      res.json(await exams.overview(uid(req)));
    }),
  );

  /** POST /api/exams/start — Start a timed practical certification exam */
  r.post(
    '/start',
    wrap(async (req, res) => {
      const body = parse(StartExamBody, req.body);
      const attempt = await exams.start(uid(req), body.tierId);
      res.status(201).json(attempt);
    }),
  );

  /** GET /api/exams/:attemptId — Live anonymized exam state (auto-transitions expired attempts) */
  r.get(
    '/:attemptId',
    wrap(async (req, res) => {
      res.json(await exams.getAttempt(uid(req), String(req.params.attemptId)));
    }),
  );

  /** POST /api/exams/:attemptId/launch/:stageIndex — Launch tenant-isolated live target for an exam stage */
  r.post(
    '/:attemptId/launch/:stageIndex',
    wrap(async (req, res) => {
      const rawIdx = String(req.params.stageIndex ?? '').trim();
      if (!/^\d+$/.test(rawIdx)) {
        throw new HttpError(
          400,
          'Exam stage index must be a non-negative integer.',
          'invalid_stage',
        );
      }
      const stageIndex = Number.parseInt(rawIdx, 10);
      res.json(await exams.launchStage(uid(req), String(req.params.attemptId), stageIndex, res));
    }),
  );

  /** POST /api/exams/:attemptId/submit — Timing-safe exam flag verification + automatic Official Certificate issuance on 100% pass */
  r.post(
    '/:attemptId/submit',
    wrap(async (req, res) => {
      const body = parse(SubmitExamFlagBody, req.body);
      res.json(
        await exams.submitFlag(
          uid(req),
          String(req.params.attemptId),
          body.stageIndex,
          body.flag,
          res,
        ),
      );
    }),
  );

  /** POST /api/exams/:attemptId/finish — Voluntarily end/forfeit an active attempt early */
  r.post(
    '/:attemptId/finish',
    wrap(async (req, res) => {
      res.json(await exams.finish(uid(req), String(req.params.attemptId)));
    }),
  );

  return r;
}
