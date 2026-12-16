import { Router } from 'express';
import { z } from 'zod';
import type { PortalStore } from '../../../core/store.ts';
import { type Authed, parse, wrap } from '../http.ts';
import type { InviteService } from '../invites.ts';
import type { LabsService } from '../labs-service.ts';
import type { CommunityService } from '../community.ts';

/** Hàng chờ xem xét: flag của người khác bị nộp lên. Chỉ để người đứng lớp đọc, không tự phạt ai. */
const NewInvite = z.object({ name: z.string().trim().min(1).max(60), role: z.enum(['student', 'staff']).default('student'), label: z.string().trim().max(80).optional() });
const Revoke = z.object({ revoked: z.boolean() });
const Announce = z.object({ title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(1000) });
const Triage = z.object({ status: z.enum(['new', 'accepted', 'fixed', 'rejected']), note: z.string().trim().max(500).optional() });

export function staffRoutes(store: PortalStore, auth: any, staffOnly: any, invites: InviteService, labs: LabsService, community: CommunityService) {
  const r = Router();
  r.use(auth, staffOnly);
  r.get('/reviews', wrap(async (_req, res) => {
    const users = new Map((await store.listUsers()).map((u) => [u.id, u.name]));
    const rows = await store.listReviews();
    res.json(rows.map((x) => ({ ...x, submitter: users.get(x.uid) ?? x.uid, owner: users.get(x.ownerUid) ?? x.ownerUid })));
  }));

  const names = async () => new Map((await store.listUsers()).map((u) => [u.id, u.name]));

  /** Log nộp flag (kèm giá trị), lọc theo người hoặc bài. Dùng để điều tra khi có nghi vấn chia sẻ. */
  r.get('/submissions', wrap(async (req, res) => {
    const f = { uid: typeof req.query.uid === 'string' ? req.query.uid : undefined, labId: typeof req.query.lab === 'string' ? req.query.lab : undefined, limit: 100 };
    const n = await names();
    res.json((await store.listSubmissions(f)).map((x) => ({ ...x, user: n.get(x.uid) ?? x.uid })));
  }));

  r.get('/events', wrap(async (_req, res) => {
    const n = await names();
    res.json((await store.listEvents(100)).map((x) => ({ ...x, user: n.get(x.uid) ?? x.uid })));
  }));

  // --- Lời mời: tạo, liệt kê, thu hồi. Mã chỉ hiện đúng một lần lúc tạo.
  r.get('/invites', wrap(async (_req, res) => res.json(await invites.list())));
  r.post('/invites', wrap(async (req, res) => {
    const b = parse(NewInvite, req.body);
    const out = await invites.create({ name: b.name, role: b.role, label: b.label, createdBy: (req as Authed).user });
    res.status(201).json({ code: out.code, hash: out.hash, userId: out.userId, name: out.name, role: out.role });
  }));
  r.post('/invites/:hash/revoke', wrap(async (req, res) => {
    await invites.setRevoked(String(req.params.hash), parse(Revoke, req.body).revoked, (req as Authed).user);
    res.json({ ok: true });
  }));

  // --- Thông báo, phản hồi độ khó, báo lỗi
  r.post('/announcements', wrap(async (req, res) => {
    const b = parse(Announce, req.body);
    res.status(201).json(await community.addAnnouncement((req as Authed).user, b.title, b.body));
  }));
  r.delete('/announcements/:id', wrap(async (req, res) => { await community.deleteAnnouncement(String(req.params.id)); res.json({ ok: true }); }));
  r.get('/feedback', wrap(async (_req, res) => res.json(await community.feedbackSummary())));
  r.get('/reports', wrap(async (_req, res) => res.json(await community.allReports())));
  r.post('/reports/:id', wrap(async (req, res) => {
    const b = parse(Triage, req.body);
    await community.triage(String(req.params.id), b.status, b.note);
    res.json({ ok: true });
  }));

  // --- Tổng quan học viên: ai đang ở đâu, ai bế tắc.
  r.get('/students', wrap(async (_req, res) => {
    const [users, rows] = await Promise.all([store.listUsers(), store.listAllProgress()]);
    const byUser = new Map<string, Record<string, unknown>>();
    for (const x of rows) {
      const m = byUser.get(x.uid) ?? {};
      m[x.labId] = { solved: !!x.progress.solvedAt, activeMinutes: Math.floor(x.progress.activeMinutes), wrongSubmits: x.progress.wrongSubmits, lastActivityAt: x.progress.lastActivityAt ?? null };
      byUser.set(x.uid, m);
    }
    res.json({
      labs: labs.visible().map((l) => ({ id: l.id, title: l.title, chapter: l.chapter })),
      students: users.sort((a, b) => (b.lastLoginAt ?? 0) - (a.lastLoginAt ?? 0)).map((u) => ({
        id: u.id, name: u.name, role: u.role, disabled: !!u.disabled, createdAt: u.createdAt ?? null, lastLoginAt: u.lastLoginAt ?? null, progress: byUser.get(u.id) ?? {},
      })),
    });
  }));
  return r;
}
