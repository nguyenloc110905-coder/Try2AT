import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Response } from 'express';
import {
  detectCrossLabFlag,
  detectCrossUserFlag,
  isValidFlagFormat,
  labSecret,
  normalizeFlag,
  redactSecrets,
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
import {
  INTERNAL_HTTP_POLICY,
  type ActivityPingResponse,
  type CapstoneStepResponse,
  type InstanceLifecycleState,
  type InstanceStateRequest,
  type InstanceStateResponse,
} from '../../core/internal-contract.ts';
import { listLabIds, loadLab } from '../../core/spec.ts';
import type { LabSpec } from '@try2at/lab-contract';
import type { PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import { HttpError, checkRateLimit } from './http.ts';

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

export interface StoredInstanceState {
  instanceId: string;
  uid: string;
  labId: string;
  state: InstanceLifecycleState;
  url?: string;
  expiresAt?: number;
  errorMessage?: string;
  updatedAt: number;
}

export class LabsService {
  private hintHistory: { uid: string; labId: string; level: number; reason: string; ts: number }[] =
    [];
  private fastSolves: { uid: string; labId: string; elapsedMs: number; ts: number }[] = [];
  /**
   * FLG-017 / FLG-027: Track ONLY participant user IDs per lab (NEVER flag values) so peer-flag
   * detection checks active participants in O(active) with zero extra DB queries before falling back.
   */
  private activeLabUids = new Map<string, Set<string>>();
  /** INT-010: Throttle state per (uid, labId) enforcing at most one accepted activity ping per 30s. */
  private activityPingLastAt = new Map<string, number>();
  /** API-054 / API-055 / INT-011 / INT-014: Server-side capstone step completions (isolated from progress). */
  private capstoneSteps = new Map<string, { steps: Set<number>; totalSteps: number }>();
  /** API-030 / API-032 / INT-019: Latest orchestrator/sandbox instance lifecycle updates per (uid, labId). */
  private instanceStates = new Map<string, StoredInstanceState>();

  constructor(
    private store: PortalStore,
    private cfg: Config,
    private catalogOverride?: () => LabSpec[],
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
    if (this.catalogOverride) return this.catalogOverride();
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

  /** API-025: Returns 404 identically for nonexistent or unpublished/unhealthy labs. */
  get(id: string): LabSpec {
    const l = this.visible().find((x) => x.id === id);
    if (!l) throw new HttpError(404, 'không có lab này', 'not_found');
    return l;
  }

  /** API-026: Returns 403 `lab_locked` when a published lab is gated by an unsolved earlier-chapter capstone. */
  private async assertLabUnlocked(uid: string, target: LabSpec): Promise<void> {
    const all = sortLabs(this.visible());
    const hasCapstones = all.some((l) => l.mode === 'capstone' && l.chapter < target.chapter);
    if (!hasCapstones) return;
    const progresses = await Promise.all(all.map((l) => this.store.getProgress(uid, l.id)));
    const solvedIds = new Set<string>();
    all.forEach((l, i) => {
      if (progresses[i].solvedAt) solvedIds.add(l.id);
    });
    const locks = computeLabLocks(all, solvedIds);
    if (locks.get(target.id)) {
      const requiredCapstones = all
        .filter((l) => l.mode === 'capstone' && l.chapter < target.chapter && !solvedIds.has(l.id))
        .map((l) => ({ id: l.id, chapter: l.chapter, title: l.title }));
      const chaptersList = [...new Set(requiredCapstones.map((c) => c.chapter))].join(', ');
      throw new HttpError(
        403,
        `Lab này đang bị khoá. Hoàn thành capstone chương ${chaptersList} trước để mở khoá.`,
        'lab_locked',
        { requiredCapstones },
      );
    }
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

  /** API-053: Tổng hợp tiến độ theo chương (đã giải, đang làm, còn lại). */
  async mySummary(uid: string) {
    const labs = sortLabs(this.visible());
    const pairs = await Promise.all(
      labs.map(async (l) => ({ l, p: await this.store.getProgress(uid, l.id) })),
    );
    const chapterNumbers = [...new Set(labs.map((l) => l.chapter))].sort((a, b) => a - b);
    const chapters = chapterNumbers.map((chapter) => {
      const inChapter = pairs.filter((x) => x.l.chapter === chapter);
      const solved = inChapter.filter((x) => Boolean(x.p.solvedAt)).length;
      const inProgress = inChapter.filter((x) => !x.p.solvedAt && Boolean(x.p.firstOpenAt)).length;
      const total = inChapter.length;
      return {
        chapter,
        total,
        solved,
        inProgress,
        remaining: total - solved - inProgress,
      };
    });
    const total = pairs.length;
    const solved = pairs.filter((x) => Boolean(x.p.solvedAt)).length;
    const inProgress = pairs.filter((x) => !x.p.solvedAt && Boolean(x.p.firstOpenAt)).length;
    return {
      uid,
      totals: {
        total,
        solved,
        inProgress,
        remaining: total - solved - inProgress,
      },
      chapters,
    };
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
    await this.assertLabUnlocked(uid, l);
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const brief =
      l.brief && existsSync(join(l.dir, l.brief)) ? readFileSync(join(l.dir, l.brief), 'utf8') : '';
    return {
      ...this.summary(l, p),
      brief,
      launchable: this.isLaunchable(l),
      unlockedHintLevel: l.mode === 'capstone' ? -1 : unlockedLevel(p, valid),
      progress: {
        activeMinutes: Math.floor(p.activeMinutes),
        wrongSubmits: p.wrongSubmits,
        solvedAt: p.solvedAt ?? null,
      },
    };
  }

  async launch(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    this.trackActiveLabUid(id, uid);
    const prev = await this.store.getProgress(uid, id);
    const next = touch(prev);
    await this.store.putProgress(uid, id, next);
    await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    const { url, runtime } = this.buildLaunchUrl(uid, l);
    return { url, runtime, class: l.class };
  }

  /** API-027 / API-028 / API-029: Idempotent open endpoint preserving firstOpenAt. */
  async open(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    if (!this.isLaunchable(l)) {
      throw new HttpError(503, 'Lab runtime is not configured', 'runtime_unavailable');
    }
    this.trackActiveLabUid(id, uid);
    const prev = await this.store.getProgress(uid, id);
    const alreadyOpened = Boolean(prev.firstOpenAt);
    const next = touch(prev);
    await this.store.putProgress(uid, id, next);
    if (!alreadyOpened) {
      await this.store.addEvent({ uid, type: 'launch', labId: id, ts: Date.now() });
    }
    const { url, runtime } = this.buildLaunchUrl(uid, l);
    return {
      url,
      runtime,
      class: l.class,
      firstOpenAt: next.firstOpenAt ?? Date.now(),
      alreadyOpened,
    };
  }

  async heartbeat(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    this.trackActiveLabUid(id, uid);
    await this.store.putProgress(uid, id, touch(await this.store.getProgress(uid, id)));
  }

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

  /** API-030 / API-031 / API-032: Tra trạng thái instance của lab (kèm trạng thái từ orchestrator nếu có). */
  async instanceStatus(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    const launchable = this.isLaunchable(l);
    const live = this.instanceStates.get(`${uid}_${id}`);
    if (live) {
      const remainingSeconds = live.expiresAt
        ? Math.max(0, Math.floor((live.expiresAt - Date.now()) / 1000))
        : null;
      return {
        labId: id,
        class: l.class,
        status: live.state,
        launchable,
        instanceId: live.instanceId,
        url: live.url ?? null,
        expiresAt: live.expiresAt ?? null,
        remainingSeconds,
        updatedAt: live.updatedAt,
      };
    }
    return { labId: id, class: l.class, status: launchable ? 'ready' : 'unavailable', launchable };
  }

  /** INT-019: Receive lifecycle state updates from orchestrator/serverless hub. */
  async recordInstanceState(input: InstanceStateRequest): Promise<InstanceStateResponse> {
    this.get(input.labId);
    const recordedAt = Date.now();
    const sanitizedErr = input.errorMessage
      ? redactSecrets(input.errorMessage, [this.cfg.master, this.cfg.internalApiKey])
      : undefined;
    const record: StoredInstanceState = {
      instanceId: input.instanceId,
      uid: input.uid,
      labId: input.labId,
      state: input.state,
      ...(input.url ? { url: input.url } : {}),
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
      ...(sanitizedErr ? { errorMessage: sanitizedErr } : {}),
      updatedAt: recordedAt,
    };
    this.instanceStates.set(`${input.uid}_${input.labId}`, record);
    await this.store.addAuditLog?.({
      uid: input.uid,
      action: 'internal_instance_state',
      targetId: input.instanceId,
      metadata: {
        labId: input.labId,
        state: input.state,
        ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
        ...(sanitizedErr ? { errorMessage: sanitizedErr } : {}),
      },
      createdAt: recordedAt,
    });
    return {
      ok: true,
      instanceId: input.instanceId,
      uid: input.uid,
      labId: input.labId,
      state: input.state,
      recordedAt,
    };
  }

  /**
   * INT-010 / INT-014: Record learner active heartbeat from lab runtime.
   * Throttled to at most once per 30 seconds per (uid, labId); Portal itself decides
   * the safe activeMinutes increment and NEVER lets the lab write solvedAt or arbitrary progress.
   */
  async recordActivityPing(
    uid: string,
    labId: string,
    now = Date.now(),
  ): Promise<ActivityPingResponse> {
    this.get(labId);
    const user = await this.store.getUser(uid);
    if (!user) throw new HttpError(404, 'Không tìm thấy người học.', 'not_found');

    const key = `${uid}_${labId}`;
    const lastPing = this.activityPingLastAt.get(key);
    const current = await this.store.getProgress(uid, labId);
    const throttleMs = INTERNAL_HTTP_POLICY.activityPingThrottleMs;

    if (lastPing !== undefined && now - lastPing < throttleMs) {
      return {
        ok: true,
        uid,
        labId,
        accepted: false,
        throttled: true,
        nextAllowedAt: lastPing + throttleMs,
        activeMinutes: Number(current.activeMinutes.toFixed(4)),
      };
    }

    this.activityPingLastAt.set(key, now);
    this.trackActiveLabUid(labId, uid);

    // Bounded increment: 0.5 minutes (30s heartbeat slice) up to max 5 minutes gap.
    const rawGapMinutes = current.lastActivityAt
      ? Math.min(Math.max(0, now - current.lastActivityAt), 5 * 60_000) / 60_000
      : 0.5;
    const incrementMinutes = Math.max(0.5, rawGapMinutes);
    const next: Progress = {
      ...current,
      firstOpenAt: current.firstOpenAt ?? now,
      lastActivityAt: now,
      activeMinutes: Number((current.activeMinutes + incrementMinutes).toFixed(4)),
    };
    await this.store.putProgress(uid, labId, next);

    return {
      ok: true,
      uid,
      labId,
      accepted: true,
      throttled: false,
      nextAllowedAt: now + throttleMs,
      activeMinutes: next.activeMinutes,
    };
  }

  /**
   * API-054 / INT-011 / INT-014: Idempotently record capstone step completion.
   * Isolated from `progress.solvedAt` so lab runtimes can never mark a lab solved directly.
   */
  async recordCapstoneStep(
    uid: string,
    labId: string,
    stepIndex: number,
    totalSteps: number,
  ): Promise<CapstoneStepResponse> {
    this.get(labId);
    const user = await this.store.getUser(uid);
    if (!user) throw new HttpError(404, 'Không tìm thấy người học.', 'not_found');

    const key = `${uid}_${labId}`;
    let entry = this.capstoneSteps.get(key);
    if (!entry) {
      entry = { steps: new Set<number>(), totalSteps };
      this.capstoneSteps.set(key, entry);
    } else {
      entry.totalSteps = Math.max(entry.totalSteps, totalSteps);
    }

    const alreadyRecorded = entry.steps.has(stepIndex);
    if (!alreadyRecorded) {
      entry.steps.add(stepIndex);
      await this.store.addAuditLog?.({
        uid,
        action: 'capstone_step_completed',
        targetId: labId,
        metadata: { stepIndex, totalSteps: entry.totalSteps, completedCount: entry.steps.size },
        createdAt: Date.now(),
      });
    }

    return {
      ok: true,
      uid,
      labId,
      completedCount: entry.steps.size,
      totalSteps: entry.totalSteps,
      recorded: !alreadyRecorded,
      duplicate: alreadyRecorded,
    };
  }

  /** API-055: Returns ONLY numeric completed step counts — never step names, hints, or answers. */
  async getCapstoneSteps(uid: string, labId: string) {
    const l = this.get(labId);
    await this.assertLabUnlocked(uid, l);
    const entry = this.capstoneSteps.get(`${uid}_${labId}`);
    return {
      labId,
      completedCount: entry ? entry.steps.size : 0,
      totalSteps: entry ? entry.totalSteps : 0,
    };
  }

  async reset(uid: string, id: string, res?: Response) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    await checkRateLimit(
      this.store,
      res,
      `reset_${uid}_${id}`,
      5,
      5 * 60_000,
      'Reset quá nhanh. Thử lại sau vài phút.',
    );
    await this.store.putProgress(uid, id, emptyProgress());
    return { ok: true };
  }

  async submit(uid: string, id: string, raw: string, res?: Response) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    await checkRateLimit(
      this.store,
      res,
      `submit_${uid}_${id}`,
      10,
      5 * 60_000,
      'Nộp quá nhanh. Thử lại sau vài phút.',
    );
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
    await this.assertLabUnlocked(uid, l);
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

  /** API-046 / API-047 / API-048: Explicitly unlock a single hint level with server-side condition check & audit log. */
  async unlockHint(uid: string, id: string, level: number) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    if (l.mode === 'capstone') {
      throw new HttpError(403, 'Bài capstone không hỗ trợ gợi ý.', 'capstone_no_hints');
    }
    if (!Number.isInteger(level) || level < 0 || level > 4) {
      throw new HttpError(400, 'Mức gợi ý phải là số nguyên từ 0 đến 4.', 'bad_request');
    }
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const maxLevel = unlockedLevel(p, valid);
    if (level > maxLevel) {
      const cond = conditions(p, valid) as Record<string, { need: string; have: string }>;
      throw new HttpError(403, 'Chưa đủ điều kiện mở mức gợi ý này.', 'hint_locked', {
        level,
        condition: cond[`L${level}`],
      });
    }
    const now = Date.now();
    this.hintHistory.push({ uid, labId: id, level, reason: `unlock_L${level}`, ts: now });
    await this.store.addAuditLog?.({
      uid,
      action: 'hint_unlocked',
      targetId: id,
      metadata: { level },
      createdAt: now,
    });
    const text = parseHints(join(l.dir, l.hints));
    return {
      level,
      title: LEVEL_TITLES[level],
      unlocked: true,
      text: text[level],
    };
  }

  /** API-051: Return full solution writeup ONLY when eligible (solved or >= 7d since open for guided; solved for capstone). */
  async writeup(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    const p = await this.store.getProgress(uid, id);
    const valid = (await this.store.listNotes(uid, id)).filter(noteIsValid).length;
    const eligible = l.mode === 'capstone' ? Boolean(p.solvedAt) : unlockedLevel(p, valid) >= 4;
    if (!eligible) {
      throw new HttpError(
        403,
        'Chưa đủ điều kiện xem bài giải chi tiết (cần giải xong lab hoặc sau 7 ngày kể từ lần mở đầu).',
        'writeup_locked',
      );
    }
    const text = parseHints(join(l.dir, l.hints));
    return {
      labId: id,
      title: l.title,
      writeup: text[4],
    };
  }

  async addNote(uid: string, id: string, text: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    if (Buffer.byteLength(text, 'utf8') > 16 * 1024) {
      throw new HttpError(413, 'Ghi chú vượt quá giới hạn 16 KB.', 'payload_too_large');
    }
    await this.store.addNote(uid, id, text);
    return { valid: noteIsValid(text) };
  }

  async notes(uid: string, id: string) {
    const l = this.get(id);
    await this.assertLabUnlocked(uid, l);
    return (await this.store.listNotes(uid, id)).map((text) => ({
      text,
      valid: noteIsValid(text),
    }));
  }
}
