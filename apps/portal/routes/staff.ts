import { Router } from 'express';
import type { PortalStore } from '@core/store.ts';
import { wrap } from '../http.ts';
import { paginateItems } from '../pagination.ts';

/** Hàng chờ xem xét: flag của người khác bị nộp lên. Chỉ để người đứng lớp đọc, không tự phạt ai. */
export function staffRoutes(store: PortalStore, auth: any, staffOnly: any) {
  const r = Router();
  r.use(auth, staffOnly);

  const names = async () => new Map((await store.listUsers()).map((u) => [u.id, u.name]));

  r.get(
    '/reviews',
    wrap(async (req, res) => {
      const users = await names();
      const rows = (await store.listReviews()).map((x) => ({
        ...x,
        submitter: users.get(x.uid) ?? x.uid,
        owner: users.get(x.ownerUid) ?? x.ownerUid,
      }));
      const { page, wantsEnvelope } = paginateItems(
        rows,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : rows);
    }),
  );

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
