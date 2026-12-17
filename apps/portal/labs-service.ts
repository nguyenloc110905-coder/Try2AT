import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  detectCrossLabFlag,
  detectCrossUserFlag,
  isValidFlagFormat,
  labSecret,
  normalizeFlag,
  sign,
  verifyFlag,
} from '../../core/crypto.ts';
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
  'Background theory',
  'Area to inspect',
  'Guiding question',
  'Technique & reference',
  'Solution',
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

  /** Snapshot of verification health for admin dashboard & lab-checks UI. */
  healthSnapshot() {
    const raw: Record<string, { ok?: boolean; at?: string; err?: string; durationMs?: number }> =
      existsSync(this.cfg.healthFile) ? JSON.parse(readFileSync(this.cfg.healthFile, 'utf8')) : {};
    const ids = listLabIds();
    const labs = ids.map((id) => {
      const rec = raw[id];
      let title = id;
      let chapter = 0;
      try {
        const spec = loadLab(id);
        title = spec.title;
        chapter = spec.chapter;
      } catch {
        // ignore invalid spec here; status will show unverified/fail
      }
      return {
        id,
        title,
        chapter,
        status: rec ? (rec.ok ? 'pass' : 'fail') : 'unverified',
        ok: rec ? !!rec.ok : false,
        checkedAt: rec?.at ?? null,
        error: rec?.err ?? null,
        durationMs: rec?.durationMs ?? null,
      };
    });
    return {
      total: labs.length,
      passing: labs.filter((l) => l.status === 'pass').length,
      failing: labs.filter((l) => l.status === 'fail').length,
      unverified: labs.filter((l) => l.status === 'unverified').length,
      labs,
    };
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

  private isLaunchable(l: LabSpec): boolean {
    if (l.class === 'B') return Boolean(this.cfg.orchestratorUrl || this.cfg.labUrlTemplate);
    return Boolean(this.cfg.labUrlTemplate);
  }

  private buildLaunchUrl(
    uid: string,
    l: LabSpec,
  ): {
    url: string;
    runtime: 'hub' | 'sandbox' | 'orchestrator';
  } {
    const secret = labSecret(this.cfg.master, l.id, this.cfg.labKeyVersions?.[l.id]);
    if (l.class === 'B' && this.cfg.orchestratorUrl) {
      const token = sign(secret, { uid, lab: l.id, sandbox: true }, 120);
      const base = this.cfg.orchestratorUrl.replace(/\/+$/, '');
      return {
        url: `${base}/lab/${encodeURIComponent(l.id)}/enter?token=${token}`,
        runtime: 'orchestrator',
      };
    }
    const base = this.cfg.labUrlTemplate.replace('{lab}', l.id).replace(/\/+$/, '');
    if (l.class === 'B') {
      const token = sign(secret, { uid, lab: l.id, sandbox: true }, 120);
      return {
        url: `${base}/enter?token=${token}&sandbox=1`,
        runtime: 'sandbox',
      };
    }
    const token = sign(secret, { uid, lab: l.id }, 120);
    return {
      url: `${base}/enter?token=${token}`,
      runtime: 'hub',
    };
  }

  async detail(uid: string, id: string) {
    const l = this.get(id);
    const p = await this.store.getProgress(uid, id);
    const brief = l.brief ? readFileSync(join(l.dir, l.brief), 'utf8') : '';
    return {
      ...this.summary(l, p),
      brief,
      launchable: this.isLaunchable(l),
      progress: {
        activeMinutes: Math.floor(p.activeMinutes),
        wrongSubmits: p.wrongSubmits,
        solvedAt: p.solvedAt ?? null,
      },
    };
  }

  async launch(uid: string, id: string) {
    const l = this.get(id);
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    this.trackActiveLabUid(id, uid);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
    await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    const { url, runtime } = this.buildLaunchUrl(uid, l);
    return { url, runtime, class: l.class };
  }

  async heartbeat(uid: string, id: string) {
    this.get(id);
    this.trackActiveLabUid(id, uid);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
  }

  /** Reset tiến độ lab của chính người gọi, có giới hạn tần suất (5 lần / 5 phút). */
  private hintHistory: { uid: string; labId: string; level: number; reason: string; ts: number }[] =
    [];
  private fastSolves: { uid: string; labId: string; elapsedMs: number; ts: number }[] = [];
  /**
   * FLG-017 / FLG-027: Track ONLY participant user IDs per lab (NEVER flag values) so peer-flag
   * detection checks active participants in O(active) with zero extra DB queries before falling back.
   */
  private activeLabUids = new Map<string, Set<string>>();

  private trackActiveLabUid(labId: string, uid: string) {
    let set = this.activeLabUids.get(labId);
    if (!set) {
      set = new Set<string>();
      this.activeLabUids.set(labId, set);
    }
    set.add(uid);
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
    const launchable = this.isLaunchable(l);
    return { labId: id, class: l.class, status: launchable ? 'ready' : 'unavailable', launchable };
  }

  async reset(uid: string, id: string) {
    this.get(id);
    if (!(await this.store.rateHit(`reset_${uid}_${id}`, 5, 5 * 60_000)))
      throw new HttpError(429, 'Reset quá nhanh. Thử lại sau vài phút.', 'rate_limited');
    await this.store.putProgress(uid, id, emptyProgress());
    return { ok: true };
  }

  async submit(uid: string, id: string, raw: string) {
    this.get(id);
    if (!(await this.store.rateHit(`submit_${uid}_${id}`, 10, 5 * 60_000)))
      throw new HttpError(429, 'Nộp quá nhanh. Thử lại sau vài phút.', 'rate_limited');
    this.trackActiveLabUid(id, uid);
    const value = normalizeFlag(raw);
    const keyVersion = this.cfg.labKeyVersions?.[id];
    const secret = labSecret(this.cfg.master, id, keyVersion);
    const correct = verifyFlag(this.cfg.master, id, uid, value, {
      keyVersion,
      previousMasters: this.cfg.previousMasters,
    });
    const now = Date.now();
    let mismatchReason: 'other_user' | 'wrong_lab' | undefined;
    let matchedLabId: string | undefined;

    let p = touch(await this.store.getProgress(uid, id));
    if (correct) {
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
      if (isValidFlagFormat(value)) {
        // FLG-018: Phát hiện học viên nộp nhầm flag của lab khác (ghi nội bộ vào bản ghi nộp).
        const otherLab = detectCrossLabFlag(
          this.cfg.master,
          uid,
          id,
          listLabIds(),
          value,
          this.cfg.labKeyVersions,
        );
        // FLG-017: Phát hiện flag thuộc về người học khác cùng lab. Ưu tiên tập uid đang hoạt động (0 truy vấn DB).
        const activeCandidates = [...(this.activeLabUids.get(id) ?? [])];
        let ownerUid = detectCrossUserFlag(secret, uid, activeCandidates, value);
        if (!ownerUid && !otherLab) {
          const allUids = (await this.store.listUsers()).map((u) => u.id);
          ownerUid = detectCrossUserFlag(secret, uid, allUids, value);
        }
        if (ownerUid) {
          mismatchReason = 'other_user';
          await this.store.addReview({ uid, labId: id, value, ownerUid, ts: now });
        } else if (otherLab) {
          mismatchReason = 'wrong_lab';
          matchedLabId = otherLab;
        }
      }
    }
    await this.store.addSubmission({
      uid,
      labId: id,
      value,
      correct,
      ts: now,
      ...(mismatchReason ? { mismatchReason } : {}),
      ...(matchedLabId ? { matchedLabId } : {}),
    });
    await this.store.putProgress(uid, id, p);
    // FLG-020: Mọi trường hợp sai (flag sai, flag người khác, flag lab khác) trả về cùng cấu trúc phản hồi.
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
