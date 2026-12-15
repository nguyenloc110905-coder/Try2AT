import { Router, type RequestHandler } from 'express';
import { HttpError, wrap } from '../http.ts';
import type { PortalStore } from '../../../core/store.ts';
import type { LabsService } from '../labs-service.ts';

/** Nhóm endpoint giảng viên (`/api/admin/*`), bắt buộc đã đăng nhập với vai trò `staff`. */
export function adminRoutes(store: PortalStore, labs: LabsService, auth: RequestHandler, staff: RequestHandler) {
  const r = Router();
  r.use(auth, staff);

  // API-057: GET /api/admin/users — danh sách người học kèm số bài đã giải.
  r.get('/users', wrap(async (_req, res) => {
    const users = await store.listUsers();
    const visible = labs.visible();
    const rows = await Promise.all(
      users.map(async (u) => {
        const progresses = await Promise.all(visible.map((l) => store.getProgress(u.id, l.id)));
        const solvedCount = progresses.filter((p) => p.solvedAt).length;
        return { ...u, solvedCount };
      }),
    );
    res.json(rows);
  }));

  // API-058: GET /api/admin/users/:uid — chi tiết một người học và tiến độ từng lab.
  r.get('/users/:uid', wrap(async (req, res) => {
    const u = await store.getUser(req.params.uid);
    if (!u) throw new HttpError(404, 'không tìm thấy người học', 'not_found');
    const progress = await labs.myProgress(u.id);
    const submissions = await store.listSubmissions({ uid: u.id, limit: 50 });
    res.json({ user: u, labs: progress.labs, submissions });
  }));

  // API-059: GET /api/admin/suspicious — hàng chờ nộp đáng ngờ.
  r.get('/suspicious', wrap(async (_req, res) => {
    res.json(await store.listReviews());
  }));

  // API-060: GET /api/admin/stats — thống kê độ khó theo từng lab.
  r.get('/stats', wrap(async (_req, res) => {
    const users = await store.listUsers();
    const students = users.filter((u) => u.role === 'student');
    const visible = labs.visible();
    const stats = await Promise.all(
      visible.map(async (l) => {
        const progresses = await Promise.all(students.map((u) => store.getProgress(u.id, l.id)));
        const started = progresses.filter((p) => p.firstOpenAt).length;
        const solved = progresses.filter((p) => p.solvedAt).length;
        const totalMinutes = progresses.reduce((sum, p) => sum + p.activeMinutes, 0);
        const totalWrongs = progresses.reduce((sum, p) => sum + p.wrongSubmits, 0);
        return {
          labId: l.id,
          chapter: l.chapter,
          title: l.title,
          started,
          solved,
          solveRate: started > 0 ? Math.round((solved / started) * 100) / 100 : 0,
          avgActiveMinutes: started > 0 ? Math.round((totalMinutes / started) * 10) / 10 : 0,
          avgWrongSubmits: started > 0 ? Math.round((totalWrongs / started) * 10) / 10 : 0,
        };
      }),
    );
    res.json(stats);
  }));

  return r;
}
