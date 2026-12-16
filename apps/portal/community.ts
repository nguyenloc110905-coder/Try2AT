import type { Announcement, PortalStore, Report, ReportStatus, User } from '../../core/store.ts';
import { HttpError } from './http.ts';
import type { LabsService } from './labs-service.ts';

/** Phản hồi độ khó, thông báo và báo lỗi: phần "cộng đồng" của lớp học, không có xếp hạng. */
export class CommunityService {
  constructor(private store: PortalStore, private labs: LabsService) {}

  // ---- Phản hồi độ khó (chỉ sau khi giải xong, để không ai chấm bài chưa làm)
  async submitFeedback(uid: string, labId: string, difficulty: number, comment?: string) {
    this.labs.get(labId);
    if (!(await this.store.getProgress(uid, labId)).solvedAt) throw new HttpError(403, 'Hãy giải bài này trước khi đánh giá.', 'not_solved');
    await this.store.putFeedback({ uid, labId, difficulty, ...(comment?.trim() ? { comment: comment.trim() } : {}), ts: Date.now() });
  }
  async myFeedback(uid: string, labId: string) { this.labs.get(labId); return this.store.getFeedback(uid, labId); }

  async feedbackSummary() {
    const [fb, users] = await Promise.all([this.store.listFeedback(), this.store.listUsers()]);
    const names = new Map(users.map((u) => [u.id, u.name]));
    return this.labs.visible().map((l) => {
      const rows = fb.filter((f) => f.labId === l.id);
      const dist = [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r.difficulty === n).length);
      return { labId: l.id, title: l.title, declared: l.difficulty ?? null, count: rows.length,
        avg: rows.length ? Math.round((rows.reduce((n, r) => n + r.difficulty, 0) / rows.length) * 10) / 10 : null, dist,
        comments: rows.filter((r) => r.comment).sort((a, b) => b.ts - a.ts).map((r) => ({ user: names.get(r.uid) ?? r.uid, difficulty: r.difficulty, comment: r.comment!, ts: r.ts })) };
    });
  }

  // ---- Thông báo
  listAnnouncements(limit = 5) { return this.store.listAnnouncements(limit); }
  async addAnnouncement(by: User, title: string, body: string): Promise<Announcement> {
    const a = { title, body, createdBy: by.name, createdAt: Date.now() };
    return { id: await this.store.addAnnouncement(a), ...a };
  }
  deleteAnnouncement(id: string) { return this.store.deleteAnnouncement(id); }

  // ---- Báo lỗi portal: học viên báo, người đứng lớp phân loại và ghi nhận
  async createReport(uid: string, title: string, body: string) {
    if (!(await this.store.rateHit(`report_${uid}`, 5, 3600_000))) throw new HttpError(429, 'Bạn đã gửi nhiều báo cáo trong một giờ. Thử lại sau.', 'rate_limited');
    const now = Date.now();
    return { id: await this.store.addReport({ uid, title, body, status: 'new', createdAt: now, updatedAt: now }) };
  }
  myReports(uid: string) { return this.store.listReports({ uid }); }
  async allReports() {
    const names = new Map((await this.store.listUsers()).map((u) => [u.id, u.name]));
    return (await this.store.listReports()).map((r: Report) => ({ ...r, reporter: names.get(r.uid) ?? r.uid }));
  }
  async triage(id: string, status: ReportStatus, note?: string) {
    if (!(await this.store.updateReport(id, { status, note }))) throw new HttpError(404, 'Không có báo cáo này.', 'not_found');
  }
}
