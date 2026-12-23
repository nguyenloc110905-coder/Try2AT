import type { LabSpec } from '@try2at/lab-contract';
import type { Progress } from '../../core/hints.ts';
import type { ActivityEvent } from '../../core/schema.ts';
import type { Certificate, Submission, User } from '../../core/store.ts';
import {
  DIFFICULTY_POINTS,
  difficultyForLab,
  scoreSolve,
  topicForLab,
  type Difficulty,
  type FirstBloodAchievement,
} from './ranking.ts';

export interface LearningPathCatalogItem {
  id: string;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  labIds: string[];
}

export interface EfficiencyTelemetry {
  medianSolveMinutes: number | null;
  averageSolveMinutes: number | null;
  firstTryAccuracyPct: number;
  totalAttempts: number;
  totalActiveMinutes: number;
  fastestSolve: { labId: string; title: string; minutes: number } | null;
}

export interface WeeklyVelocityPoint {
  weekLabel: string;
  weekStart: string;
  solves: number;
  xpEarned: number;
  activeMinutes: number;
}

export type SkillDomainKey =
  'access-control' | 'auth-logic' | 'injection-data' | 'client-side' | 'api-cloud' | 'ai-emerging';

export interface SkillRadarAxis {
  key: SkillDomainKey;
  label: string;
  shortLabel: string;
  score: number;
  solved: number;
  total: number;
  points: number;
}

export interface StudyRecommendation {
  labId: string;
  title: string;
  difficulty: Difficulty;
  topic: string;
  domain: string;
  estimatedMinutes: number;
  xpValue: number;
  inProgress: boolean;
  reasonTag: string;
  pathId: string | null;
  pathTitle: string | null;
}

export interface AdaptiveStudyPlan {
  weeklyGoalLabs: number;
  solvesThisWeek: number;
  goalPercent: number;
  goalMet: boolean;
  weakestDomain: { key: SkillDomainKey; label: string; score: number } | null;
  recommendations: StudyRecommendation[];
  proLockedRemaining: number;
}

export interface LabProgressPair {
  lab: LabSpec;
  progress: Progress;
}

export interface ProcessingAnalyticsInput {
  user: User | null;
  pairs: LabProgressPair[];
  submissions: Submission[];
  events: ActivityEvent[];
  learningPaths: LearningPathCatalogItem[];
  firstBloodMap?: Map<string, FirstBloodAchievement>;
  lockedLabIds?: ReadonlySet<string>;
  proLockedLabIds?: ReadonlySet<string>;
  nowMs?: number;
}

export interface ProcessingAnalyticsResult {
  efficiency: EfficiencyTelemetry;
  weeklyVelocity: WeeklyVelocityPoint[];
  skillRadar: SkillRadarAxis[];
  studyPlan: AdaptiveStudyPlan;
}

export interface LearningPathStep {
  order: number;
  labId: string;
  title: string;
  topic: string;
  difficulty: Difficulty;
  availability: 'live' | 'upcoming';
  status: 'solved' | 'in_progress' | 'not_started';
  prerequisites: string[];
  estimatedMinutes: number;
  xpValue: number;
  solvedAt: number | null;
  activeMinutes: number;
  wrongSubmits: number;
}

export interface LearningPathDetail {
  id: string;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  totalSteps: number;
  liveSteps: number;
  upcomingSteps: number;
  solvedSteps: number;
  percent: number;
  estimatedTotalMinutes: number;
  liveEstimatedMinutes: number;
  totalXp: number;
  earnedXp: number;
  completed: boolean;
  certificateEligible: boolean;
  certificateId: string | null;
  issuedAt: number | null;
  nextLabId: string | null;
  steps: LearningPathStep[];
}

export type ActivityFilterType = 'all' | 'solve' | 'launch' | 'login';

export interface EnrichedActivityItem {
  id: string;
  type: 'solve' | 'launch' | 'login';
  ts: number;
  isoTime: string;
  labId: string | null;
  labTitle: string | null;
  difficulty: Difficulty | null;
  topic: string | null;
  provider: string | null;
  xpAwarded: number | null;
  summary: string;
}

