import { Router } from 'express';
import type { PortalStore } from '../../../core/store.ts';
import { wrap } from '../http.ts';

/** Hàng chờ xem xét: flag của người khác bị nộp lên. Chỉ để người đứng lớp đọc, không tự phạt ai. */
export function staffRoutes(store: PortalStore, auth: any, staffOnly: any) {
  const r = Router();
  r.use(auth, staffOnly);
  r.get('/reviews', wrap(async (_req, res) => {
    const users = new Map((await store.listUsers()).map((u) => [u.id, u.name]));
    const rows = await store.listReviews();
    res.json(rows.map((x) => ({ ...x, submitter: users.get(x.uid) ?? x.uid, owner: users.get(x.ownerUid) ?? x.ownerUid })));
  }));
  return r;
}
