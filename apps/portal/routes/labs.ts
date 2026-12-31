import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { PortalStore } from '@core/store.ts';
import { sanitizeRawHttpMessage, sanitizeTrafficHeaders } from '../../lab-shop/traffic.ts';
import type { Config } from '../config.ts';
import { type Authed, HttpError, parse, requireInternalKey, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
import { paginateItems } from '../pagination.ts';

const Submit = z.object({ flag: z.string().trim().min(1, 'Flag cannot be empty.').max(200) });
const HintUnlockBody = z.object({
  level: z.number().int().min(0).max(4).optional(),
  earlyUnlock: z.boolean().optional(),
});
const Note = z.object({
  text: z.string().min(1).max(16_384),
  requestId: z
    .string()
    .regex(/^[a-f0-9]{32}$/)
    .optional(),
});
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
    callerCookies: z
      .record(z.string().min(1).max(128), z.string().max(4096))
      .refine((c) => Object.keys(c).length <= 40, {
        message: 'Maximum 40 caller cookies allowed.',
      })
      .optional(),
    resetCookies: z.boolean().optional(),
    intruderLite: z.boolean().optional(),
    batch: z.boolean().optional(),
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

/** `extend` also gives lab tabs that are already open the new end time. */
const LaunchBody = z.object({ extend: z.boolean().optional() });

const LabSolvedBody = z.object({
  labId: z.string().min(1).max(64),
  token: z.string().min(1).max(2048),
});

/** Reports from the lab hub, proven by a token signed with that lab's own secret. */
export function labEventRoutes(svc: LabsService) {
  const r = Router();
  r.post(
    '/solved',
    wrap(async (req, res) => {
      const body = parse(LabSolvedBody, req.body);
      res.json(await svc.submitFromLab(body.labId, body.token, res));
    }),
  );
  return r;
}

export function homeRoute(svc: LabsService, store: PortalStore, auth: RequestHandler) {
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

export function labRoutes(svc: LabsService, auth: RequestHandler, cfg?: Config) {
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
  // An open lab page asks this to notice a solve made in another browser.
  r.get(
    '/:id/solved',
    wrap(async (req, res) =>
      res.json({ solved: await svc.isSolved(uid(req), String(req.params.id)) }),
    ),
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
    wrap(async (req, res) => {
      const { extend } = parse(LaunchBody, req.body ?? {});
      res.json(await svc.launch(uid(req), req.params.id, res, { extend }));
    }),
  );
  // Strict same-origin HTTP Repeater proxy scoped exclusively to the learner's assigned lab origin.
  r.post(
    '/:id/proxy',
    wrap(async (req, res) => {
      const body = parse(LabProxyBody, req.body);
      res.json(
        await svc.proxyRequest(uid(req), req.params.id, body, res, {
          traceparent: (req as Authed).traceparent,
        }),
      );
    }),
  );
  // Real-time per-tenant captured HTTP traffic endpoints (strictly scoped to user's own lab tenant).
  r.get(
    '/:id/traffic',
    wrap(async (req, res) => {
      const rawAfter = String(req.query.after ?? '0').trim();
      const after = /^\d+$/.test(rawAfter) ? Number.parseInt(rawAfter, 10) : 0;
      res.json(
        await svc.getLabTraffic(uid(req), req.params.id, after, {
          traceparent: (req as Authed).traceparent,
          trafficRunId:
            typeof req.query.run === 'string' && /^[a-f0-9-]{36}$/.test(req.query.run)
              ? req.query.run
              : undefined,
        }),
      );
    }),
  );
  r.get(
    '/:id/traffic/stream',
    wrap(async (req, res) => {
      const rawAfter = String(req.query.after ?? '0').trim();
      const after = /^\d+$/.test(rawAfter) ? Number.parseInt(rawAfter, 10) : 0;
      const target = await svc.resolveLabTrafficStreamTarget(uid(req), req.params.id, after, {
        traceparent: (req as Authed).traceparent,
        trafficRunId:
          typeof req.query.run === 'string' && /^[a-f0-9-]{36}$/.test(req.query.run)
            ? req.query.run
            : undefined,
      });

      const controller = new AbortController();
      let closed = false;
      const onClientClose = () => {
        if (closed) return;
        closed = true;
        controller.abort();
      };
      req.on('close', onClientClose);
      res.on('close', onClientClose);

      let upstream: globalThis.Response;
      try {
        upstream = await fetch(target.targetUrl, {
          method: 'GET',
          headers: target.headers,
          signal: controller.signal,
        });
      } catch (err) {
        req.off('close', onClientClose);
        res.off('close', onClientClose);
        if (closed) return;
        throw new HttpError(
          502,
          err instanceof Error && err.name === 'AbortError'
            ? 'Lab traffic stream aborted.'
            : 'Unable to connect to the lab server for SSE traffic streaming.',
          'traffic_upstream_error',
        );
      }

      if (!upstream.ok || !upstream.body) {
        req.off('close', onClientClose);
        res.off('close', onClientClose);
        throw new HttpError(
          upstream.status === 401 ? 401 : 502,
          'Unable to stream live traffic from the lab runtime.',
          'traffic_upstream_error',
        );
      }

      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const sanitizeEntry = (entry: Record<string, unknown>) => ({
        ...entry,
        requestHeaders: sanitizeTrafficHeaders(
          (entry.requestHeaders as Record<string, string> | undefined) ?? {},
          { stripInternal: true },
        ),
        responseHeaders: sanitizeTrafficHeaders(
          (entry.responseHeaders as Record<string, string> | undefined) ?? {},
        ),
        rawRequest: sanitizeRawHttpMessage(String(entry.rawRequest ?? '')),
        rawResponse: sanitizeRawHttpMessage(String(entry.rawResponse ?? '')),
      });

      const rewriteSseLine = (line: string): string => {
        if (!line.startsWith('data:')) return line;
        const jsonPart = line.slice(5).trim();
        if (!jsonPart) return line;
        try {
          const parsed = JSON.parse(jsonPart) as Record<string, unknown>;
          if (typeof parsed.labId === 'string') {
            parsed.labId = target.displayLabId;
          }
          if (Array.isArray(parsed.entries)) {
            parsed.entries = parsed.entries.map((e) =>
              sanitizeEntry((e ?? {}) as Record<string, unknown>),
            );
          }
          if (parsed.entry && typeof parsed.entry === 'object') {
            parsed.entry = sanitizeEntry(parsed.entry as Record<string, unknown>);
          }
          return `data: ${JSON.stringify(parsed)}`;
        } catch {
          return line;
        }
      };

      const heartbeat = setInterval(() => {
        if (closed || res.writableEnded || res.destroyed) return;
        res.write(': heartbeat\n\n');
      }, 20_000);
      heartbeat.unref?.();

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let lineBuf = '';

      try {
        while (!closed && !res.writableEnded && !res.destroyed) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;
          lineBuf += decoder.decode(value, { stream: true });
          const lines = lineBuf.split('\n');
          lineBuf = lines.pop() ?? '';
          if (lines.length > 0 && !closed && !res.writableEnded && !res.destroyed) {
            const out = lines.map((raw) => rewriteSseLine(raw.replace(/\r$/, ''))).join('\n');
            res.write(`${out}\n`);
          }
        }
        if (lineBuf && !closed && !res.writableEnded && !res.destroyed) {
          res.write(`${rewriteSseLine(lineBuf.replace(/\r$/, ''))}\n`);
        }
      } catch {
        // Upstream aborted cleanly on client disconnect
      } finally {
        clearInterval(heartbeat);
        req.off('close', onClientClose);
        res.off('close', onClientClose);
        void reader.cancel().catch(() => {});
        if (!res.writableEnded && !res.destroyed) {
          res.end();
        }
      }
    }),
  );
  r.post(
    '/:id/traffic/clear',
    wrap(async (req, res) => {
      res.json(
        await svc.clearLabTraffic(uid(req), req.params.id, {
          traceparent: (req as Authed).traceparent,
        }),
      );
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
  // Support POST /api/labs/:id/hints (e.g. { level: 2, earlyUnlock: true }) for early L2 unlock
  r.post(
    '/:id/hints',
    wrap(async (req, res) => {
      const body = parse(HintUnlockBody, req.body ?? {});
      const targetLevel = body.level ?? (body.earlyUnlock ? 2 : 1);
      res.json(
        await svc.unlockHint(uid(req), req.params.id, targetLevel, {
          earlyUnlock: Boolean(body.earlyUnlock),
        }),
      );
    }),
  );
  // HNT-024 / HNT-025: Direct GET for a single hint level enforces identical server-side gating.
  r.get(
    '/:id/hints/:level',
    wrap(async (req, res) => {
      const rawLevel = String(req.params.level ?? '').trim();
      if (!/^\d+$/.test(rawLevel)) {
        throw new HttpError(400, 'Hint level must be an integer between 0 and 4.', 'bad_request');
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
        throw new HttpError(400, 'Hint level must be an integer between 0 and 4.', 'bad_request');
      }
      const body = parse(HintUnlockBody, req.body ?? {});
      res.json(
        await svc.unlockHint(uid(req), req.params.id, Number.parseInt(rawLevel, 10), {
          earlyUnlock: Boolean(body.earlyUnlock),
        }),
      );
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
    wrap(async (req, res) => {
      const body = parse(Note, req.body);
      res.json(await svc.addNote(uid(req), req.params.id, body.text, res, body.requestId));
    }),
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