export const ESTIMATED_MINUTES_BY_DIFFICULTY: Record<Difficulty, number> = {
  apprentice: 15,
  practitioner: 25,
  expert: 40,
};

export interface SkillDomainDef {
  key: SkillDomainKey;
  label: string;
  shortLabel: string;
  topicSlugs: string[];
}

export const SKILL_DOMAINS: SkillDomainDef[] = [
  {
    key: 'access-control',
    label: 'Access Control',
    shortLabel: 'Access Ctrl',
    topicSlugs: ['access-control', 'information-disclosure'],
  },
  {
    key: 'auth-logic',
    label: 'Authentication & Logic',
    shortLabel: 'Auth & Logic',
    topicSlugs: [
      'authentication',
      'business-logic',
      'jwt',
      'oauth',
      'race-conditions',
      'cryptography',
    ],
  },
  {
    key: 'injection-data',
    label: 'Injection & Data',
    shortLabel: 'Injection',
    topicSlugs: [
      'sql-injection',
      'nosql-injection',
      'path-traversal',
      'file-upload',
      'ssrf',
      'xxe',
      'os-command-injection',
      'ssti',
      'insecure-deserialization',
    ],
  },
  {
    key: 'client-side',
    label: 'Client-Side Defense',
    shortLabel: 'Client-Side',
    topicSlugs: ['xss', 'csrf', 'cors', 'clickjacking', 'dom-based', 'prototype-pollution'],
  },
  {
    key: 'api-cloud',
    label: 'API & Cloud',
    shortLabel: 'API & Cloud',
    topicSlugs: [
      'graphql',
      'api-testing',
      'websockets',
      'request-smuggling',
      'host-header',
      'web-cache',
    ],
  },
  {
    key: 'ai-emerging',
    label: 'AI & Emerging',
    shortLabel: 'AI & MCP',
    topicSlugs: ['llm-security', 'mcp-security'],
  },
];

const DOMAIN_BY_TOPIC_SLUG = new Map<string, SkillDomainDef>();
for (const domain of SKILL_DOMAINS) {
  for (const slug of domain.topicSlugs) {
    DOMAIN_BY_TOPIC_SLUG.set(slug, domain);
  }
}

export function domainForTopicSlug(slug: string): SkillDomainDef {
  return DOMAIN_BY_TOPIC_SLUG.get(slug.toLowerCase()) ?? SKILL_DOMAINS[0];
}

export function domainForLab(lab: Pick<LabSpec, 'id' | 'tags'>): SkillDomainDef {
  return domainForTopicSlug(topicForLab(lab).slug);
}

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/** Return Monday 00:00:00.000 UTC for the ISO week containing `ts`. */
export function isoWeekStartUtc(ts: number): number {
  const d = new Date(ts);
  const utcDay = d.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (utcDay + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - offsetFromMonday);
}

