import { Router } from 'express';
import type { PortalStore } from '@core/store.ts';
import { wrap } from '../http.ts';

/** Hàng chờ xem xét: flag của người khác bị nộp lên. Chỉ để người đứng lớp đọc, không tự phạt ai. */
export function staffRoutes(store: PortalStore, auth: any, staffOnly: any) {
  const r = Router();
  r.use(auth, staffOnly);
  r.get(
    '/reviews',
    wrap(async (_req, res) => {
      const users = new Map((await store.listUsers()).map((u) => [u.id, u.name]));
      const rows = await store.listReviews();
      res.json(
        rows.map((x) => ({
          ...x,
          submitter: users.get(x.uid) ?? x.uid,
          owner: users.get(x.ownerUid) ?? x.ownerUid,
        })),
      );
    }),
  );

  const names = async () => new Map((await store.listUsers()).map((u) => [u.id, u.name]));

  /** Log nộp flag (kèm giá trị), lọc theo người hoặc bài. Dùng để điều tra khi có nghi vấn chia sẻ. */
  r.get(
    '/submissions',
    wrap(async (req, res) => {
      const f = {
        uid: typeof req.query.uid === 'string' ? req.query.uid : undefined,
        labId: typeof req.query.lab === 'string' ? req.query.lab : undefined,
        limit: 100,
      };
      const n = await names();
      res.json(
        (await store.listSubmissions(f)).map((x) => ({ ...x, user: n.get(x.uid) ?? x.uid })),
      );
    }),
  );

  r.get(
    '/events',
    wrap(async (_req, res) => {
      const n = await names();
      res.json((await store.listEvents(100)).map((x) => ({ ...x, user: n.get(x.uid) ?? x.uid })));
    }),
  );
  return r;
}
