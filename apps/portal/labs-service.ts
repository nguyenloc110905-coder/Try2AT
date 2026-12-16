import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flagFor, labSecret, safeEqual, sign } from '../../core/crypto.ts';
import { type Progress, conditions, noteIsValid, parseHints, touch, unlockedLevel } from '../../core/hints.ts';
import { type LabSpec, listLabIds, loadLab } from '../../core/spec.ts';
import type { PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import { HttpError } from './http.ts';

const LEVEL_TITLES = ['Nguyên lý', 'Vùng cần nhìn', 'Câu hỏi dẫn', 'Kỹ thuật và tài liệu', 'Lời giải'];

export class LabsService {
  constructor(private store: PortalStore, private cfg: Config) {}

  /** Lab fail trong CI (hoặc chưa verify) thì ẩn. */
  private healthy(id: string) {
    const h = existsSync(this.cfg.healthFile) ? JSON.parse(readFileSync(this.cfg.healthFile, 'utf8'))[id] : undefined;
    return h ? !!h.ok : this.cfg.allowUnverified;
  }

  visible(): LabSpec[] {
    const out: LabSpec[] = [];
    for (const id of listLabIds()) { try { if (this.healthy(id)) out.push(loadLab(id)); } catch (e) { console.error(`bỏ qua lab ${id}:`, (e as Error).message); } }
    return out;
  }

  get(id: string): LabSpec {
    const l = this.visible().find((x) => x.id === id);
    if (!l) throw new HttpError(404, 'không có lab này', 'not_found');
    return l;
  }

  /** Tập lab đã giải của người dùng (chỉ tính lab đang hiển thị). */
  private async solvedSet(uid: string, labs = this.visible()) {
    const rows = await Promise.all(labs.map(async (l) => [l.id, (await this.store.getProgress(uid, l.id)).solvedAt] as const));
    return new Set(rows.filter(([, t]) => t).map(([id]) => id));
  }

  /** Điều kiện tiên quyết chưa đạt. Id không tồn tại (lab bị ẩn hoặc gõ sai) không chặn người học. */
  private unmet(l: LabSpec, solved: Set<string>, all: LabSpec[]) {
    return l.prerequisites.filter((id) => !solved.has(id) && all.some((x) => x.id === id))
      .map((id) => ({ id, title: all.find((x) => x.id === id)!.title }));
  }

  private summary(l: LabSpec, p: Progress, solved: Set<string>, all: LabSpec[]) {
    const requires = this.unmet(l, solved, all);
    return { id: l.id, chapter: l.chapter, title: l.title, mode: l.mode, class: l.class,
      tags: l.mode === 'capstone' ? [] : l.tags, difficulty: l.difficulty ?? null, minutes: l.minutes ?? null,
      solved: !!p.solvedAt, started: !!p.firstOpenAt, locked: requires.length > 0, requires };
  }

  async list(uid: string) {
    const all = this.visible();
    const solved = await this.solvedSet(uid, all);
    return Promise.all(all.map(async (l) => this.summary(l, await this.store.getProgress(uid, l.id), solved, all)));
  }

  private async assertUnlocked(uid: string, l: LabSpec) {
    const all = this.visible();
    const requires = this.unmet(l, await this.solvedSet(uid, all), all);
    if (requires.length) throw new HttpError(403, `Hãy giải trước: ${requires.map((r) => r.title).join(', ')}.`, 'locked');
  }

  /** Dữ liệu cho trang chủ sau đăng nhập: tiến độ tổng, tiến độ từng chương, bài nên làm tiếp. */
  async home(uid: string) {
    const labs = this.visible().sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id));
    const rows = await Promise.all(labs.map(async (l) => ({ l, p: await this.store.getProgress(uid, l.id) })));
    const solved = rows.filter((r) => r.p.solvedAt).length;
    const chapters = [...new Set(labs.map((l) => l.chapter))].map((c) => ({
      chapter: c, total: rows.filter((r) => r.l.chapter === c).length,
      solved: rows.filter((r) => r.l.chapter === c && r.p.solvedAt).length,
    }));
    // Ưu tiên bài đang làm dở gần nhất; không có thì bài chưa giải đầu tiên theo thứ tự chương.
    const solvedIds = new Set(rows.filter((r) => r.p.solvedAt).map((r) => r.l.id));
    const open = rows.filter((r) => !r.p.solvedAt && this.unmet(r.l, solvedIds, labs).length === 0);
    const started = open.filter((r) => r.p.firstOpenAt).sort((a, b) => (b.p.lastActivityAt ?? 0) - (a.p.lastActivityAt ?? 0));
    const pick = started[0] ?? open[0];
    return {
      stats: { solved, total: labs.length, activeMinutes: Math.floor(rows.reduce((n, r) => n + r.p.activeMinutes, 0)), wrongSubmits: rows.reduce((n, r) => n + r.p.wrongSubmits, 0) },
      chapters,
      next: pick ? { id: pick.l.id, title: pick.l.title, chapter: pick.l.chapter, tags: pick.l.mode === 'capstone' ? [] : pick.l.tags, inProgress: !!pick.p.firstOpenAt } : null,
      allSolved: labs.length > 0 && solved === labs.length,
    };
  }

  async detail(uid: string, id: string) {
    const l = this.get(id);
    const p = await this.store.getProgress(uid, id);
    const all = this.visible();
    const sum = this.summary(l, p, await this.solvedSet(uid, all), all);
    const brief = !sum.locked && l.brief ? readFileSync(join(l.dir, l.brief), 'utf8') : '';
    return { ...sum, brief, objectives: l.objectives, launchable: l.class === 'A' && !sum.locked,
      progress: { activeMinutes: Math.floor(p.activeMinutes), wrongSubmits: p.wrongSubmits, solvedAt: p.solvedAt ?? null } };
  }

  async launch(uid: string, id: string) {
    const l = this.get(id);
    if (l.class === 'B') throw new HttpError(501, 'lab Class B chưa được hỗ trợ', 'not_implemented');
    await this.assertUnlocked(uid, l);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
    await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    const token = sign(labSecret(this.cfg.master, id), { uid, lab: id }, 120);
    return { url: `${this.cfg.labUrlTemplate.replace('{lab}', id)}/enter?token=${token}` };
  }

  async heartbeat(uid: string, id: string) {
    this.get(id);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
  }

  async submit(uid: string, id: string, raw: string) {
    const l = this.get(id);
    await this.assertUnlocked(uid, l);
    if (!(await this.store.rateHit(`submit_${uid}_${id}`, 10, 5 * 60_000)))
      throw new HttpError(429, 'Nộp quá nhanh. Thử lại sau vài phút.', 'rate_limited');
    const value = raw.trim();
    const secret = labSecret(this.cfg.master, id);
    const correct = safeEqual(value, flagFor(secret, uid));
    await this.store.addSubmission({ uid, labId: id, value, correct, ts: Date.now() });
    let p = touch(await this.store.getProgress(uid, id));
    if (correct) {
      if (!p.solvedAt) await this.store.addEvent({ uid, type: 'solve', labId: id, ts: Date.now() });
      p = { ...p, solvedAt: p.solvedAt ?? Date.now() };
    }
    else {
      p = { ...p, wrongSubmits: p.wrongSubmits + 1 };
      // Flag của người khác: vào hàng chờ cho người đứng lớp, người nộp không thấy khác biệt, không tự phạt.
      for (const u of await this.store.listUsers())
        if (u.id !== uid && safeEqual(value, flagFor(secret, u.id)))
          await this.store.addReview({ uid, labId: id, value, ownerUid: u.id, ts: Date.now() });
    }
    await this.store.putProgress(uid, id, p);
    return { correct, solved: !!p.solvedAt };
  }

  async hints(uid: string, id: string) {
    const l = this.get(id);
    if (l.mode === 'capstone') return { capstone: true, level: -1, levels: [] };  // capstone: không gợi ý nội dung nào
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const level = unlockedLevel(p, valid);
    const text = parseHints(join(l.dir, l.hints));
    const cond = conditions(p, valid);
    const levels = LEVEL_TITLES.map((title, n) => n <= level
      ? { level: n, title, unlocked: true, text: text[n] }
      : { level: n, title, unlocked: false, condition: (cond as Record<string, { need: string; have: string }>)[`L${n}`] });
    return { capstone: false, level, levels };
  }

  async addNote(uid: string, id: string, text: string) {
    this.get(id);
    await this.store.addNote(uid, id, text);
    return { valid: noteIsValid(text) };
  }

  async notes(uid: string, id: string) {
    this.get(id);
    return (await this.store.listNotes(uid, id)).map((text) => ({ text, valid: noteIsValid(text) }));
  }
}
