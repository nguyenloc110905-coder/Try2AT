import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flagFor, labSecret, safeEqual, sign } from '../../core/crypto.ts';
import {
  type Progress,
  conditions,
  emptyProgress,
  noteIsValid,
  parseHints,
  touch,
  unlockedLevel,
} from '../../core/hints.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import type { LabSpec } from '@try2at/lab-contract';
import type { PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import { HttpError } from './http.ts';

const LEVEL_TITLES = [
  'Nguyên lý',
  'Vùng cần nhìn',
  'Câu hỏi dẫn',
  'Kỹ thuật và tài liệu',
  'Lời giải',
];

/** Sắp xếp lab theo chương tăng dần, guided trước capstone, rồi theo id. */
export function sortLabs<T extends Pick<LabSpec, 'id' | 'chapter' | 'mode'>>(
  labs: ReadonlyArray<T>,
): T[] {
  return [...labs].sort(
    (a, b) =>
      a.chapter - b.chapter ||
      (a.mode === b.mode ? 0 : a.mode === 'guided' ? -1 : 1) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * Tính trạng thái khoá cho từng lab: lab ở chương sau bị khoá tới khi qua hết
 * các capstone của chương trước. Chương không có capstone không chặn chương sau.
 */
export function computeLabLocks(
  labs: ReadonlyArray<Pick<LabSpec, 'id' | 'chapter' | 'mode'>>,
  solvedIds: ReadonlySet<string>,
): Map<string, boolean> {
  const chapters = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
  const locks = new Map<string, boolean>();
  let unlocked = true;
  for (const ch of chapters) {
    const inChapter = labs.filter((l) => l.chapter === ch);
    for (const l of inChapter) locks.set(l.id, !unlocked);
    const capstones = inChapter.filter((l) => l.mode === 'capstone');
    if (capstones.length > 0) {
      unlocked = unlocked && capstones.every((l) => solvedIds.has(l.id));
    }
  }
  return locks;
}

export class LabsService {
  constructor(
    private store: PortalStore,
    private cfg: Config,
  ) {}

  /** Lab fail trong CI (hoặc chưa verify) thì ẩn. */
  private healthy(id: string) {
    const h = existsSync(this.cfg.healthFile)
      ? JSON.parse(readFileSync(this.cfg.healthFile, 'utf8'))[id]
      : undefined;
    return h ? !!h.ok : this.cfg.allowUnverified;
  }

  visible(): LabSpec[] {
    const out: LabSpec[] = [];
    for (const id of listLabIds()) {
      try {
        if (this.healthy(id)) out.push(loadLab(id));
      } catch (e) {
        console.error(`bỏ qua lab ${id}:`, (e as Error).message);
      }
    }
    return out;
  }

  get(id: string): LabSpec {
    const l = this.visible().find((x) => x.id === id);
    if (!l) throw new HttpError(404, 'không có lab này', 'not_found');
    return l;
  }

  private summary(l: LabSpec, p: Progress, locked = false) {
    return {
      id: l.id,
      chapter: l.chapter,
      title: l.title,
      mode: l.mode,
      class: l.class,
      tags: l.mode === 'capstone' ? [] : l.tags,
      solved: !!p.solvedAt,
      started: !!p.firstOpenAt,
      locked,
    };
  }

  async list(uid: string) {
    const labs = sortLabs(this.visible());
    const pairs = await Promise.all(
      labs.map(async (l) => ({ l, p: await this.store.getProgress(uid, l.id) })),
    );
    const solvedIds = new Set(pairs.filter((x) => x.p.solvedAt).map((x) => x.l.id));
    const locks = computeLabLocks(labs, solvedIds);
    return pairs.map(({ l, p }) => this.summary(l, p, locks.get(l.id) ?? false));
  }

  /** Tiến độ chi tiết của chính người gọi cho mọi lab hiển thị. */
  async myProgress(uid: string) {
    const labs = this.visible().sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id));
    const pairs = await Promise.all(
      labs.map(async (l) => ({ l, p: await this.store.getProgress(uid, l.id) })),
    );
    const solvedIds = new Set(pairs.filter((x) => x.p.solvedAt).map((x) => x.l.id));
    const locks = computeLabLocks(labs, solvedIds);
    const items = pairs.map(({ l, p }) => ({
      ...this.summary(l, p, locks.get(l.id) ?? false),
      activeMinutes: p.activeMinutes,
      wrongSubmits: p.wrongSubmits,
      solvedAt: p.solvedAt ?? null,
    }));
    return { uid, labs: items };
  }

  /** Dữ liệu cho trang chủ sau đăng nhập: tiến độ tổng, tiến độ từng chương, bài nên làm tiếp. */
  async home(uid: string) {
    const labs = this.visible().sort((a, b) => a.chapter - b.chapter || a.id.localeCompare(b.id));
    const rows = await Promise.all(
      labs.map(async (l) => ({ l, p: await this.store.getProgress(uid, l.id) })),
    );
    const solved = rows.filter((r) => r.p.solvedAt).length;
    const chapters = [...new Set(labs.map((l) => l.chapter))].map((c) => ({
      chapter: c,
      total: rows.filter((r) => r.l.chapter === c).length,
      solved: rows.filter((r) => r.l.chapter === c && r.p.solvedAt).length,
    }));
    // Ưu tiên bài đang làm dở gần nhất; không có thì bài chưa giải đầu tiên theo thứ tự chương.
    const open = rows.filter((r) => !r.p.solvedAt);
    const started = open
      .filter((r) => r.p.firstOpenAt)
      .sort((a, b) => (b.p.lastActivityAt ?? 0) - (a.p.lastActivityAt ?? 0));
    const pick = started[0] ?? open[0];
    return {
      stats: {
        solved,
        total: labs.length,
        activeMinutes: Math.floor(rows.reduce((n, r) => n + r.p.activeMinutes, 0)),
        wrongSubmits: rows.reduce((n, r) => n + r.p.wrongSubmits, 0),
      },
      chapters,
      next: pick
        ? {
            id: pick.l.id,
            title: pick.l.title,
            chapter: pick.l.chapter,
            tags: pick.l.mode === 'capstone' ? [] : pick.l.tags,
            inProgress: !!pick.p.firstOpenAt,
          }
        : null,
      allSolved: labs.length > 0 && solved === labs.length,
    };
  }

  async detail(uid: string, id: string) {
    const l = this.get(id);
    const p = await this.store.getProgress(uid, id);
    const brief = l.brief ? readFileSync(join(l.dir, l.brief), 'utf8') : '';
    return {
      ...this.summary(l, p),
      brief,
      launchable: l.class === 'A',
      progress: {
        activeMinutes: Math.floor(p.activeMinutes),
        wrongSubmits: p.wrongSubmits,
        solvedAt: p.solvedAt ?? null,
      },
    };
  }

  async launch(uid: string, id: string) {
    const l = this.get(id);
    if (l.class === 'B')
      throw new HttpError(501, 'lab Class B chưa được hỗ trợ', 'not_implemented');
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
    await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    const token = sign(labSecret(this.cfg.master, id), { uid, lab: id }, 120);
    return { url: `${this.cfg.labUrlTemplate.replace('{lab}', id)}/enter?token=${token}` };
  }

  async heartbeat(uid: string, id: string) {
    this.get(id);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
  }

  /** Reset tiến độ lab của chính người gọi, có giới hạn tần suất (5 lần / 5 phút). */
  private hintHistory: { uid: string; labId: string; level: number; reason: string; ts: number }[] =
    [];
  private fastSolves: { uid: string; labId: string; elapsedMs: number; ts: number }[] = [];
  private unpublished = new Set<string>();
  private verifyReports = new Map<string, { ok: boolean; report: string; updatedAt: number }>();

  setLabPublished(id: string, published: boolean) {
    this.get(id);
    if (published) this.unpublished.delete(id);
    else this.unpublished.add(id);
    return { id, published };
  }

  isPublished(id: string): boolean {
    return !this.unpublished.has(id);
  }

  setLabVerifyStatus(id: string, ok: boolean, report = '') {
    this.get(id);
    const rec = { ok, report, updatedAt: Date.now() };
    this.verifyReports.set(id, rec);
    return { id, ...rec };
  }

  getLabVerifyStatus(id: string) {
    return this.verifyReports.get(id) ?? { ok: true, report: 'ok', updatedAt: 0 };
  }

  /** ADM-003 / ADM-030 / ADM-031 / ADM-032 / VER-040: Danh sách trạng thái xuất bản & bộ kiểm cho giảng viên. */
  listAdminLabs() {
    return this.visible().map((l) => ({
      id: l.id,
      chapter: l.chapter,
      title: l.title,
      mode: l.mode,
      published: this.isPublished(l.id),
      verify: this.getLabVerifyStatus(l.id),
    }));
  }

  /** API-027: Ghi nhận mở lab tường minh. */
  async open(uid: string, id: string) {
    this.get(id);
    const p = touch(await this.store.getProgress(uid, id));
    await this.store.putProgress(uid, id, p);
    return { ok: true, firstOpenAt: p.firstOpenAt };
  }

  /** API-054 / API-055: Ghi nhận và trả về số bước capstone đã đạt (chỉ 1 con số). */
  async recordStep(uid: string, id: string, step: string) {
    this.get(id);
    const count = await this.store.addCapstoneStep(uid, id, step);
    return { count };
  }

  async getSteps(uid: string, id: string) {
    this.get(id);
    return { count: await this.store.getCapstoneSteps(uid, id) };
  }

  /** HNT-042: Người học nộp writeup của mình sau khi đã giải xong lab. */
  async submitWriteup(uid: string, id: string, content: string) {
    this.get(id);
    const p = await this.store.getProgress(uid, id);
    if (!p.solvedAt) throw new HttpError(403, 'Bạn cần giải xong bài lab trước khi viết writeup.');
    const trimmed = content.trim();
    if (trimmed.length < 20) throw new HttpError(400, 'Writeup cần ít nhất 20 ký tự.');
    const item = {
      id: `wu_${uid}_${id}_${Date.now()}`,
      uid,
      labId: id,
      content: trimmed.slice(0, 10_000),
      status: 'pending' as const,
      ts: Date.now(),
    };
    await this.store.submitWriteup(item);
    return item;
  }

  /** PAG-074 / UXP-028: Gửi phản hồi hoặc báo lỗi lab hỏng. */
  async submitFeedback(uid: string, id: string, kind: 'feedback' | 'broken', message: string) {
    this.get(id);
    const trimmed = message.trim();
    if (trimmed.length < 3) throw new HttpError(400, 'Nội dung phản hồi quá ngắn.');
    const item = {
      id: `fb_${uid}_${id}_${Date.now()}`,
      uid,
      labId: id,
      kind,
      message: trimmed.slice(0, 2000),
      resolved: false,
      ts: Date.now(),
    };
    await this.store.addFeedback(item);
    return item;
  }

  getHintHistory() {
    return [...this.hintHistory].reverse();
  }

  getFastSolves() {
    return [...this.fastSolves].reverse();
  }

  /** API-031 / API-032: Tra trạng thái instance của lab. */
  async instanceStatus(_uid: string, id: string) {
    const l = this.get(id);
    const launchable = l.class === 'A' && !!this.cfg.labUrlTemplate;
    return { labId: id, status: launchable ? 'ready' : 'unavailable', launchable };
  }

  async reset(uid: string, id: string) {
    this.get(id);
    if (!(await this.store.rateHit(`reset_${uid}_${id}`, 5, 5 * 60_000)))
      throw new HttpError(429, 'Reset quá nhanh. Thử lại sau vài phút.', 'rate_limited');
    await this.store.putProgress(uid, id, emptyProgress());
    return { ok: true };
  }

  async submit(uid: string, id: string, raw: string) {
    const l = this.get(id);
    if (!(await this.store.rateHit(`submit_${uid}_${id}`, 10, 5 * 60_000)))
      throw new HttpError(429, 'Nộp quá nhanh. Thử lại sau vài phút.', 'rate_limited');
    const value = raw.trim();
    const secret = labSecret(this.cfg.master, id);
    const correct = safeEqual(value, flagFor(secret, uid));
    await this.store.addSubmission({ uid, labId: id, value, correct, ts: Date.now() });
    let p = touch(await this.store.getProgress(uid, id));
    if (correct) {
      const now = Date.now();
      if (!p.solvedAt) {
        await this.store.addEvent({ uid, type: 'solve', labId: id, ts: now });
        // CHT-016 / ADM-028: Ghi nhận giải nhanh bất thường (<30s) để giảng viên tham khảo, không tự động phạt.
        if (p.firstOpenAt && now - p.firstOpenAt < 30_000) {
          this.fastSolves.push({ uid, labId: id, elapsedMs: now - p.firstOpenAt, ts: now });
        }
      }
      p = { ...p, solvedAt: p.solvedAt ?? now };
    } else {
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
    if (l.mode === 'capstone') return { capstone: true, level: -1, levels: [] }; // capstone: không gợi ý nội dung nào
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const level = unlockedLevel(p, valid);
    const reason = p.solvedAt
      ? 'solved'
      : valid >= 3
        ? 'notes>=3'
        : p.activeMinutes >= 30
          ? 'activeMinutes>=30'
          : p.wrongSubmits >= 5
            ? 'wrongSubmits>=5'
            : 'default';
    this.hintHistory.push({ uid, labId: id, level, reason, ts: Date.now() });
    const text = parseHints(join(l.dir, l.hints));
    const cond = conditions(p, valid);
    const levels = LEVEL_TITLES.map((title, n) =>
      n <= level
        ? { level: n, title, unlocked: true, text: text[n] }
        : {
            level: n,
            title,
            unlocked: false,
            condition: (cond as Record<string, { need: string; have: string }>)[`L${n}`],
          },
    );
    return { capstone: false, level, levels };
  }

  async addNote(uid: string, id: string, text: string) {
    this.get(id);
    await this.store.addNote(uid, id, text);
    return { valid: noteIsValid(text) };
  }

  async notes(uid: string, id: string) {
    this.get(id);
    return (await this.store.listNotes(uid, id)).map((text) => ({
      text,
      valid: noteIsValid(text),
    }));
  }
}
