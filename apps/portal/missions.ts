import type { LabSpec } from '@try2at/lab-contract';
import type { MissionClaimRecord, PortalStore } from '../../core/store.ts';
import { HttpError } from './http.ts';
import type { LabsService } from './labs-service.ts';
import { buildActivityDayCounts, computeStreaks, dayKeyUtc } from './ranking.ts';

export type { MissionClaimRecord };

export type MissionCadence = 'daily' | 'weekly';

export interface MissionDefinition {
  id: string;
  cadence: MissionCadence;
  title: string;
  description: string;
  rewardXp: number;
  target: number;
}

export interface MissionView extends MissionDefinition {
  current: number;
  completed: boolean;
  claimed: boolean;
}

export interface MissionsStateResponse {
  daily: MissionView[];
  weekly: MissionView[];
  claimedXpTotal: number;
  resetAtDaily: number;
  resetAtWeekly: number;
}

export interface ClaimMissionResponse extends MissionsStateResponse {
  ok: true;
  claimedMissionId: string;
  awardedXp: number;
}

export const DAILY_MISSIONS: readonly MissionDefinition[] = [
  {
    id: 'daily-launch',
    cadence: 'daily',
    title: 'Spin Up a Live Target',
    description: 'Launch & inspect any live lab today.',
    rewardXp: 25,
    target: 1,
  },
  {
    id: 'daily-solve',
    cadence: 'daily',
    title: 'Daily Exploit',
    description: 'Solve 1 live lab today.',
    rewardXp: 50,
    target: 1,
  },
  {
    id: 'daily-precision',
    cadence: 'daily',
    title: 'Surgical Precision',
    description: 'Complete a lab with zero wrong flag submissions.',
    rewardXp: 40,
    target: 1,
  },
] as const;

export const WEEKLY_MISSIONS: readonly MissionDefinition[] = [
  {
    id: 'weekly-hat-trick',
    cadence: 'weekly',
    title: 'Weekly Hat Trick',
    description: 'Solve 3 distinct live labs this week.',
    rewardXp: 150,
    target: 3,
  },
  {
    id: 'weekly-streak',
    cadence: 'weekly',
    title: 'Streak Builder',
    description: 'Reach a 3-day active streak.',
    rewardXp: 100,
    target: 3,
  },
  {
    id: 'weekly-multi-topic',
    cadence: 'weekly',
    title: 'Cross-Domain Operator',
    description: 'Practice across 2+ distinct security chapters.',
    rewardXp: 120,
    target: 2,
  },
] as const;

export const ALL_MISSIONS: readonly MissionDefinition[] = [...DAILY_MISSIONS, ...WEEKLY_MISSIONS];

const MISSION_MAP = new Map<string, MissionDefinition>(ALL_MISSIONS.map((m) => [m.id, m]));

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

export function startOfDayUtc(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function startOfIsoWeekUtc(nowMs: number): number {
  const d = new Date(nowMs);
  const diffToMonday = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday);
}

export function isoWeekKeyUtc(nowMs: number): string {
  const mon = startOfIsoWeekUtc(nowMs);
  const thu = new Date(mon + 3 * DAY_MS);
  const isoYear = thu.getUTCFullYear();
  const jan4 = Date.UTC(isoYear, 0, 4);
  const week1Mon = startOfIsoWeekUtc(jan4);
  const weekNum = Math.floor((mon - week1Mon) / WEEK_MS) + 1;
  return `${isoYear}-W${String(weekNum).padStart(2, '0')}`;
}

export interface MissionsServiceOptions {
  now?: () => number;
}

export class MissionsService {
  private readonly now: () => number;

  constructor(
    private readonly store: PortalStore,
    private readonly labs: LabsService,
    opts?: MissionsServiceOptions,
  ) {
    this.now = opts?.now ?? (() => Date.now());
  }

  private claimKey(uid: string, periodKey: string, missionId: string): string {
    return `${uid}:${periodKey}:${missionId}`;
  }

