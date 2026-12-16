import { signStable, verifyStable } from '../../core/crypto.ts';
import { noteIsValid } from '../../core/hints.ts';
import type { PortalStore, User } from '../../core/store.ts';
import type { Config } from './config.ts';
import { HttpError } from './http.ts';
import type { LabsService } from './labs-service.ts';

const TZ_MIN = 420;  // Việt Nam UTC+7: "ngày" của chuỗi học tính theo giờ địa phương
const dayKey = (ts: number) => new Date(ts + TZ_MIN * 60_000).toISOString().slice(0, 10);
const addDays = (key: string, n: number) => new Date(Date.parse(key + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);

/** Chuỗi ngày học hiện tại (tính cả khi hôm nay chưa học nhưng hôm qua có) và chuỗi dài nhất. */
export function streaks(days: Set<string>, today: string) {
  let longest = 0, run = 0, prev: string | null = null;
  for (const d of [...days].sort()) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  let cur = 0, d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) { cur++; d = addDays(d, -1); }
  return { current: cur, longest };
}

export class ProfileService {
  constructor(private store: PortalStore, private labs: LabsService, private cfg: Config) {}

  /** Chương nào đã giải hết mọi bài đang mở. issuedAt = lúc giải bài cuối. */
  private async chaptersDone(uid: string) {
    const labs = this.labs.visible();
    const prog = await Promise.all(labs.map(async (l) => ({ l, p: await this.store.getProgress(uid, l.id) })));
    return [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b).flatMap((c) => {
      const rows = prog.filter((r) => r.l.chapter === c);
      return rows.length && rows.every((r) => r.p.solvedAt)
        ? [{ chapter: c, issuedAt: Math.max(...rows.map((r) => r.p.solvedAt!)), labs: rows.map((r) => r.l.title) }] : [];
    });
  }

  async profile(user: User, now = Date.now()) {
    const labs = this.labs.visible();
    const [events, prog, done] = await Promise.all([
      this.store.listEventsByUid(user.id, 2000),
      Promise.all(labs.map(async (l) => ({ l, p: await this.store.getProgress(user.id, l.id) }))),
      this.chaptersDone(user.id),
    ]);
    const notes = (await Promise.all(labs.map((l) => this.store.listNotes(user.id, l.id)))).flat();
    const counts = new Map<string, number>();
    for (const e of events) counts.set(dayKey(e.ts), (counts.get(dayKey(e.ts)) ?? 0) + 1);
    const today = dayKey(now);
    const st = streaks(new Set(counts.keys()), today);
    const activity = Array.from({ length: 84 }, (_, i) => { const d = addDays(today, i - 83); return { date: d, n: counts.get(d) ?? 0 }; });

    const solved = prog.filter((r) => r.p.solvedAt);
    const badges = [
      { id: 'first', title: 'Bước đầu tiên', desc: 'Giải bài đầu tiên', earned: solved.length >= 1 },
      { id: 'clean', title: 'Một phát ăn ngay', desc: 'Giải một bài mà không nộp sai lần nào', earned: solved.some((r) => r.p.wrongSubmits === 0) },
      { id: 'grit', title: 'Kiên trì', desc: 'Giải một bài sau khi đã nộp sai từ 5 lần', earned: solved.some((r) => r.p.wrongSubmits >= 5) },
      { id: 'notes', title: 'Người ghi chép', desc: 'Viết một ghi chú "đã thử gì" đủ 3 dòng', earned: notes.some(noteIsValid) },
      { id: 'streak3', title: 'Ba ngày liền', desc: 'Học 3 ngày liên tiếp', earned: st.longest >= 3 },
      { id: 'streak7', title: 'Một tuần bền bỉ', desc: 'Học 7 ngày liên tiếp', earned: st.longest >= 7 },
      { id: 'chapter', title: 'Hoàn thành chương', desc: 'Giải hết các bài của một chương', earned: done.length > 0 },
    ];
    return {
      user, stats: { solved: solved.length, total: labs.length, activeMinutes: Math.floor(prog.reduce((n, r) => n + r.p.activeMinutes, 0)), wrongSubmits: prog.reduce((n, r) => n + r.p.wrongSubmits, 0) },
      streak: st, activity, badges, certificates: done.map((c) => ({ chapter: c.chapter, issuedAt: c.issuedAt })),
    };
  }

  async certificate(user: User, chapter: number) {
    const c = (await this.chaptersDone(user.id)).find((x) => x.chapter === chapter);
    if (!c) throw new HttpError(404, 'Bạn chưa hoàn thành chương này.', 'not_found');
    return { name: user.name, chapter, issuedAt: c.issuedAt, labs: c.labs, token: signStable(this.cfg.master, { u: user.id, c: chapter, t: c.issuedAt }) };
  }

  /** Xác thực công khai: chỉ cho biết có thật hay không, kèm tên và chương. */
  async verify(token: string) {
    const p = verifyStable<{ u: string; c: number; t: number }>(this.cfg.master, token);
    const u = p && (await this.store.getUser(p.u));
    if (!p || !u) return { valid: false as const };
    return { valid: true as const, name: u.name, chapter: p.c, issuedAt: p.t };
  }
}
