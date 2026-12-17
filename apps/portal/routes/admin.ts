import { randomBytes } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { revokeUserTokens, syncUserRoleClaim } from '../../../core/firebase.ts';
import { noteIsValid, unlockedLevel } from '../../../core/hints.ts';
import { mapPortalRoleToFirebaseClaim, normalizePortalRole } from '../../../core/identity.ts';
import { HttpError, type Authed, parse, wrap } from '../http.ts';
import type { PortalStore } from '../../../core/store.ts';
import { detectSharedSessionAccounts, resolveReviewItem } from '../anti-cheat.ts';
import type { LabsService } from '../labs-service.ts';
import { paginateItems } from '../pagination.ts';

const CreateInviteSchema = z.object({
  uid: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  role: z.enum(['student', 'staff']).optional(),
  singleUse: z.boolean().optional(),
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
const UpdateRoleSchema = z.object({
  role: z.enum(['student', 'staff', 'instructor', 'admin']),
});
const ResolveReviewSchema = z.object({
  status: z.enum(['reviewed', 'dismissed', 'confirmed']),
  resolutionNote: z.string().trim().max(2000).optional(),
});
const ModerateWriteupSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reviewNote: z.string().trim().max(1000).optional(),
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

  // API-057: GET /api/admin/users — danh sách người học kèm số bài đã giải, hỗ trợ tìm kiếm (?q=) và phân trang cursor.
  r.get(
    '/users',
    wrap(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      let users = await store.listUsers();
      if (q) {
        users = users.filter(
          (u) =>
            u.id.toLowerCase().includes(q) ||
            u.name.toLowerCase().includes(q) ||
            (u.handle && u.handle.toLowerCase().includes(q)) ||
            (u.organization && u.organization.toLowerCase().includes(q)),
        );
      }
      users.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || a.id.localeCompare(b.id));
      const visible = labs.visible();
      const rows = await Promise.all(
        users.map(async (u) => {
          const progresses = await Promise.all(visible.map((l) => store.getProgress(u.id, l.id)));
          const solvedCount = progresses.filter((p) => p.solvedAt).length;
          return { ...u, solvedCount };
        }),
      );
      const { page, wantsEnvelope } = paginateItems(
        rows,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : rows);
    }),
  );

  // API-058: GET /api/admin/users/:uid — chi tiết một người học: tiến độ, mức gợi ý, ghi chú và lịch sử nộp.
  r.get(
    '/users/:uid',
    wrap(async (req, res) => {
      const u = await store.getUser(req.params.uid);
      if (!u) throw new HttpError(404, 'không tìm thấy người học', 'not_found');
      const visible = labs.visible();
      const [progress, submissions] = await Promise.all([
        labs.myProgress(u.id),
        store.listSubmissions({ uid: u.id, limit: 50 }),
      ]);
      const notes: Record<string, string[]> = {};
      const hintLevels: Record<string, number> = {};
      await Promise.all(
        visible.map(async (l) => {
          const [labNotes, prog] = await Promise.all([
            store.listNotes(u.id, l.id),
            store.getProgress(u.id, l.id),
          ]);
          if (labNotes.length > 0) notes[l.id] = labNotes;
          const validCount = labNotes.filter(noteIsValid).length;
          hintLevels[l.id] = l.mode === 'capstone' ? -1 : unlockedLevel(prog, validCount);
        }),
      );
      res.json({ user: u, labs: progress.labs, submissions, notes, hintLevels });
    }),
  );

  // API-059: GET /api/admin/suspicious — hàng chờ xem xét (sắp theo thời gian, hỗ trợ phân trang cursor).
  r.get(
    '/suspicious',
    wrap(async (req, res) => {
      const statusFilter =
        typeof req.query.status === 'string' ? req.query.status.trim() : undefined;
      let reviews = (await store.listReviews()).sort((a, b) => b.ts - a.ts);
      if (statusFilter) {
        reviews = reviews.filter((item) => (item.status ?? 'pending') === statusFilter);
      }
      const { page, wantsEnvelope } = paginateItems(
        reviews,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : reviews);
    }),
  );

  // CHT-032: PATCH /api/admin/suspicious/:id — giảng viên xử lý mục xem xét với trạng thái & ghi chú trung lập.
  r.patch(
    '/suspicious/:id',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const body = parse(ResolveReviewSchema, req.body ?? {});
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
    }),
  );

  // CHT-016..020: GET /api/admin/anti-cheat/signals — tổng hợp tín hiệu bất thường (chỉ tham khảo, không tự phạt).
  r.get(
    '/anti-cheat/signals',
    wrap(async (_req, res) => {
      const users = await store.listUsers();
      const allSessions = (await Promise.all(users.map((u) => store.listSessions(u.id)))).flat();
      const sharedSessions = detectSharedSessionAccounts(allSessions);
      res.json({
        signals: labs.getAntiCheatSignals(),
        fastSolves: labs.getFastSolves(),
        sharedSessions,
      });
    }),
  );

  // HNT-043 / CHT-029: Kiểm duyệt writeup của người học trước khi hiển thị trong nhóm.
  r.get(
    '/writeups',
    wrap(async (req, res) => {
      const status =
        req.query.status === 'pending' ||
        req.query.status === 'approved' ||
        req.query.status === 'rejected'
          ? req.query.status
          : undefined;
      const labId = typeof req.query.labId === 'string' ? req.query.labId : undefined;
      const list = store.listCommunityWriteups
        ? await store.listCommunityWriteups({ status, labId })
        : [];
      res.json(list);
    }),
  );

  r.patch(
    '/writeups/:id',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const body = parse(ModerateWriteupSchema, req.body ?? {});
      if (!store.moderateCommunityWriteup) {
        throw new HttpError(501, 'Kho dữ liệu chưa hỗ trợ kiểm duyệt writeup.', 'not_implemented');
      }
      const updated = await store.moderateCommunityWriteup(String(req.params.id), {
        status: body.status,
        reviewedBy: actor.id,
        reviewedAt: Date.now(),
        reviewNote: body.reviewNote,
      });
      if (!updated) {
        throw new HttpError(404, 'Không tìm thấy writeup này.', 'not_found');
      }
      await store.addAuditLog?.({
        uid: actor.id,
        action: 'community_writeup_moderated',
        targetId: updated.id,
        metadata: { labId: updated.labId, authorUid: updated.uid, status: body.status },
        createdAt: Date.now(),
      });
      res.json(updated);
    }),
  );

  // GET /api/admin/audit-logs — nhật ký kiểm toán bảo mật với phân trang cursor (limit mặc định 20, tối đa 100).
  r.get(
    '/audit-logs',
    wrap(async (req, res) => {
      const all = store.listAuditLogs ? await store.listAuditLogs(500) : [];
      const { page } = paginateItems(all, req.query as Record<string, unknown>, res);
      res.json(page);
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
        code: randomBytes(12).toString('base64url'),
        uid: body.uid,
        name: body.name,
        role: body.role ?? ('student' as const),
        ...(body.singleUse ? { singleUse: true } : {}),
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
          code: randomBytes(12).toString('base64url'),
          uid: item.uid,
          name: item.name,
          role: item.role ?? ('student' as const),
          ...(item.singleUse ? { singleUse: true } : {}),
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

  /** AUT-049 / AUT-050: Vô hiệu hoá / mở lại tài khoản người học (thu hồi ngay phiên & token khi khoá). */
  r.post(
    '/users/:uid/disable',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const { disabled } = parse(DisableUserSchema, req.body ?? {});
      const targetUid = String(req.params.uid);
      if (disabled && actor.id === targetUid) {
        throw new HttpError(
          400,
          'Không thể tự vô hiệu hoá tài khoản của chính mình.',
          'cannot_disable_self',
        );
      }
      const target = await store.getUser(targetUid);
      if (!target) throw new HttpError(404, 'Không tìm thấy người dùng.', 'not_found');
      const next = { ...target, disabled };
      await store.putUser(next);
      let revokedSessions = 0;
      if (disabled) {
        if (store.revokeAllSessions) {
          revokedSessions = await store.revokeAllSessions(targetUid);
        } else {
          const sessions = await store.listSessions(targetUid);
          for (const s of sessions) {
            if (!s.revoked && (await store.revokeSession(targetUid, s.id))) revokedSessions += 1;
          }
        }
        await revokeUserTokens(targetUid);
      }
      await store.addAuditLog?.({
        uid: actor.id,
        action: disabled ? 'admin_disable_user' : 'admin_enable_user',
        targetId: targetUid,
        metadata: { disabled, revokedSessions },
        createdAt: Date.now(),
      });
      res.json({ ...next, revokedSessions });
    }),
  );

  /** AUT-030 / AUT-032: Đổi vai trò người dùng kèm đồng bộ Custom Claims, chặn tự hạ/tự nâng quyền. */
  r.patch(
    '/users/:uid/role',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const targetUid = String(req.params.uid);
      if (actor.id === targetUid) {
        throw new HttpError(
          400,
          'Không thể tự thay đổi vai trò của chính mình.',
          'self_role_change_forbidden',
        );
      }
      const { role } = parse(UpdateRoleSchema, req.body ?? {});
      const target = await store.getUser(targetUid);
      if (!target) throw new HttpError(404, 'Không tìm thấy người dùng.', 'not_found');
      const normalizedRole = normalizePortalRole(role);
      const claim = mapPortalRoleToFirebaseClaim(role);
      const next = { ...target, role: normalizedRole };
      await store.putUser(next);
      await syncUserRoleClaim(targetUid, claim);
      if (target.role !== normalizedRole) {
        await revokeUserTokens(targetUid);
      }
      await store.addAuditLog?.({
        uid: actor.id,
        action: 'admin_update_role',
        targetId: targetUid,
        metadata: { from: target.role, to: normalizedRole, claim },
        createdAt: Date.now(),
      });
      res.json({ ...next, claim });
    }),
  );

  /** AUT-051: Giảng viên xoá tài khoản và toàn bộ dữ liệu liên quan. */
  r.delete(
    '/users/:uid',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const targetUid = String(req.params.uid);
      if (actor.id === targetUid) {
        throw new HttpError(
          400,
          'Không thể tự xoá tài khoản quản trị tại đây.',
          'self_delete_forbidden',
        );
      }
      const target = await store.getUser(targetUid);
      if (!target) throw new HttpError(404, 'Không tìm thấy người dùng.', 'not_found');
      await store.deleteUserData(targetUid);
      await revokeUserTokens(targetUid);
      await store.addAuditLog?.({
        uid: actor.id,
        action: 'admin_delete_user',
        targetId: targetUid,
        createdAt: Date.now(),
      });
      res.json({ ok: true, id: targetUid });
    }),
  );

  /** ADM-013 / API-048 / CHT-016: Xem lịch sử mở gợi ý và giải nhanh bất thường. */
  r.get('/hints-history', (_req, res) => {
    res.json({ history: labs.getHintHistory(), fastSolves: labs.getFastSolves() });
  });

  /** HNT-034..HNT-037: Thống kê mức gợi ý trung bình, tỉ lệ mở L3 và cảnh báo lab vượt ngưỡng. */
  r.get(
    '/hints-analytics',
    wrap(async (req, res) => {
      const rawThreshold = Number(req.query.threshold);
      const threshold =
        Number.isFinite(rawThreshold) && rawThreshold > 0 && rawThreshold <= 1 ? rawThreshold : 0.5;
      res.json(await labs.hintAnalytics(threshold));
    }),
  );

  /** ADM-003 / OBS-009: Lab verification health status from health.json. */
  r.get('/health', (_req, res) => {
    res.json(labs.healthSnapshot());
  });

  return r;
}