  async getBonusXp(uid: string): Promise<number> {
    return this.store.getMissionBonusXp(uid);
  }

  async getAllBonusXp(): Promise<Map<string, number>> {
    const allClaims = await this.store.listAllMissionClaims();
    const totals = new Map<string, number>();
    for (const c of allClaims) {
      totals.set(c.uid, (totals.get(c.uid) ?? 0) + c.rewardXp);
    }
    return totals;
  }

  async getMissions(uid: string): Promise<MissionsStateResponse> {
    const nowMs = this.now();
    const dayStart = startOfDayUtc(nowMs);
    const dayEnd = dayStart + DAY_MS;
    const weekStart = startOfIsoWeekUtc(nowMs);
    const weekEnd = weekStart + WEEK_MS;
    const dailyKey = dayKeyUtc(nowMs);
    const weeklyKey = isoWeekKeyUtc(nowMs);

    const visible = this.labs.visible();
    const visibleMap = new Map<string, LabSpec>(visible.map((l) => [l.id, l]));

    const [userProgress, submissions, events, userClaims] = await Promise.all([
      this.store.listUserProgress(uid),
      this.store.listSubmissions({ uid, limit: 500 }),
      this.store.listEvents(1000, uid),
      this.store.listMissionClaims(uid),
    ]);

    const claimedKeys = new Set(
      userClaims.map((c) => this.claimKey(c.uid, c.periodKey, c.missionId)),
    );
    const claimedXpTotal = userClaims.reduce((sum, c) => sum + c.rewardXp, 0);

    const userEvents = events.filter((e) => e.uid === uid);

    // Unified activity dayCounts for streak computation across all Academy views
    const visibleIds = new Set<string>(visible.map((l) => l.id));
    const dayCounts = buildActivityDayCounts({
      progressEntries: userProgress,
      visibleLabIds: visibleIds,
      submissions,
      events: userEvents,
      uid,
    });
    const { currentStreak } = computeStreaks(dayCounts, nowMs);

    // 1. daily-launch: launched or opened any live lab today
    let launchedTodayCount = 0;
    for (const ev of userEvents) {
      if (ev.type === 'launch' && ev.ts >= dayStart && ev.ts < dayEnd) {
        launchedTodayCount += 1;
        break;
      }
    }
    if (launchedTodayCount === 0) {
      for (const { labId, progress } of userProgress) {
        if (!visibleMap.has(labId)) continue;
        if (
          progress.firstOpenAt &&
          progress.firstOpenAt >= dayStart &&
          progress.firstOpenAt < dayEnd
        ) {
          launchedTodayCount = 1;
          break;
        }
      }
    }

    // 2. daily-solve & 3. daily-precision
    const wrongSubmissionLabs = new Set<string>();
    for (const sub of submissions) {
      if (sub.uid === uid && sub.correct === false) {
        wrongSubmissionLabs.add(sub.labId);
      }
    }
    const solvedTodayLabs = new Set<string>();
    const precisionTodayLabs = new Set<string>();
    for (const { labId, progress } of userProgress) {
      if (!visibleMap.has(labId)) continue;
      if (progress.solvedAt && progress.solvedAt >= dayStart && progress.solvedAt < dayEnd) {
        solvedTodayLabs.add(labId);
        if ((progress.wrongSubmits ?? 0) === 0 && !wrongSubmissionLabs.has(labId)) {
          precisionTodayLabs.add(labId);
        }
      }
    }
    for (const ev of userEvents) {
      if (
        ev.type === 'solve' &&
        ev.labId &&
        visibleMap.has(ev.labId) &&
        ev.ts >= dayStart &&
        ev.ts < dayEnd
      ) {
        solvedTodayLabs.add(ev.labId);
      }
    }

    // 4. weekly-hat-trick: 3 distinct live labs solved this ISO week
    const solvedWeekLabs = new Set<string>();
    for (const { labId, progress } of userProgress) {
      if (!visibleMap.has(labId)) continue;
      if (progress.solvedAt && progress.solvedAt >= weekStart && progress.solvedAt < weekEnd) {
        solvedWeekLabs.add(labId);
      }
    }
    for (const ev of userEvents) {
      if (
        ev.type === 'solve' &&
        ev.labId &&
        visibleMap.has(ev.labId) &&
        ev.ts >= weekStart &&
        ev.ts < weekEnd
      ) {
        solvedWeekLabs.add(ev.labId);
      }
    }

    // 6. weekly-multi-topic: practice across 2+ distinct security chapters this week
    const practicedChaptersThisWeek = new Set<number>();
    const addChapterIfVisible = (labId?: string) => {
      if (!labId) return;
      const spec = visibleMap.get(labId);
      if (spec) practicedChaptersThisWeek.add(spec.chapter);
    };
    for (const { labId, progress } of userProgress) {
      const activeInWeek =
        (progress.solvedAt && progress.solvedAt >= weekStart && progress.solvedAt < weekEnd) ||
        (progress.firstOpenAt &&
          progress.firstOpenAt >= weekStart &&
          progress.firstOpenAt < weekEnd);
      if (activeInWeek) addChapterIfVisible(labId);
    }
    for (const ev of userEvents) {
      if ((ev.type === 'launch' || ev.type === 'solve') && ev.ts >= weekStart && ev.ts < weekEnd) {
        addChapterIfVisible(ev.labId);
      }
    }
    for (const sub of submissions) {
      if (sub.ts >= weekStart && sub.ts < weekEnd) {
        addChapterIfVisible(sub.labId);
      }
    }

    const rawCounts: Record<string, number> = {
      'daily-launch': launchedTodayCount,
      'daily-solve': solvedTodayLabs.size,
      'daily-precision': precisionTodayLabs.size,
      'weekly-hat-trick': solvedWeekLabs.size,
      'weekly-streak': currentStreak,
      'weekly-multi-topic': practicedChaptersThisWeek.size,
    };

    const hydrate = (def: MissionDefinition, periodKey: string): MissionView => {
      const raw = rawCounts[def.id] ?? 0;
      const current = Math.min(def.target, Math.max(0, raw));
      const claimed = claimedKeys.has(this.claimKey(uid, periodKey, def.id));
      const completed = current >= def.target || claimed;
      return {
        ...def,
        current: claimed ? def.target : current,
        completed,
        claimed,
      };
    };

    return {
      daily: DAILY_MISSIONS.map((d) => hydrate(d, dailyKey)),
      weekly: WEEKLY_MISSIONS.map((w) => hydrate(w, weeklyKey)),
      claimedXpTotal,
      resetAtDaily: dayEnd,
      resetAtWeekly: weekEnd,
    };
  }

