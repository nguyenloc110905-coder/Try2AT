import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { ExamService } from '../exams.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';

const StartExamBody = z.object({
  tierId: z.enum(['tcwa', 'tcwp', 'tcae']),
  requestId: z.string().uuid().optional(),
});

const SubmitExamFlagBody = z.object({
  stageIndex: z.number().int().min(0).max(20),
  flag: z.string().trim().min(1, 'Flag cannot be empty.').max(200),
});

const ExamStageProxyBody = z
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

function parseStageIndex(raw: unknown): number {
  const s = String(raw ?? '').trim();
  if (!/^\d+$/.test(s)) {
    throw new HttpError(400, 'Exam stage index must be a non-negative integer.', 'invalid_stage');
  }
  return Number.parseInt(s, 10);
}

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
      const attempt = await exams.start(uid(req), body.tierId, body.requestId);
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
      const stageIndex = parseStageIndex(req.params.stageIndex);
      res.json(await exams.launchStage(uid(req), String(req.params.attemptId), stageIndex, res));
    }),
  );

  /** POST /api/exams/:attemptId/stage/:stageIndex/proxy — Opaque zero-spoiler HTTP Repeater proxy for an active exam stage */
  r.post(
    '/:attemptId/stage/:stageIndex/proxy',
    wrap(async (req, res) => {
      const stageIndex = parseStageIndex(req.params.stageIndex);
      const body = parse(ExamStageProxyBody, req.body);
      res.json(
        await exams.proxyStage(uid(req), String(req.params.attemptId), stageIndex, body, res),
      );
    }),
  );

  /** GET /api/exams/:attemptId/stage/:stageIndex/traffic — Opaque live HTTP traffic stream for an active exam stage */
  r.get(
    '/:attemptId/stage/:stageIndex/traffic',
    wrap(async (req, res) => {
      const stageIndex = parseStageIndex(req.params.stageIndex);
      const rawAfter = String(req.query.after ?? '0').trim();
      const after = /^\d+$/.test(rawAfter) ? Number.parseInt(rawAfter, 10) : 0;
      res.json(
        await exams.getStageTraffic(uid(req), String(req.params.attemptId), stageIndex, after),
      );
    }),
  );

  /** POST /api/exams/:attemptId/stage/:stageIndex/traffic/clear — Clear captured HTTP traffic for an active exam stage */
  r.post(
    '/:attemptId/stage/:stageIndex/traffic/clear',
    wrap(async (req, res) => {
      const stageIndex = parseStageIndex(req.params.stageIndex);
      res.json(await exams.clearStageTraffic(uid(req), String(req.params.attemptId), stageIndex));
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
