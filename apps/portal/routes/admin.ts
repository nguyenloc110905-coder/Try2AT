import { createHash, randomBytes } from 'node:crypto';
import { inviteStatus } from '@try2at/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { SessionCache } from '../../../core/distributed-cache.ts';
import {
  deleteFirebaseAuthUser,
  revokeUserTokens,
  syncUserRoleClaim,
} from '../../../core/firebase.ts';
import { emptyProgress, noteIsValid, unlockedLevel, type Progress } from '../../../core/hints.ts';
import {
  firebaseUidsFromIdentityKeys,
  mapPortalRoleToFirebaseClaim,
  normalizePortalRole,
} from '../../../core/identity.ts';
import { HttpError, type Authed, parse, wrap } from '../http.ts';
import type { InviteRecord, NoteEntry, PortalStore, User } from '../../../core/store.ts';
import {
  NEUTRAL_SIGNAL_SUMMARIES,
  detectSharedSessionAccounts,
  resolveReviewItem,
} from '../anti-cheat.ts';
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
const InviteLineSchema = z.number().int().positive().optional();
const BulkInviteItemSchema = z.union([
  CreateInviteSchema.extend({ line: InviteLineSchema, email: z.never().optional() }),
  CreateInviteSchema.omit({ uid: true }).extend({
    email: z.string().trim().email().max(254),
    line: InviteLineSchema,
    uid: z.never().optional(),
  }),
]);
const BulkInviteSchema = z.object({ items: z.array(BulkInviteItemSchema).min(1).max(50) });

function inviteUidForEmail(raw: string) {
  const email = raw.toLowerCase();
  return email.length <= 64 && !email.includes('/')
    ? email
    : `email_${createHash('sha256').update(email).digest('base64url')}`;
}
const ResendInviteSchema = z.object({
  rotateCode: z.boolean().optional(),
  ttlHours: z
    .number()
    .positive()
    .max(24 * 90)
    .optional(),
});
const DisableUserSchema = z.object({
  disabled: z.boolean().default(true),
});

function countActiveInvites(invites: InviteRecord[], creator: string, now: number) {
  return invites.filter(
    (invite) => invite.createdBy === creator && inviteStatus(invite, now) === 'active',
  ).length;
}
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
const MaintenanceSchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(['banner', 'lock']).optional(),
  message: z.string().trim().max(500).optional(),
  eta: z.string().trim().max(120).nullable().optional(),
});
const PublishLabSchema = z.object({
  published: z.boolean(),
});
const ExtendInstanceSchema = z.object({
  minutes: z.number().int().min(5).max(30).default(15),
});
const ResolveFeedbackSchema = z.object({
  resolved: z.boolean(),
  resolutionNote: z.string().trim().max(1000).optional(),
});
const RevokeCertificateSchema = z.object({
  reason: z.string().trim().min(3).max(400).default('Revoked by academy administrator'),
});

/** ADM-050: Explicit allowlist serializer so admin endpoints never leak excess user fields. */
function sanitizeAdminUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    disabled: Boolean(u.disabled),
    ...(u.handle ? { handle: u.handle } : {}),
    ...(u.organization ? { organization: u.organization } : {}),
    ...(u.country ? { country: u.country } : {}),
    ...(u.createdAt !== undefined ? { createdAt: u.createdAt } : {}),
    ...(u.lastLoginAt !== undefined ? { lastLoginAt: u.lastLoginAt } : {}),
    ...(u.invitedBy ? { invitedBy: u.invitedBy } : {}),
    ...(u.rulesAcceptedAt !== undefined ? { rulesAcceptedAt: u.rulesAcceptedAt } : {}),
    ...(u.rulesVersion ? { rulesVersion: u.rulesVersion } : {}),
  };
}

/** RFC-4180 CSV cell escaping with spreadsheet formula-injection neutralization (ADM-018). */
function csvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCohortTimeline(
  events: ReadonlyArray<{ type: string; uid: string; ts: number }>,
  days = 14,
) {
  const now = new Date();
  const buckets: {
    date: string;
    label: string;
    solves: number;
    launches: number;
    activeLearners: number;
  }[] = [];
  const byDate = new Map<string, { solves: number; launches: number; learners: Set<string> }>();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    byDate.set(iso, { solves: 0, launches: 0, learners: new Set<string>() });
    buckets.push({
      date: iso,
      label: iso.slice(5),
      solves: 0,
      launches: 0,
      activeLearners: 0,
    });
  }

  for (const ev of events) {
    const iso = new Date(ev.ts).toISOString().slice(0, 10);
    const slot = byDate.get(iso);
    if (!slot) continue;
    if (ev.type === 'solve') slot.solves += 1;
    if (ev.type === 'launch') slot.launches += 1;
    slot.learners.add(ev.uid);
  }

  return buckets.map((b) => {
    const slot = byDate.get(b.date)!;
    return {
      ...b,
      solves: slot.solves,
      launches: slot.launches,
      activeLearners: slot.learners.size,
    };
  });
}

