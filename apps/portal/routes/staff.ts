import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { PortalStore } from '@core/store.ts';
import { NEUTRAL_SIGNAL_SUMMARIES, resolveReviewItem } from '../anti-cheat.ts';
import { type Authed, HttpError, parse, wrap } from '../http.ts';
import { paginateItems } from '../pagination.ts';

const ResolveBody = z.object({
  status: z.enum(['reviewed', 'dismissed', 'confirmed']),
  resolutionNote: z.string().trim().max(2000).optional(),
});

/** Hàng chờ xem xét: flag của người khác bị nộp lên. Chỉ để người đứng lớp đọc, không tự phạt ai. */
export function staffRoutes(store: PortalStore, auth: RequestHandler, staffOnly: RequestHandler) {
  const r = Router();
  r.use(auth, staffOnly);

  const names = async () => new Map((await store.listUsers()).map((u) => [u.id, u.name]));

  r.get(
    '/reviews',
    wrap(async (req, res) => {
      const users = await names();
      const rows = (await store.listReviews()).map((x) => ({
        ...x,
        status: x.status ?? 'pending',
        signalType: x.signalType ?? 'cross_user_flag',
        summary: x.summary ?? NEUTRAL_SIGNAL_SUMMARIES[x.signalType ?? 'cross_user_flag'],
        submitter: users.get(x.uid) ?? x.uid,
        owner: x.ownerUid ? (users.get(x.ownerUid) ?? x.ownerUid) : '',
      }));
      const { page, wantsEnvelope } = paginateItems(
        rows,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : rows);
    }),
  );

  // CHT-032: Staff resolution workflow with neutral resolution note and audit trail.
  const handleResolve = wrap(async (req, res) => {
    const actor = (req as Authed).user;
    const body = parse(ResolveBody, req.body ?? {});
    const resolved = await resolveReviewItem(
      store,
      String(req.params.id),
      actor.id,
      body.status,
      body.resolutionNote,
    );
    if (!resolved) {
      throw new HttpError(404, 'Không tìm thấy mục xem xét này.', 'not_found');
    }
    res.json(resolved);
  });
  r.post('/reviews/:id/resolve', handleResolve);
  r.patch('/reviews/:id', handleResolve);

  /** Log nộp flag (kèm giá trị), lọc theo người hoặc bài. Hỗ trợ phân trang cursor. */
  r.get(
    '/submissions',
    wrap(async (req, res) => {
      const f = {
        uid: typeof req.query.uid === 'string' ? req.query.uid : undefined,
        labId: typeof req.query.lab === 'string' ? req.query.lab : undefined,
        limit: 500,
      };
      const n = await names();
      const rows = (await store.listSubmissions(f)).map((x) => ({
        ...x,
        user: n.get(x.uid) ?? x.uid,
      }));
      const { page, wantsEnvelope } = paginateItems(
        rows,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : rows.slice(0, 100));
    }),
  );

  r.get(
    '/events',
    wrap(async (req, res) => {
      const n = await names();
      const rows = (await store.listEvents(500)).map((x) => ({
        ...x,
        user: n.get(x.uid) ?? x.uid,
      }));
      const { page, wantsEnvelope } = paginateItems(
        rows,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : rows.slice(0, 100));
    }),
  );

  return r;
}
