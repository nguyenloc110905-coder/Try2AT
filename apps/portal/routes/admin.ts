import { randomBytes } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError, type Authed, parse, wrap } from '../http.ts';
import type { PortalStore } from '../../../core/store.ts';
import type { LabsService } from '../labs-service.ts';

const CreateInviteSchema = z.object({
  uid: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  role: z.enum(['student', 'staff']).optional(),
  ttlHours: z
    .number()
    .positive()
    .max(24 * 90)
    .optional(),
});
const BulkInviteSchema = z.object({
  items: z.array(CreateInviteSchema).min(1).max(50),
});
const DisableUserSchema = z.object({
  disabled: z.boolean().default(true),
});

/** Nhóm endpoint giảng viên (`/api/admin/*`), bắt buộc đã đăng nhập với vai trò `staff`. */
export function adminRoutes(
  store: PortalStore,
  labs: LabsService,
  auth: RequestHandler,
  staff: RequestHandler,
) {
  const r = Router();
  r.use(auth, staff);

  // API-057: GET /api/admin/users — danh sách người học kèm số bài đã giải.
  r.get(
    '/users',
    wrap(async (_req, res) => {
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
    }),
  );

  // API-058: GET /api/admin/users/:uid — chi tiết một người học và tiến độ từng lab.
  r.get(
    '/users/:uid',
    wrap(async (req, res) => {
      const u = await store.getUser(req.params.uid);
      if (!u) throw new HttpError(404, 'không tìm thấy người học', 'not_found');
      const progress = await labs.myProgress(u.id);
      const submissions = await store.listSubmissions({ uid: u.id, limit: 50 });
      res.json({ user: u, labs: progress.labs, submissions });
    }),
  );

  // API-059: GET /api/admin/suspicious — hàng chờ nộp đáng ngờ.
  r.get(
    '/suspicious',
    wrap(async (_req, res) => {
      res.json(await store.listReviews());
    }),
  );

  // API-060: GET /api/admin/stats — thống kê độ khó theo từng lab.
  r.get(
    '/stats',
    wrap(async (_req, res) => {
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
    }),
  );

  /** AUT-041 / AUT-046 / AUT-048 / ADM-019..023: Quản lý lời mời có thời hạn và thu hồi. */
  r.get(
    '/invites',
    wrap(async (_req, res) => {
      res.json({ invites: await store.listInvites() });
    }),
  );

  r.post(
    '/invites',
    wrap(async (req, res) => {
      const creator = (req as Authed).user.id;
      const body = parse(CreateInviteSchema, req.body);
      const activeByCreator = (await store.listInvites()).filter(
        (i) => i.createdBy === creator && !i.revoked,
      );
      if (activeByCreator.length >= 50) {
        throw new HttpError(429, 'Đã đạt giới hạn 50 lời mời đang hoạt động.', 'invite_limit');
      }
      const now = Date.now();
      const inv = {
        code: randomBytes(9).toString('base64url'),
        uid: body.uid,
        name: body.name,
        role: body.role ?? ('student' as const),
        expiresAt: body.ttlHours ? now + Math.round(body.ttlHours * 3600_000) : undefined,
        createdAt: now,
        createdBy: creator,
      };
      await store.createInvite(inv);
      res.status(201).json(inv);
    }),
  );

  r.post(
    '/invites/bulk',
    wrap(async (req, res) => {
      const creator = (req as Authed).user.id;
      const { items } = parse(BulkInviteSchema, req.body);
      const activeCount = (await store.listInvites()).filter(
        (i) => i.createdBy === creator && !i.revoked,
      ).length;
      if (activeCount + items.length > 50) {
        throw new HttpError(429, 'Vượt quá giới hạn 50 lời mời đang hoạt động.', 'invite_limit');
      }
      const now = Date.now();
      const created = [];
      for (const item of items) {
        const inv = {
          code: randomBytes(9).toString('base64url'),
          uid: item.uid,
          name: item.name,
          role: item.role ?? ('student' as const),
          expiresAt: item.ttlHours ? now + Math.round(item.ttlHours * 3600_000) : undefined,
          createdAt: now,
          createdBy: creator,
        };
        await store.createInvite(inv);
        created.push(inv);
      }
      res.status(201).json({ invites: created });
    }),
  );

  r.delete(
    '/invites/:code',
    wrap(async (req, res) => {
      const ok = await store.revokeInvite(String(req.params.code));
      if (!ok) throw new HttpError(404, 'Không tìm thấy mã mời.');
      res.json({ ok: true });
    }),
  );

  r.post(
    '/invites/:code/resend',
    wrap(async (req, res) => {
      const existing = await store.getInvite(String(req.params.code));
      if (!existing || existing.revoked)
        throw new HttpError(404, 'Không tìm thấy mã mời còn hiệu lực.');
      const refreshed = { ...existing, expiresAt: Date.now() + 7 * 24 * 3600_000 };
      await store.createInvite(refreshed);
      res.json(refreshed);
    }),
  );

  /** AUT-049: Vô hiệu hoá / mở lại tài khoản người học. */
  r.post(
    '/users/:uid/disable',
    wrap(async (req, res) => {
      const { disabled } = parse(DisableUserSchema, req.body ?? {});
      const target = await store.getUser(String(req.params.uid));
      if (!target) throw new HttpError(404, 'Không tìm thấy người dùng.');
      const next = { ...target, disabled };
      await store.putUser(next);
      res.json(next);
    }),
  );

  /** ADM-013 / API-048 / CHT-016: Xem lịch sử mở gợi ý và giải nhanh bất thường. */
  r.get('/hints-history', (_req, res) => {
    res.json({ history: labs.getHintHistory(), fastSolves: labs.getFastSolves() });
  });

  /** ADM-015 / ADM-017: Đổi vai trò và xoá tài khoản người học. */
  r.post(
    '/users/:uid/role',
    wrap(async (req, res) => {
      const role: 'staff' | 'student' | null =
        req.body?.role === 'staff' ? 'staff' : req.body?.role === 'student' ? 'student' : null;
      if (!role) throw new HttpError(400, 'Vai trò không hợp lệ.');
      const target = await store.getUser(String(req.params.uid));
      if (!target) throw new HttpError(404, 'Không tìm thấy người dùng.');
      const next = { ...target, role };
      await store.putUser(next);
      res.json(next);
    }),
  );

  r.delete(
    '/users/:uid',
    wrap(async (req, res) => {
      await store.deleteUserData(String(req.params.uid));
      res.json({ ok: true });
    }),
  );

  /** ADM-025 / ADM-026: Xem chi tiết và đánh dấu đã xử lý mục đáng ngờ. */
  r.get(
    '/reviews/:idx',
    wrap(async (req, res) => {
      const list = await store.listReviews();
      const item = list[Number(req.params.idx)];
      if (!item) throw new HttpError(404, 'Không tìm thấy mục đáng ngờ.');
      res.json(item);
    }),
  );

  r.post(
    '/reviews/:idx/resolve',
    wrap(async (req, res) => {
      const ok = await store.resolveReview(Number(req.params.idx), String(req.body?.note ?? ''));
      if (!ok) throw new HttpError(404, 'Không tìm thấy mục đáng ngờ.');
      res.json({ ok: true });
    }),
  );

  /** ADM-003 / ADM-030 / ADM-031 / ADM-032 / VER-040: Quản lý xuất bản và trạng thái bộ kiểm lab. */
  r.get('/labs', (_req, res) => {
    res.json({ labs: labs.listAdminLabs() });
  });

  r.post('/labs/:id/publish', (req, res) => {
    res.json(labs.setLabPublished(String(req.params.id), Boolean(req.body?.published)));
  });

  r.post('/labs/:id/verify-status', (req, res) => {
    res.json(
      labs.setLabVerifyStatus(
        String(req.params.id),
        Boolean(req.body?.ok),
        String(req.body?.report ?? ''),
      ),
    );
  });

  /** ADM-043 / ADM-044: Hàng chờ duyệt writeup của người học. */
  r.get(
    '/writeups',
    wrap(async (req, res) => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      res.json({ writeups: await store.listWriteups(status) });
    }),
  );

  r.post(
    '/writeups/:id/review',
    wrap(async (req, res) => {
      const st =
        req.body?.status === 'approved'
          ? 'approved'
          : req.body?.status === 'rejected'
            ? 'rejected'
            : null;
      if (!st) throw new HttpError(400, 'Trạng thái duyệt không hợp lệ.');
      const ok = await store.reviewWriteup(String(req.params.id), st, String(req.body?.note ?? ''));
      if (!ok) throw new HttpError(404, 'Không tìm thấy writeup.');
      res.json({ ok: true });
    }),
  );

  /** ADM-045 / ADM-046: Xem và đánh dấu đã xử lý phản hồi người học. */
  r.get(
    '/feedback',
    wrap(async (_req, res) => {
      res.json({ feedback: await store.listFeedback() });
    }),
  );

  r.post(
    '/feedback/:id/resolve',
    wrap(async (req, res) => {
      const ok = await store.resolveFeedback(String(req.params.id), String(req.body?.note ?? ''));
      if (!ok) throw new HttpError(404, 'Không tìm thấy phản hồi.');
      res.json({ ok: true });
    }),
  );

  /** ADM-037 / ADM-038 / ADM-039 / ADM-041 / ADM-042: Điều khiển chế độ bảo trì và dừng khẩn cấp. */
  let maintenanceMode = false;
  let labsEmergencyStopped = false;

  r.get('/system', (_req, res) => {
    res.json({ maintenanceMode, labsEmergencyStopped, runningInstances: [], queue: [] });
  });

  r.post('/system/maintenance', (req, res) => {
    maintenanceMode = Boolean(req.body?.enabled);
    res.json({ maintenanceMode });
  });

  r.post('/system/stop-all', (_req, res) => {
    labsEmergencyStopped = true;
    res.json({ ok: true, labsEmergencyStopped });
  });

  return r;
}