  async claimMission(uid: string, missionId: string): Promise<ClaimMissionResponse> {
    const def = MISSION_MAP.get(missionId);
    if (!def) {
      throw new HttpError(404, 'Mission not found.', 'not_found');
    }

    const nowMs = this.now();
    const periodKey = def.cadence === 'daily' ? dayKeyUtc(nowMs) : isoWeekKeyUtc(nowMs);

    const state = await this.getMissions(uid);
    const list = def.cadence === 'daily' ? state.daily : state.weekly;
    const match = list.find((m) => m.id === def.id);
    if (match?.claimed) {
      throw new HttpError(
        409,
        'Mission reward has already been claimed for this period.',
        'already_claimed',
      );
    }
    if (!match || !match.completed) {
      throw new HttpError(400, 'Mission requirements are not completed yet.', 'mission_incomplete');
    }

    const claimResult = await this.store.claimMission({
      uid,
      periodKey,
      missionId: def.id,
      rewardXp: def.rewardXp,
      claimedAt: nowMs,
    });
    if (!claimResult.created) {
      throw new HttpError(
        409,
        'Mission reward has already been claimed for this period.',
        'already_claimed',
      );
    }

    const updated = await this.getMissions(uid);
    return {
      ok: true,
      claimedMissionId: def.id,
      awardedXp: def.rewardXp,
      ...updated,
    };
  }
}
