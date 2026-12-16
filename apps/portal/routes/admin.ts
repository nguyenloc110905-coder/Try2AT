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

  /** ADM-003 / OBS-009: Lab verification health status from health.json. */
  r.get('/health', (_req, res) => {
    res.json(labs.healthSnapshot());
  });

  return r;
}