/** Nhóm endpoint giảng viên (`/api/admin/*`), bắt buộc đã đăng nhập với vai trò `staff`. */
export function adminRoutes(
  store: PortalStore,
  labs: LabsService,
  auth: RequestHandler,
  staff: RequestHandler,
  sessionCache?: SessionCache,
) {
  const r = Router();
  r.use(auth, staff);

  // ADM-002 / ADM-004 / ADM-005 / ADM-006: GET /api/admin/overview — dashboard overview KPIs & feeds (O(Progress), zero N+1 reads).
  r.get(
    '/overview',
    wrap(async (_req, res) => {
      const [users, allProgress, reviews, events, writeups, maintenance, unresolvedItems] =
        await Promise.all([
          store.listUsers(),
          store.listAllProgress(),
          store.listReviews(),
          store.listEvents(1000),
          store.listAllCommunityWriteups({ status: 'pending' }),
          labs.getMaintenanceStateAsync(),
          labs.listAdminFeedbackAsync({ resolved: false }),
        ]);
      const hintData = await labs.hintAnalytics(0.5, { users, allProgress });
      const nameMap = new Map(users.map((u) => [u.id, u.name]));
      const students = users.filter((u) => u.role === 'student');
      const studentIds = new Set(students.map((u) => u.id));
      const activeStudents = students.filter((u) => !u.disabled);
      const disabledUsers = users.filter((u) => u.disabled).length;
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const allCatalog = labs.allCatalogSpecs();
      const health = labs.healthSnapshot();
      const latestCheck = health.labs.reduce((latest, lab) => {
        const checkedAt = lab.checkedAt ? Date.parse(lab.checkedAt) : Number.NaN;
        return Number.isFinite(checkedAt) ? Math.max(latest, checkedAt) : latest;
      }, Number.NEGATIVE_INFINITY);
      const instances = labs.listAdminInstances();
      const unresolvedFeedback = unresolvedItems.length;

      let totalStarted = 0;
      let totalSolves = 0;
      for (const entry of allProgress) {
        if (!studentIds.has(entry.uid) || !visibleIds.has(entry.labId)) continue;
        if (entry.progress.firstOpenAt) totalStarted += 1;
        if (entry.progress.solvedAt) totalSolves += 1;
      }

      const overallSolveRate =
        totalStarted > 0 ? Math.round((totalSolves / totalStarted) * 100) / 100 : 0;

      const sortedReviews = [...reviews].sort((a, b) => b.ts - a.ts);
      const pendingSuspicious = sortedReviews.filter(
        (item) => (item.status ?? 'pending') === 'pending',
      ).length;
      const recentSuspicious = sortedReviews.slice(0, 5).map((item) => ({
        id: item.id ?? `${item.uid}_${item.labId}_${item.ts}`,
        uid: item.uid,
        submitter: nameMap.get(item.uid) ?? item.uid,
        ownerUid: item.ownerUid,
        owner: item.ownerUid ? (nameMap.get(item.ownerUid) ?? item.ownerUid) : '',
        labId: item.labId,
        ts: item.ts,
        status: item.status ?? 'pending',
        signalType: item.signalType ?? 'cross_user_flag',
        summary: item.summary ?? NEUTRAL_SIGNAL_SUMMARIES[item.signalType ?? 'cross_user_flag'],
      }));

      const highL3Labs = [...hintData.labs]
        .sort((a, b) => b.l3Rate - a.l3Rate || b.startedCount - a.startedCount)
        .slice(0, 10);

      res.json({
        metrics: {
          totalUsers: users.length,
          totalStudents: students.length,
          activeStudents: activeStudents.length,
          disabledUsers,
          publishedLabs: visible.length,
          totalLabs: allCatalog.length,
          totalSolves,
          overallSolveRate,
          runningInstances: instances.totalRunning,
          queuedInstances: instances.totalQueued,
          failingVerifiers: health.failing,
          passingVerifiers: health.passing,
          untestedVerifiers: health.unverified,
          pendingSuspicious,
          pendingWriteups: writeups.length,
          unresolvedFeedback,
        },
        maintenance,
        recentSuspicious,
        highL3Labs,
        cohortTimeline: buildCohortTimeline(events, 14),
        health: {
          total: health.total,
          passing: health.passing,
          failing: health.failing,
          unverified: health.unverified,
          latestCheckAt: Number.isFinite(latestCheck) ? latestCheck : null,
        },
      });
    }),
  );

  // Maintenance mode controls (GET + POST /api/admin/maintenance).
  r.get(
    '/maintenance',
    wrap(async (_req, res) => {
      res.json(await labs.getMaintenanceStateAsync());
    }),
  );

  r.post(
    '/maintenance',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const body = parse(MaintenanceSchema, req.body ?? {});
      const next = await labs.setMaintenanceState(body, actor.id);
      res.json(next);
    }),
  );

  // ADM-029..036: Lab operations catalog, publish override, verifier trigger, emergency stop-all.
  r.get(
    '/labs',
    wrap(async (_req, res) => {
      res.json(await labs.listAdminLabs());
    }),
  );

  r.post(
    '/labs/stop-all',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      res.json(await labs.stopAllAdminInstances(actor.id));
    }),
  );

  r.patch(
    '/labs/:id/publish',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const body = parse(PublishLabSchema, req.body ?? {});
      res.json(await labs.setLabPublishOverride(String(req.params.id), body.published, actor.id));
    }),
  );

  r.post(
    '/labs/:id/verify',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      res.json(await labs.runLabHealthCheck(String(req.params.id), actor.id));
    }),
  );

  // ADM-037..040: Active & queued instances monitoring and control.
  r.get(
    '/instances',
    wrap(async (_req, res) => {
      const users = await store.listUsers();
      const nameMap = new Map(users.map((u) => [u.id, u.name]));
      const snap = labs.listAdminInstances();
      res.json({
        ...snap,
        running: snap.running.map((i) => ({ ...i, userName: nameMap.get(i.uid) ?? i.uid })),
        queued: snap.queued.map((i) => ({ ...i, userName: nameMap.get(i.uid) ?? i.uid })),
      });
    }),
  );

  r.post(
    '/instances/:id/stop',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      res.json(await labs.stopAdminInstance(String(req.params.id), actor.id));
    }),
  );

  r.post(
    '/instances/:id/extend',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const body = parse(ExtendInstanceSchema, req.body ?? {});
      res.json(await labs.extendAdminInstance(String(req.params.id), body.minutes, actor.id));
    }),
  );

  // API-057 / ADM-007..009: GET /api/admin/users — searchable, filterable, paginated learner list.
  r.get(
    '/users',
    wrap(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim() : '';
      const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const [allUsers, allProgress] = await Promise.all([
        store.listUsers(),
        store.listAllProgress(),
      ]);
      let users = allUsers;
      if (q) {
        users = users.filter(
          (u) =>
            u.id.toLowerCase().includes(q) ||
            u.name.toLowerCase().includes(q) ||
            (u.handle && u.handle.toLowerCase().includes(q)) ||
            (u.organization && u.organization.toLowerCase().includes(q)),
        );
      }
      if (roleFilter === 'student' || roleFilter === 'staff') {
        users = users.filter((u) => u.role === roleFilter);
      }
      if (statusFilter === 'disabled') {
        users = users.filter((u) => Boolean(u.disabled));
      } else if (statusFilter === 'active') {
        users = users.filter((u) => !u.disabled);
      }
      users.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || a.id.localeCompare(b.id));
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const aggByUser = new Map<string, { solvedCount: number; activeMinutes: number }>();
      for (const entry of allProgress) {
        if (!visibleIds.has(entry.labId)) continue;
        let agg = aggByUser.get(entry.uid);
        if (!agg) {
          agg = { solvedCount: 0, activeMinutes: 0 };
          aggByUser.set(entry.uid, agg);
        }
        if (entry.progress.solvedAt) agg.solvedCount += 1;
        agg.activeMinutes += entry.progress.activeMinutes;
      }
      const rows = users.map((u) => {
        const agg = aggByUser.get(u.id);
        return {
          ...sanitizeAdminUser(u),
          solvedCount: agg?.solvedCount ?? 0,
          activeMinutes: Math.round(agg?.activeMinutes ?? 0),
        };
      });
      const { page, wantsEnvelope } = paginateItems(
        rows,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : rows);
    }),
  );

  // ADM-018: GET /api/admin/users/export.csv — class-wide learner progress CSV export (O(Progress), zero N+1 reads).
  r.get(
    '/users/export.csv',
    wrap(async (_req, res) => {
      const [users, allProgress] = await Promise.all([store.listUsers(), store.listAllProgress()]);
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const aggByUser = new Map<
        string,
        { solvedCount: number; activeMinutes: number; wrongSubmits: number }
      >();
      for (const entry of allProgress) {
        if (!visibleIds.has(entry.labId)) continue;
        let agg = aggByUser.get(entry.uid);
        if (!agg) {
          agg = { solvedCount: 0, activeMinutes: 0, wrongSubmits: 0 };
          aggByUser.set(entry.uid, agg);
        }
        if (entry.progress.solvedAt) agg.solvedCount += 1;
        agg.activeMinutes += entry.progress.activeMinutes;
        agg.wrongSubmits += entry.progress.wrongSubmits;
      }
      const header = [
        'uid',
        'name',
        'role',
        'status',
        'solved_count',
        'total_labs',
        'active_minutes',
        'wrong_submits',
        'last_login_at',
      ];
      const lines = [header.join(',')];
      for (const u of users) {
        const agg = aggByUser.get(u.id);
        const solvedCount = agg?.solvedCount ?? 0;
        const activeMinutes = Math.round(agg?.activeMinutes ?? 0);
        const wrongSubmits = agg?.wrongSubmits ?? 0;
        lines.push(
          [
            u.id,
            u.name,
            u.role,
            u.disabled ? 'disabled' : 'active',
            solvedCount,
            visible.length,
            activeMinutes,
            wrongSubmits,
            u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : '',
          ]
            .map(csvCell)
            .join(','),
        );
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="try2at-learners-progress.csv"');
      res.send('\uFEFF' + lines.join('\r\n'));
    }),
  );

  // ADM-018: GET /api/admin/users/:uid/export.csv — single learner per-lab progress CSV export.
  r.get(
    '/users/:uid/export.csv',
    wrap(async (req, res) => {
      const u = await store.getUser(req.params.uid);
      if (!u) throw new HttpError(404, 'không tìm thấy người học', 'not_found');
      const [progress, userProgressEntries] = await Promise.all([
        labs.myProgress(u.id),
        store.listUserProgress(u.id),
      ]);
      const progByLab = new Map(userProgressEntries.map((e) => [e.labId, e.progress]));
      const visible = labs.visible();
      const hintLevels: Record<string, number> = {};
      await Promise.all(
        visible.map(async (l) => {
          const prog = progByLab.get(l.id) ?? emptyProgress();
          const labNotes = prog.firstOpenAt ? await store.listNotes(u.id, l.id) : [];
          const validCount = labNotes.filter(noteIsValid).length;
          hintLevels[l.id] = l.mode === 'capstone' ? -1 : unlockedLevel(prog, validCount);
        }),
      );
      const header = [
        'uid',
        'name',
        'lab_id',
        'chapter',
        'title',
        'status',
        'hint_level',
        'wrong_submits',
        'active_minutes',
        'solved_at',
      ];
      const lines = [header.join(',')];
      for (const l of progress.labs) {
        lines.push(
          [
            u.id,
            u.name,
            l.id,
            l.chapter,
            l.title,
            l.solved ? 'solved' : l.started ? 'in_progress' : 'not_started',
            hintLevels[l.id] ?? 0,
            l.wrongSubmits,
            Math.round(l.activeMinutes * 10) / 10,
            l.solvedAt ? new Date(l.solvedAt).toISOString() : '',
          ]
            .map(csvCell)
            .join(','),
        );
      }
      const safeUid = u.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="try2at-progress-${safeUid}.csv"`);
      res.send('\uFEFF' + lines.join('\r\n'));
    }),
  );

  // API-058 / ADM-010..014: GET /api/admin/users/:uid — learner detail, labs, notes w/ revisions, hints, submissions.
  r.get(
    '/users/:uid',
    wrap(async (req, res) => {
      const u = await store.getUser(req.params.uid);
      if (!u) throw new HttpError(404, 'không tìm thấy người học', 'not_found');
      const visible = labs.visible();
      const [progress, allSubmissions, userProgressEntries] = await Promise.all([
        labs.myProgress(u.id),
        store.listSubmissions({ uid: u.id, limit: 200 }),
        store.listUserProgress(u.id),
      ]);
      const progByLab = new Map(userProgressEntries.map((e) => [e.labId, e.progress]));
      const notes: Record<string, string[]> = {};
      const noteEntries: Record<string, NoteEntry[]> = {};
      const hintLevels: Record<string, number> = {};
      await Promise.all(
        visible.map(async (l) => {
          const prog = progByLab.get(l.id) ?? emptyProgress();
          const [labNotes, entries] = await Promise.all([
            store.listNotes(u.id, l.id),
            store.listNoteEntries ? store.listNoteEntries(u.id, l.id) : Promise.resolve([]),
          ]);
          if (labNotes.length > 0) notes[l.id] = labNotes;
          if (entries.length > 0) noteEntries[l.id] = entries;
          const validCount = labNotes.filter(noteIsValid).length;
          hintLevels[l.id] = l.mode === 'capstone' ? -1 : unlockedLevel(prog, validCount);
        }),
      );
      const hintHistory = labs.getHintHistory().filter((h) => h.uid === u.id);
      const subPage = Math.max(1, Number(req.query.subPage) || 1);
      const subLimit = Math.min(100, Math.max(1, Number(req.query.subLimit) || 50));
      const subOffset = (subPage - 1) * subLimit;
      const submissions = allSubmissions.slice(subOffset, subOffset + subLimit);

      res.json({
        user: sanitizeAdminUser(u),
        labs: progress.labs,
        submissions,
        totalSubmissions: allSubmissions.length,
        notes,
        noteEntries,
        hintLevels,
        hintHistory,
      });
    }),
  );

  // API-059 / ADM-024: GET /api/admin/suspicious — neutral review queue (supports ?status=open|pending|reviewed|dismissed|confirmed).
  r.get(
    '/suspicious',
    wrap(async (req, res) => {
      const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : undefined;
      const statusFilter = rawStatus === 'open' ? 'pending' : rawStatus;
      const users = await store.listUsers();
      const nameMap = new Map(users.map((u) => [u.id, u.name]));
      let reviews = (await store.listReviews())
        .sort((a, b) => b.ts - a.ts)
        .map((item) => ({
          ...item,
          status: item.status ?? 'pending',
          signalType: item.signalType ?? 'cross_user_flag',
          summary: item.summary ?? NEUTRAL_SIGNAL_SUMMARIES[item.signalType ?? 'cross_user_flag'],
          submitter: nameMap.get(item.uid) ?? item.uid,
          owner: item.ownerUid ? (nameMap.get(item.ownerUid) ?? item.ownerUid) : '',
        }));
      if (statusFilter && statusFilter !== 'all') {
        reviews = reviews.filter((item) => item.status === statusFilter);
      }
      const { page, wantsEnvelope } = paginateItems(
        reviews,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : reviews);
    }),
  );

  // ADM-025: GET /api/admin/suspicious/:id — detailed context with side-by-side submission history.
  r.get(
    '/suspicious/:id',
    wrap(async (req, res) => {
      const targetId = String(req.params.id);
      const reviews = await store.listReviews();
      const item = reviews.find((x) => x.id === targetId);
      if (!item) {
        throw new HttpError(404, 'Không tìm thấy mục xem xét này.', 'not_found');
      }
      const [submitterUser, ownerUser, submitterSubs, ownerSubs] = await Promise.all([
        store.getUser(item.uid),
        item.ownerUid ? store.getUser(item.ownerUid) : Promise.resolve(null),
        store.listSubmissions({ uid: item.uid, labId: item.labId, limit: 25 }),
        item.ownerUid
          ? store.listSubmissions({ uid: item.ownerUid, labId: item.labId, limit: 25 })
          : Promise.resolve([]),
      ]);
      res.json({
        review: {
          ...item,
          status: item.status ?? 'pending',
          signalType: item.signalType ?? 'cross_user_flag',
          summary: item.summary ?? NEUTRAL_SIGNAL_SUMMARIES[item.signalType ?? 'cross_user_flag'],
          submitter: submitterUser?.name ?? item.uid,
          owner: ownerUser?.name ?? item.ownerUid ?? '',
        },
        submitter: submitterUser ? sanitizeAdminUser(submitterUser) : null,
        owner: ownerUser ? sanitizeAdminUser(ownerUser) : null,
        submitterSubmissions: submitterSubs.map((s) => ({
          uid: s.uid,
          labId: s.labId,
          correct: s.correct,
          ts: s.ts,
          mismatchReason: s.mismatchReason ?? null,
        })),
        ownerSubmissions: ownerSubs.map((s) => ({
          uid: s.uid,
          labId: s.labId,
          correct: s.correct,
          ts: s.ts,
          mismatchReason: s.mismatchReason ?? null,
        })),
      });
    }),
  );

  // CHT-032 / ADM-026: PATCH /api/admin/suspicious/:id — resolve review item with neutral note & audit trail.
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

  // CHT-016..020: GET /api/admin/anti-cheat/signals — advisory telemetry signals (never auto-punishes).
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

  // HNT-043 / CHT-029 / ADM-043..044: Moderate learner community writeups.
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
      const users = await store.listUsers();
      const nameMap = new Map(users.map((u) => [u.id, u.name]));
      const list = await store.listAllCommunityWriteups({ status, labId });
      res.json(list.map((w) => ({ ...w, authorName: nameMap.get(w.uid) ?? w.uid })));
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
        metadata: {
          labId: updated.labId,
          authorUid: updated.uid,
          status: body.status,
          ...(body.reviewNote ? { reviewNote: body.reviewNote } : {}),
        },
        createdAt: Date.now(),
      });
      res.json(updated);
    }),
  );

  // ADM-045 / ADM-046: Learner feedback queue & resolution.
  r.get(
    '/feedback',
    wrap(async (req, res) => {
      const resolvedParam = req.query.resolved;
      const resolvedFilter =
        resolvedParam === 'true' ? true : resolvedParam === 'false' ? false : undefined;
      const labId =
        typeof req.query.labId === 'string' && req.query.labId.trim()
          ? req.query.labId.trim()
          : undefined;
      const [users, rawFeedback] = await Promise.all([
        store.listUsers(),
        labs.listAdminFeedbackAsync({ resolved: resolvedFilter, labId }),
      ]);
      const nameMap = new Map(users.map((u) => [u.id, u.name]));
      const specsById = new Map(labs.allCatalogSpecs().map((l) => [l.id, l.title]));
      const items = rawFeedback.map((f) => ({
        ...f,
        userName: nameMap.get(f.uid) ?? f.uid,
        labTitle: specsById.get(f.labId) ?? f.labId,
      }));
      const { page, wantsEnvelope } = paginateItems(
        items,
        req.query as Record<string, unknown>,
        res,
      );
      res.json(wantsEnvelope ? page : items);
    }),
  );

  r.patch(
    '/feedback/:id',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const body = parse(ResolveFeedbackSchema, req.body ?? {});
      const updated = await labs.resolveAdminFeedback(
        String(req.params.id),
        actor.id,
        body.resolved,
        body.resolutionNote,
      );
      if (!updated) {
        throw new HttpError(404, 'Không tìm thấy phản hồi này.', 'not_found');
      }
      res.json(updated);
    }),
  );

  // GET /api/admin/audit-logs — filterable, cursor-paginated security & admin audit trail.
  r.get(
    '/audit-logs',
    wrap(async (req, res) => {
      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const uidFilter = typeof req.query.uid === 'string' ? req.query.uid.trim().toLowerCase() : '';
      let all = store.listAuditLogs ? await store.listAuditLogs(500) : [];
      if (actionFilter && actionFilter !== 'all') {
        all = all.filter((e) => e.action === actionFilter);
      }
      if (uidFilter) {
        all = all.filter(
          (e) =>
            e.uid.toLowerCase().includes(uidFilter) ||
            (e.targetId && e.targetId.toLowerCase().includes(uidFilter)),
        );
      }
      const { page } = paginateItems(all, req.query as Record<string, unknown>, res);
      res.json(page);
    }),
  );

  // API-060: GET /api/admin/stats — thống kê độ khó theo từng lab (O(Progress), zero N+1 reads).
  r.get(
    '/stats',
    wrap(async (_req, res) => {
      const [users, allProgress] = await Promise.all([store.listUsers(), store.listAllProgress()]);
      const studentIds = new Set(users.filter((u) => u.role === 'student').map((u) => u.id));
      const visible = labs.visible();
      const byLab = new Map<string, Progress[]>();
      for (const entry of allProgress) {
        if (!studentIds.has(entry.uid)) continue;
        let list = byLab.get(entry.labId);
        if (!list) {
          list = [];
          byLab.set(entry.labId, list);
        }
        list.push(entry.progress);
      }
      const stats = visible.map((l) => {
        const progresses = byLab.get(l.id) ?? [];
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
      });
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
      const now = Date.now();
      if (countActiveInvites(await store.listInvites(), creator, now) >= 50) {
        throw new HttpError(429, 'Đã đạt giới hạn 50 lời mời đang hoạt động.', 'invite_limit');
      }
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
      await store.addAuditLog?.({
        uid: creator,
        action: 'admin_invite_created',
        targetId: inv.uid,
        metadata: { role: inv.role, singleUse: Boolean(inv.singleUse) },
        createdAt: now,
      });
      res.status(201).json(inv);
    }),
  );

  r.post(
    '/invites/bulk',
    wrap(async (req, res) => {
      const creator = (req as Authed).user.id;
      const body = parse(BulkInviteSchema, req.body);
      const seenUids = new Map<string, number>();
      const items = body.items.map((item, index) => {
        const uid = item.email === undefined ? item.uid : inviteUidForEmail(item.email);
        const line = item.line ?? index + 1;
        const firstLine = seenUids.get(uid);
        if (firstLine !== undefined) {
          throw new HttpError(
            400,
            `Dòng ${line} trùng học viên ở dòng ${firstLine}.`,
            'duplicate_invitee',
          );
        }
        seenUids.set(uid, line);
        return { ...item, uid };
      });
      const now = Date.now();
      const activeCount = countActiveInvites(await store.listInvites(), creator, now);
      if (activeCount + items.length > 50) {
        throw new HttpError(429, 'Vượt quá giới hạn 50 lời mời đang hoạt động.', 'invite_limit');
      }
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
      await store.addAuditLog?.({
        uid: creator,
        action: 'admin_invite_bulk_created',
        targetId: 'bulk',
        metadata: { count: created.length },
        createdAt: now,
      });
      res.status(201).json({ invites: created });
    }),
  );

  r.delete(
    '/invites/:code',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const code = String(req.params.code);
      const existing = await store.getInvite(code);
      const ok = await store.revokeInvite(code);
      if (!ok) throw new HttpError(404, 'Không tìm thấy mã mời.');
      await store.addAuditLog?.({
        uid: actor.id,
        action: 'admin_invite_revoked',
        targetId: existing?.uid ?? 'invite',
        createdAt: Date.now(),
      });
      res.json({ ok: true });
    }),
  );

  r.post(
    '/invites/:code/resend',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const code = String(req.params.code);
      const body = parse(ResendInviteSchema, req.body ?? {});
      const existing = await store.getInvite(code);
      if (!existing || existing.revoked)
        throw new HttpError(404, 'Không tìm thấy mã mời còn hiệu lực.');
      const now = Date.now();
      const ttlMs = (body.ttlHours ?? 7 * 24) * 3600_000;
      if (body.rotateCode) {
        await store.revokeInvite(code);
        const replacement = {
          ...existing,
          code: randomBytes(12).toString('base64url'),
          revoked: false,
          usedAt: undefined,
          usedBy: undefined,
          expiresAt: now + ttlMs,
          createdAt: now,
          createdBy: actor.id,
        };
        await store.createInvite(replacement);
        await store.addAuditLog?.({
          uid: actor.id,
          action: 'admin_invite_resent',
          targetId: existing.uid,
          metadata: { rotated: true },
          createdAt: now,
        });
        return void res.json(replacement);
      }
      const refreshed = { ...existing, expiresAt: now + ttlMs };
      await store.createInvite(refreshed);
      await store.addAuditLog?.({
        uid: actor.id,
        action: 'admin_invite_resent',
        targetId: existing.uid,
        metadata: { rotated: false },
        createdAt: now,
      });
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
        const userSessions = await store.listSessions(targetUid);
        if (store.revokeAllSessions) {
          revokedSessions = await store.revokeAllSessions(targetUid);
        } else {
          for (const s of userSessions) {
            if (!s.revoked && (await store.revokeSession(targetUid, s.id))) revokedSessions += 1;
          }
        }
        await sessionCache?.invalidateMany(userSessions.map((s) => s.id));
        await revokeUserTokens(targetUid);
      }
      await store.addAuditLog?.({
        uid: actor.id,
        action: disabled ? 'admin_disable_user' : 'admin_enable_user',
        targetId: targetUid,
        metadata: { disabled, revokedSessions },
        createdAt: Date.now(),
      });
      res.json({ ...sanitizeAdminUser(next), revokedSessions });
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
      res.json({ ...sanitizeAdminUser(next), claim });
    }),
  );

  /** Finish an interrupted deletion while keeping the account fenced from sign-in. */
  r.post(
    '/users/:uid/complete-deletion',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const targetUid = parse(
        z
          .string()
          .trim()
          .min(1)
          .max(128)
          .regex(/^[^/]+$/),
        req.params.uid,
      );
      const deletion = await store.claimAccountDeletionRecovery(targetUid);
      if (deletion.status === 'profile_exists') {
        throw new HttpError(
          409,
          'Hồ sơ đã được khôi phục. Không thể dùng thao tác hoàn tất này.',
          'account_still_exists',
        );
      }
      if (deletion.status === 'not_found') {
        if (await store.getUser(targetUid)) {
          throw new HttpError(
            409,
            'Hồ sơ vẫn còn. Không có yêu cầu xóa dang dở.',
            'account_still_exists',
          );
        }
        throw new HttpError(404, 'Không tìm thấy yêu cầu xóa cần hoàn tất.', 'not_found');
      }
      if (deletion.status === 'owns_organizations') {
        throw new HttpError(
          409,
          'Hãy chuyển quyền sở hữu tổ chức trước khi xóa tài khoản.',
          'organization_ownership_transfer_required',
        );
      }
      if (deletion.status !== 'started') {
        throw new HttpError(409, 'Không thể tiếp tục xóa lúc này.', 'account_deletion_in_progress');
      }
      let completed = false;
      let failure: HttpError | null = null;
      try {
        const sessions = await store.listSessions(targetUid);
        const keys = store.listUserIdentities
          ? await store.listUserIdentities(targetUid)
          : (await store.exportUserData(targetUid)).identities;
        await store.deleteUserData(targetUid, { preserveIdentities: true });
        await sessionCache?.invalidateMany(sessions.map((session) => session.id));
        for (const firebaseUid of firebaseUidsFromIdentityKeys(keys)) {
          await revokeUserTokens(firebaseUid);
          if (!(await deleteFirebaseAuthUser(firebaseUid)))
            throw new Error('Firebase cleanup failed');
        }
        await store.deleteUserIdentities(targetUid);
        const anonymizedUid = `deleted_${createHash('sha256').update(targetUid).digest('hex').slice(0, 8)}`;
        await store.anonymizeUserAuditLogs?.(targetUid, anonymizedUid);
        await store.addAuditLog?.({
          uid: actor.id,
          action: 'admin_complete_account_deletion',
          targetId: anonymizedUid,
          createdAt: Date.now(),
        });
        completed = true;
      } catch {
        failure = new HttpError(
          503,
          'Không thể hoàn tất xóa tài khoản. Hãy thử lại sau.',
          'account_deletion_incomplete',
        );
      }
      try {
        await store.finishAccountDeletion(targetUid, completed, { recovery: true });
      } catch {
        failure = new HttpError(
          503,
          'Không thể lưu trạng thái xóa. Hãy kiểm tra trước khi thử lại.',
          'account_deletion_status_unknown',
        );
      }
      if (failure) throw failure;
      res.json({ ok: true });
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
      const deletion = await store.beginAccountDeletion(targetUid);
      if (deletion.status === 'owns_organizations') {
        throw new HttpError(
          409,
          'Hãy chuyển quyền sở hữu tổ chức trước khi xóa tài khoản.',
          'organization_ownership_transfer_required',
          { organizations: deletion.organizations },
        );
      }
      if (deletion.status === 'in_progress') {
        throw new HttpError(409, 'Tài khoản đang được xóa.', 'account_deletion_in_progress');
      }
      let deleted = false;
      let failure: HttpError | null = null;
      try {
        const userSessions = await store.listSessions(targetUid);
        const keys = store.listUserIdentities
          ? await store.listUserIdentities(targetUid)
          : (await store.exportUserData(targetUid)).identities;
        await store.deleteUserData(targetUid, { preserveIdentities: true });
        await sessionCache?.invalidateMany(userSessions.map((s) => s.id));
        for (const firebaseUid of firebaseUidsFromIdentityKeys(keys)) {
          await revokeUserTokens(firebaseUid);
          if (!(await deleteFirebaseAuthUser(firebaseUid)))
            throw new Error('Firebase cleanup failed');
        }
        await store.deleteUserIdentities(targetUid);
        await store.addAuditLog?.({
          uid: actor.id,
          action: 'admin_delete_user',
          targetId: targetUid,
          createdAt: Date.now(),
        });
        deleted = true;
      } catch {
        failure = new HttpError(
          503,
          'Xóa tài khoản chưa hoàn tất. Hãy kiểm tra trạng thái và thử lại.',
          'account_deletion_incomplete',
        );
      }
      try {
        await store.finishAccountDeletion(targetUid, deleted);
      } catch {
        failure = new HttpError(
          503,
          'Không thể lưu trạng thái xóa. Hãy kiểm tra trước khi thử lại.',
          'account_deletion_status_unknown',
        );
      }
      if (failure) throw failure;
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

  /** Staff certificate revocation: durably marks credential revoked and logs an immutable audit event. */
  r.post(
    '/certificates/:certId/revoke',
    wrap(async (req, res) => {
      const actor = (req as Authed).user;
      const certId = String(req.params.certId ?? '').trim();
      if (!certId) throw new HttpError(404, 'Certificate not found.', 'not_found');
      const existing = await store.findCertificateById(certId);
      if (!existing) throw new HttpError(404, 'Certificate not found.', 'not_found');
      const { reason } = parse(RevokeCertificateSchema, req.body ?? {});
      const now = Date.now();
      const updated = {
        ...existing,
        revoked: true,
        revokedAt: now,
        revokedReason: reason,
      };
      await store.putCertificate(updated);
      await store.addAuditLog?.({
        uid: actor.id,
        action: 'admin_certificate_revoked',
        targetId: existing.id,
        metadata: {
          holderUid: existing.uid,
          pathId: existing.pathId,
          revokedAt: now,
          revokedReason: reason,
        },
        createdAt: now,
      });
      res.json({
        ok: true,
        certId: existing.id,
        valid: false,
        revoked: true,
        revokedAt: now,
        revokedReason: reason,
      });
    }),
  );

  /** ADM-003 / OBS-009: Lab verification health status from health.json + live checks. */
  r.get('/health', (_req, res) => {
    res.json(labs.healthSnapshot());
  });

  return r;
}