/** Return ISO week number (1..53) and formatted label like `W49`. */
export function isoWeekLabel(weekStartMs: number): string {
  const d = new Date(weekStartMs);
  // Thursday of the same ISO week determines the ISO week-year
  const thu = new Date(weekStartMs + 3 * DAY_MS);
  const yearStart = Date.UTC(thu.getUTCFullYear(), 0, 1);
  const weekNo = Math.ceil(((thu.getTime() - yearStart) / DAY_MS + 1) / 7);
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return `W${String(weekNo).padStart(2, '0')} (${monthNames[d.getUTCMonth()]} ${d.getUTCDate()})`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function solveDurationMinutes(p: Progress): number {
  if (p.activeMinutes > 0) return round1(p.activeMinutes);
  if (p.firstOpenAt && p.solvedAt && p.solvedAt > p.firstOpenAt) {
    return Math.max(0.5, round1((p.solvedAt - p.firstOpenAt) / 60_000));
  }
  return 1;
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return round1(sorted[mid]);
  return round1((sorted[mid - 1] + sorted[mid]) / 2);
}

export function computeEfficiencyTelemetry(
  pairs: LabProgressPair[],
  submissions: Submission[],
): EfficiencyTelemetry {
  const solvedPairs = pairs.filter((x) => Boolean(x.progress.solvedAt));
  const wrongSubmissionLabs = new Set<string>();
  for (const sub of submissions) {
    if (sub.correct === false) {
      wrongSubmissionLabs.add(sub.labId);
    }
  }
  const durations: number[] = [];
  let zeroWrongSolves = 0;
  let totalActive = 0;
  let totalWrong = 0;
  let fastestSolve: { labId: string; title: string; minutes: number; solvedAt: number } | null =
    null;

  for (const { lab, progress } of pairs) {
    totalActive += Math.max(0, progress.activeMinutes ?? 0);
    totalWrong += Math.max(0, progress.wrongSubmits ?? 0);
    if (!progress.solvedAt) continue;

    const mins = solveDurationMinutes(progress);
    durations.push(mins);
    if ((progress.wrongSubmits ?? 0) === 0 && !wrongSubmissionLabs.has(lab.id)) {
      zeroWrongSolves += 1;
    }

    if (
      !fastestSolve ||
      mins < fastestSolve.minutes ||
      (mins === fastestSolve.minutes && progress.solvedAt < fastestSolve.solvedAt)
    ) {
      fastestSolve = {
        labId: lab.id,
        title: lab.title,
        minutes: mins,
        solvedAt: progress.solvedAt,
      };
    }
  }

  const medianSolveMinutes = computeMedian(durations);
  const averageSolveMinutes =
    durations.length > 0
      ? round1(durations.reduce((acc, v) => acc + v, 0) / durations.length)
      : null;
  const firstTryAccuracyPct =
    solvedPairs.length > 0 ? Math.round((zeroWrongSolves / solvedPairs.length) * 100) : 0;
  const totalAttempts =
    submissions.length > 0 ? submissions.length : solvedPairs.length + totalWrong;

  return {
    medianSolveMinutes,
    averageSolveMinutes,
    firstTryAccuracyPct,
    totalAttempts,
    totalActiveMinutes: Math.floor(totalActive),
    fastestSolve: fastestSolve
      ? {
          labId: fastestSolve.labId,
          title: fastestSolve.title,
          minutes: fastestSolve.minutes,
        }
      : null,
  };
}

export function computeWeeklyVelocity(
  pairs: LabProgressPair[],
  uid: string | undefined,
  firstBloodMap?: Map<string, FirstBloodAchievement>,
  nowMs = Date.now(),
): WeeklyVelocityPoint[] {
  const currentWeekStart = isoWeekStartUtc(nowMs);
  const buckets = new Map<number, WeeklyVelocityPoint>();
  const orderedStarts: number[] = [];

  for (let i = 7; i >= 0; i--) {
    const start = currentWeekStart - i * WEEK_MS;
    orderedStarts.push(start);
    buckets.set(start, {
      weekLabel: isoWeekLabel(start),
      weekStart: new Date(start).toISOString().slice(0, 10),
      solves: 0,
      xpEarned: 0,
      activeMinutes: 0,
    });
  }

  for (const { lab, progress } of pairs) {
    if (progress.solvedAt) {
      const ws = isoWeekStartUtc(progress.solvedAt);
      const bucket = buckets.get(ws);
      if (bucket) {
        const diff = difficultyForLab(lab);
        const scored = scoreSolve({
          difficulty: diff,
          wrongSubmits: progress.wrongSubmits ?? 0,
          activeMinutes: progress.activeMinutes ?? 0,
          isFirstBlood: Boolean(uid && firstBloodMap?.get(lab.id)?.uid === uid),
        });
        bucket.solves += 1;
        bucket.xpEarned += scored.totalPoints;
        bucket.activeMinutes += Math.round(Math.max(0, progress.activeMinutes ?? 0));
      }
    } else if (progress.lastActivityAt && (progress.activeMinutes ?? 0) > 0) {
      const ws = isoWeekStartUtc(progress.lastActivityAt);
      const bucket = buckets.get(ws);
      if (bucket) {
        bucket.activeMinutes += Math.round(progress.activeMinutes);
      }
    }
  }

  return orderedStarts.map((s) => buckets.get(s)!);
}

export function computeSkillRadar(
  pairs: LabProgressPair[],
  uid: string | undefined,
  firstBloodMap?: Map<string, FirstBloodAchievement>,
): SkillRadarAxis[] {
  const agg = new Map<
    SkillDomainKey,
    {
      def: SkillDomainDef;
      solved: number;
      total: number;
      solvedWeight: number;
      totalWeight: number;
      points: number;
    }
  >();

  for (const def of SKILL_DOMAINS) {
    agg.set(def.key, {
      def,
      solved: 0,
      total: 0,
      solvedWeight: 0,
      totalWeight: 0,
      points: 0,
    });
  }

  for (const { lab, progress } of pairs) {
    const def = domainForLab(lab);
    const diff = difficultyForLab(lab);
    const weight = DIFFICULTY_POINTS[diff];
    const row = agg.get(def.key)!;
    row.total += 1;
    row.totalWeight += weight;

    if (progress.solvedAt) {
      const scored = scoreSolve({
        difficulty: diff,
        wrongSubmits: progress.wrongSubmits ?? 0,
        activeMinutes: progress.activeMinutes ?? 0,
        isFirstBlood: Boolean(uid && firstBloodMap?.get(lab.id)?.uid === uid),
      });
      row.solved += 1;
      row.solvedWeight += weight;
      row.points += scored.totalPoints;
    }
  }

  return SKILL_DOMAINS.map((def) => {
    const row = agg.get(def.key)!;
    const score =
      row.totalWeight > 0
        ? Math.min(100, Math.round((row.solvedWeight / row.totalWeight) * 100))
        : 0;
    return {
      key: def.key,
      label: def.label,
      shortLabel: def.shortLabel,
      score,
      solved: row.solved,
      total: row.total,
      points: row.points,
    };
  });
}

const DIFFICULTY_ORDER: Record<Difficulty, number> = {
  apprentice: 0,
  practitioner: 1,
  expert: 2,
};

export function computeAdaptiveStudyPlan(
  user: User | null,
  pairs: LabProgressPair[],
  skillRadar: SkillRadarAxis[],
  learningPaths: LearningPathCatalogItem[],
  nowMs = Date.now(),
  lockedLabIds?: ReadonlySet<string>,
  proLockedLabIds?: ReadonlySet<string>,
): AdaptiveStudyPlan {
  const rawGoal = user?.preferences?.weeklyGoalLabs;
  const weeklyGoalLabs =
    typeof rawGoal === 'number' && Number.isFinite(rawGoal) && rawGoal >= 1
      ? Math.min(100, Math.round(rawGoal))
      : 3;

  const currentWeekStart = isoWeekStartUtc(nowMs);
  const solvesThisWeek = pairs.filter(
    ({ progress }) =>
      typeof progress.solvedAt === 'number' && progress.solvedAt >= currentWeekStart,
  ).length;
  const goalPercent = Math.min(100, Math.round((solvesThisWeek / weeklyGoalLabs) * 100));
  const goalMet = solvesThisWeek >= weeklyGoalLabs;

  // Map labId -> first matching learning path
  const labToPath = new Map<string, LearningPathCatalogItem>();
  for (const path of learningPaths) {
    for (const labId of path.labIds) {
      if (!labToPath.has(labId)) labToPath.set(labId, path);
    }
  }

  const availableDomains = skillRadar.filter((d) => d.total > 0);
  // Ties keep the curriculum order, so a new learner starts where Home sends them.
  const sortedDomains = [...availableDomains].sort(
    (a, b) => a.score - b.score || a.solved - b.solved,
  );
  const weakestDomainAxis = sortedDomains[0] ?? null;

  const preferredDiff = user?.preferredDifficulty ?? 'apprentice';
  const diffDistance = (d: Difficulty) =>
    Math.abs(DIFFICULTY_ORDER[d] - DIFFICULTY_ORDER[preferredDiff]);

  const isUnavailable = (labId: string) =>
    Boolean(lockedLabIds?.has(labId) || proLockedLabIds?.has(labId));

  const proLockedRemaining = pairs.filter(
    (x) => !x.progress.solvedAt && Boolean(proLockedLabIds?.has(x.lab.id)),
  ).length;

  const unsolved = pairs.filter((x) => !x.progress.solvedAt && !isUnavailable(x.lab.id));
  const picked = new Map<string, StudyRecommendation>();

  const toRec = (pair: LabProgressPair, reasonTag: string): StudyRecommendation => {
    const diff = difficultyForLab(pair.lab);
    const topic = topicForLab(pair.lab);
    const domain = domainForLab(pair.lab);
    const path = labToPath.get(pair.lab.id) ?? null;
    return {
      labId: pair.lab.id,
      title: pair.lab.title,
      difficulty: diff,
      topic: topic.title,
      domain: domain.label,
      estimatedMinutes: ESTIMATED_MINUTES_BY_DIFFICULTY[diff],
      xpValue: DIFFICULTY_POINTS[diff],
      inProgress: Boolean(pair.progress.firstOpenAt),
      reasonTag,
      pathId: path?.id ?? null,
      pathTitle: path?.title ?? null,
    };
  };

  // Priority 1: Most recently active in-progress lab (finish what you started)
  const inProgress = unsolved
    .filter((x) => Boolean(x.progress.firstOpenAt))
    .sort((a, b) => (b.progress.lastActivityAt ?? 0) - (a.progress.lastActivityAt ?? 0));
  if (inProgress[0]) {
    picked.set(inProgress[0].lab.id, toRec(inProgress[0], 'In progress — finish now'));
  }

  // Priority 2: Unsolved labs targeting weakest security domains
  for (const domainAxis of sortedDomains) {
    if (picked.size >= 3) break;
    const candidates = unsolved
      .filter((x) => !picked.has(x.lab.id) && domainForLab(x.lab).key === domainAxis.key)
      .sort((a, b) => {
        const da = difficultyForLab(a.lab);
        const db = difficultyForLab(b.lab);
        return (
          diffDistance(da) - diffDistance(db) ||
          DIFFICULTY_ORDER[da] - DIFFICULTY_ORDER[db] ||
          a.lab.chapter - b.lab.chapter ||
          (a.lab.mode === b.lab.mode ? 0 : a.lab.mode === 'guided' ? -1 : 1) ||
          (a.lab.order ?? Number.MAX_SAFE_INTEGER) - (b.lab.order ?? Number.MAX_SAFE_INTEGER) ||
          a.lab.id.localeCompare(b.lab.id)
        );
      });
    if (candidates[0]) {
      picked.set(candidates[0].lab.id, toRec(candidates[0], `Weakest domain: ${domainAxis.label}`));
    }
  }

  // Priority 3: Next step in active or core learning paths
  if (picked.size < 3) {
    const solvedIds = new Set(pairs.filter((x) => x.progress.solvedAt).map((x) => x.lab.id));
    const pairById = new Map(pairs.map((x) => [x.lab.id, x]));
    const orderedPaths = [...learningPaths].sort((a, b) => {
      const aSolved = a.labIds.filter((id) => solvedIds.has(id)).length;
      const bSolved = b.labIds.filter((id) => solvedIds.has(id)).length;
      const aStarted = aSolved > 0 && aSolved < a.labIds.length ? 1 : 0;
      const bStarted = bSolved > 0 && bSolved < b.labIds.length ? 1 : 0;
      return bStarted - aStarted || bSolved - aSolved;
    });
    for (const path of orderedPaths) {
      if (picked.size >= 3) break;
      for (const labId of path.labIds) {
        if (picked.size >= 3) break;
        const candidate = pairById.get(labId);
        if (
          candidate &&
          !candidate.progress.solvedAt &&
          !isUnavailable(labId) &&
          !picked.has(labId)
        ) {
          picked.set(labId, toRec(candidate, `Next step in ${path.title}`));
          break;
        }
      }
    }
  }

  // Priority 4: Fill any remaining slots with lowest-difficulty unsolved labs
  if (picked.size < 3) {
    const rest = unsolved
      .filter((x) => !picked.has(x.lab.id))
      .sort(
        (a, b) =>
          DIFFICULTY_ORDER[difficultyForLab(a.lab)] - DIFFICULTY_ORDER[difficultyForLab(b.lab)] ||
          a.lab.chapter - b.lab.chapter ||
          (a.lab.mode === b.lab.mode ? 0 : a.lab.mode === 'guided' ? -1 : 1) ||
          (a.lab.order ?? Number.MAX_SAFE_INTEGER) - (b.lab.order ?? Number.MAX_SAFE_INTEGER) ||
          a.lab.id.localeCompare(b.lab.id),
      );
    for (const candidate of rest) {
      if (picked.size >= 3) break;
      const topic = topicForLab(candidate.lab);
      picked.set(candidate.lab.id, toRec(candidate, `Build mastery: ${topic.title}`));
    }
  }

  return {
    weeklyGoalLabs,
    solvesThisWeek,
    goalPercent,
    goalMet,
    weakestDomain: weakestDomainAxis
      ? {
          key: weakestDomainAxis.key,
          label: weakestDomainAxis.label,
          score: weakestDomainAxis.score,
        }
      : null,
    recommendations: [...picked.values()].slice(0, 3),
    proLockedRemaining,
  };
}

export function computeProcessingAnalytics(
  input: ProcessingAnalyticsInput,
): ProcessingAnalyticsResult {
  const nowMs = input.nowMs ?? Date.now();
  const uid = input.user?.id;
  const userSubmissions = uid ? input.submissions.filter((s) => s.uid === uid) : input.submissions;
  const efficiency = computeEfficiencyTelemetry(input.pairs, userSubmissions);
  const weeklyVelocity = computeWeeklyVelocity(input.pairs, uid, input.firstBloodMap, nowMs);
  const skillRadar = computeSkillRadar(input.pairs, uid, input.firstBloodMap);
  const studyPlan = computeAdaptiveStudyPlan(
    input.user,
    input.pairs,
    skillRadar,
    input.learningPaths,
    nowMs,
    input.lockedLabIds,
    input.proLockedLabIds,
  );

  return {
    efficiency,
    weeklyVelocity,
    skillRadar,
    studyPlan,
  };
}

function titleFromLabId(labId: string): string {
  return labId
    .replace(/^ch\d+-/i, '')
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export function buildLearningPathDetail(params: {
  path: LearningPathCatalogItem;
  visibleLabs: LabSpec[];
  progressByLab: Map<string, Progress>;
  certificate?: Certificate | null;
}): LearningPathDetail {
  const { path, visibleLabs, progressByLab, certificate } = params;
  const visibleMap = new Map(visibleLabs.map((l) => [l.id, l]));

  let liveSteps = 0;
  let upcomingSteps = 0;
  let solvedSteps = 0;
  let estimatedTotalMinutes = 0;
  let liveEstimatedMinutes = 0;
  let totalXp = 0;
  let earnedXp = 0;
  let nextLabId: string | null = null;
  let prevLiveLabId: string | null = null;

  const steps: LearningPathStep[] = path.labIds.map((labId, idx) => {
    const spec = visibleMap.get(labId);
    const availability: 'live' | 'upcoming' = spec ? 'live' : 'upcoming';
    const diff: Difficulty = spec ? difficultyForLab(spec) : path.difficulty;
    const topic = spec ? topicForLab(spec).title : 'Upcoming Module';
    const estimatedMinutes = ESTIMATED_MINUTES_BY_DIFFICULTY[diff];
    const xpValue = DIFFICULTY_POINTS[diff];
    const p = progressByLab.get(labId);

    const status: 'solved' | 'in_progress' | 'not_started' = p?.solvedAt
      ? 'solved'
      : p?.firstOpenAt
        ? 'in_progress'
        : 'not_started';

    const prerequisites = prevLiveLabId ? [prevLiveLabId] : [];
    estimatedTotalMinutes += estimatedMinutes;

    if (availability === 'live') {
      liveSteps += 1;
      liveEstimatedMinutes += estimatedMinutes;
      totalXp += xpValue;
      prevLiveLabId = labId;
      if (status === 'solved') {
        solvedSteps += 1;
        earnedXp += xpValue;
      } else if (!nextLabId) {
        nextLabId = labId;
      }
    } else {
      upcomingSteps += 1;
    }

    return {
      order: idx + 1,
      labId,
      title: spec?.title ?? titleFromLabId(labId),
      topic,
      difficulty: diff,
      availability,
      status,
      prerequisites,
      estimatedMinutes,
      xpValue,
      solvedAt: p?.solvedAt ?? null,
      activeMinutes: Math.floor(p?.activeMinutes ?? 0),
      wrongSubmits: p?.wrongSubmits ?? 0,
    };
  });

  const percent = liveSteps > 0 ? Math.round((solvedSteps / liveSteps) * 100) : 0;
  const completed = liveSteps > 0 && solvedSteps === liveSteps;

  return {
    id: path.id,
    title: path.title,
    subtitle: path.subtitle,
    difficulty: path.difficulty,
    totalSteps: steps.length,
    liveSteps,
    upcomingSteps,
    solvedSteps,
    percent,
    estimatedTotalMinutes,
    liveEstimatedMinutes,
    totalXp,
    earnedXp,
    completed,
    certificateEligible: completed,
    certificateId: certificate?.id ?? null,
    issuedAt: certificate?.issuedAt ?? null,
    nextLabId,
    steps,
  };
}

export function normalizeActivityFilter(raw: unknown): ActivityFilterType {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'solve' || s === 'launch' || s === 'login') return s;
  return 'all';
}

export function buildActivityTimeline(params: {
  uid: string;
  events: ActivityEvent[];
  visibleLabs: LabSpec[];
  type: ActivityFilterType;
  limit: number;
}): { type: ActivityFilterType; total: number; items: EnrichedActivityItem[] } {
  const { uid, events, visibleLabs, type, limit } = params;
  const labMap = new Map(visibleLabs.map((l) => [l.id, l]));

  const filtered = events
    .filter((ev) => ev.uid === uid && (type === 'all' || ev.type === type))
    .sort((a, b) => b.ts - a.ts);

  const items: EnrichedActivityItem[] = filtered.slice(0, limit).map((ev, idx) => {
    const lab = ev.labId ? labMap.get(ev.labId) : undefined;
    const diff = lab ? difficultyForLab(lab) : null;
    const topic = lab ? topicForLab(lab).title : null;
    const labTitle = lab?.title ?? ev.labId ?? null;
    const xpAwarded = ev.type === 'solve' && diff ? DIFFICULTY_POINTS[diff] : null;

    let summary = 'Activity recorded';
    if (ev.type === 'solve') {
      summary = labTitle ? `Solved ${labTitle}` : 'Solved security lab';
    } else if (ev.type === 'launch') {
      summary = labTitle ? `Launched lab container for ${labTitle}` : 'Launched security lab';
    } else if (ev.type === 'login') {
      const providerLabel = ev.provider ? ` via ${ev.provider}` : '';
      summary = `Signed in to Try2AT Academy${providerLabel}`;
    }

    return {
      id: `${ev.type}-${ev.ts}-${ev.labId ?? ev.provider ?? idx}`,
      type: ev.type,
      ts: ev.ts,
      isoTime: new Date(ev.ts).toISOString(),
      labId: ev.labId ?? null,
      labTitle,
      difficulty: diff,
      topic,
      provider: ev.provider ?? null,
      xpAwarded,
      summary,
    };
  });

  return {
    type,
    total: filtered.length,
    items,
  };
}
