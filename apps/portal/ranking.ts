import type { LabSpec } from '@try2at/lab-contract';
import type { ActivityEvent, SeasonRecord } from '../../core/schema.ts';
import type { ProgressEntry, Submission, User } from '../../core/store.ts';

export type Difficulty = 'apprentice' | 'practitioner' | 'expert';
export type LeaderboardWindow = 'all' | 'season' | '30d' | '7d';
export type LeagueName = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Master';
export type LeagueZone = 'promotion' | 'safe';

export const DIFFICULTY_POINTS: Record<Difficulty, number> = {
  apprentice: 100,
  practitioner: 250,
  expert: 500,
};

export const FIRST_BLOOD_BONUS = 75;
export const PRECISION_BONUS = 25;
export const SPEED_BONUS = 20;
export const SPEED_THRESHOLD_MINUTES = 15;

export const ELO_BASE = 1000;
export const ELO_MAX = 3200;
export const ELO_DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  apprentice: 35,
  practitioner: 80,
  expert: 160,
};
export const ELO_PRECISION_WEIGHT = 12;
export const ELO_SPEED_WEIGHT = 8;
export const ELO_FIRST_BLOOD_WEIGHT = 25;
export const ELO_STREAK_DAY_WEIGHT = 10;
export const ELO_STREAK_CAP_DAYS = 14;

export interface RankTier {
  name: string;
  minPoints: number;
  badge: string;
}

export const RANK_TIERS: RankTier[] = [
  { name: 'Spark', minPoints: 0, badge: 'Tier I' },
  { name: 'Blade', minPoints: 300, badge: 'Tier II' },
  { name: 'Specialist', minPoints: 900, badge: 'Tier III' },
  { name: 'Phantom', minPoints: 1800, badge: 'Tier IV' },
  { name: 'Master', minPoints: 3000, badge: 'Tier V' },
  { name: 'Legend', minPoints: 4500, badge: 'Tier VI' },
];

export interface EloTier {
  name: string;
  minElo: number;
}

export const ELO_TIERS: EloTier[] = [
  { name: 'Initiate', minElo: 1000 },
  { name: 'Operative', minElo: 1150 },
  { name: 'Specialist', minElo: 1400 },
  { name: 'Vanguard', minElo: 1700 },
  { name: 'Master', minElo: 2100 },
  { name: 'Grandmaster', minElo: 2600 },
];

export interface LeagueDef {
  name: LeagueName;
  tier: number;
  minPoints: number;
  color: string;
  accentBg: string;
  description: string;
}

export const LEAGUES: LeagueDef[] = [
  {
    name: 'Bronze',
    tier: 1,
    minPoints: 0,
    color: '#cd7f32',
    accentBg: 'rgba(205, 127, 50, 0.16)',
    description: 'Entry division for newly ranked researchers.',
  },
  {
    name: 'Silver',
    tier: 2,
    minPoints: 400,
    color: '#cbd5e1',
    accentBg: 'rgba(203, 213, 225, 0.16)',
    description: 'Consistent exploiters mastering OWASP fundamentals.',
  },
  {
    name: 'Gold',
    tier: 3,
    minPoints: 1000,
    color: '#fbbf24',
    accentBg: 'rgba(251, 191, 36, 0.16)',
    description: 'Proven practitioners tackling multi-step attack chains.',
  },
  {
    name: 'Platinum',
    tier: 4,
    minPoints: 2000,
    color: '#38bdf8',
    accentBg: 'rgba(56, 189, 248, 0.16)',
    description: 'Elite operators excelling across diverse vulnerability classes.',
  },
  {
    name: 'Diamond',
    tier: 5,
    minPoints: 3200,
    color: '#a78bfa',
    accentBg: 'rgba(167, 139, 250, 0.18)',
    description: 'Top-tier security researchers conquering expert capstones.',
  },
  {
    name: 'Master',
    tier: 6,
    minPoints: 4800,
    color: '#5eead4',
    accentBg: 'rgba(94, 234, 212, 0.18)',
    description: 'Apex Hall of Fame offensive and defensive specialists.',
  },
];

export interface SeasonDefinition {
  id: string;
  number: number;
  name: string;
  shortName: string;
  theme: string;
  status: 'active' | 'archived';
  startsAt: number;
  endsAt: number;
  highlights?: string;
}

export interface SeasonMeta extends SeasonDefinition {
  remainingMs: number;
  remainingDays: number;
  progressPercent: number;
  participantCount?: number;
  totalSolves?: number;
}

const QUARTERLY_THEMES: readonly string[] = [
  'Zero-Trust Frontier',
  'Cloud & API Vanguard',
  'Offensive Core Mastery',
  'AI & Adversarial Defense',
];

function quarterBoundsUtc(year: number, quarter: number): { startsAt: number; endsAt: number } {
  const startMonth = (quarter - 1) * 3;
  const startsAt = Date.UTC(year, startMonth, 1, 0, 0, 0, 0);
  const endsAt = Date.UTC(year, startMonth + 3, 1, 0, 0, 0, 0) - 1;
  return { startsAt, endsAt };
}

/**
 * Generate a rolling quarterly active season + previous archived season based on calendar UTC year/quarter.
 * Anchored so 2026 Q4 = Season 1 (`season-1-2026-q4`), 2027 Q1 = Season 2 (`season-2-2027-q1`), etc.
 */
export function buildRollingQuarterlySeasons(nowMs = Date.now()): SeasonDefinition[] {
  const d = new Date(nowMs);
  const year = d.getUTCFullYear();
  const quarter = Math.floor(d.getUTCMonth() / 3) + 1; // 1..4
  const seasonNum = Math.max(1, (year - 2026) * 4 + quarter - 3);
  const currentBounds = quarterBoundsUtc(year, quarter);
  const currentTheme =
    seasonNum === 1
      ? 'Zero-Trust Frontier'
      : QUARTERLY_THEMES[(seasonNum - 1) % QUARTERLY_THEMES.length];

  const prevQuarter = quarter === 1 ? 4 : quarter - 1;
  const prevYear = quarter === 1 ? year - 1 : year;
  const prevNum = Math.max(0, seasonNum - 1);
  const prevBounds = quarterBoundsUtc(prevYear, prevQuarter);
  const prevTheme =
    prevNum === 0
      ? 'Foundation Beta'
      : prevNum === 1
        ? 'Zero-Trust Frontier'
        : QUARTERLY_THEMES[(prevNum - 1) % QUARTERLY_THEMES.length];

  return [
    {
      id: `season-${seasonNum}-${year}-q${quarter}`,
      number: seasonNum,
      name: `Season ${seasonNum} — ${year} Q${quarter}: ${currentTheme}`,
      shortName: `Season ${seasonNum}`,
      theme: currentTheme,
      status: 'active',
      startsAt: currentBounds.startsAt,
      endsAt: currentBounds.endsAt,
      highlights:
        'Live competitive leagues, First Blood bounties (+75 XP), precision & speed bonuses across verified OWASP & API security labs.',
    },
    {
      id: `season-${prevNum}-${prevYear}-q${prevQuarter}`,
      number: prevNum,
      name: `Season ${prevNum} — ${prevYear} Q${prevQuarter}: ${prevTheme}`,
      shortName: `Season ${prevNum}`,
      theme: prevTheme,
      status: 'archived',
      startsAt: prevBounds.startsAt,
      endsAt: prevBounds.endsAt,
      highlights:
        prevNum === 0
          ? 'Founding cohort OWASP Core & Authentication Beta.'
          : 'Completed quarterly competitive season archive.',
    },
  ];
}

export function seasonDefinitionToRecord(def: SeasonDefinition): SeasonRecord {
  return {
    id: def.id,
    title: def.name,
    startsAt: def.startsAt,
    endsAt: def.endsAt,
    active: def.status === 'active',
    number: def.number,
    shortName: def.shortName,
    theme: def.theme,
    ...(def.highlights ? { highlights: def.highlights } : {}),
  };
}

export function seasonRecordToDefinition(
  rec: SeasonRecord,
  fallbackNumber: number,
  nowMs = Date.now(),
): SeasonDefinition {
  const num = typeof rec.number === 'number' ? rec.number : fallbackNumber;
  const isActive = rec.active && rec.endsAt >= nowMs;
  return {
    id: rec.id,
    number: num,
    name: rec.title,
    shortName: rec.shortName ?? `Season ${num}`,
    theme: rec.theme ?? rec.title,
    status: isActive ? 'active' : 'archived',
    startsAt: rec.startsAt,
    endsAt: rec.endsAt,
    ...(rec.highlights ? { highlights: rec.highlights } : {}),
  };
}

/**
 * Convert persisted `SeasonRecord` documents from `PortalStore` into `SeasonDefinition[]`,
 * falling back to dynamic rolling quarterly seasons when the collection is empty.
 */
export function resolveSeasons(
  stored: ReadonlyArray<SeasonRecord>,
  nowMs = Date.now(),
): SeasonDefinition[] {
  if (!stored || stored.length === 0) {
    return buildRollingQuarterlySeasons(nowMs);
  }
  const sorted = [...stored].sort((a, b) => b.startsAt - a.startsAt);
  return sorted.map((rec, idx) =>
    seasonRecordToDefinition(rec, Math.max(0, sorted.length - 1 - idx), nowMs),
  );
}

/** Default dynamic rolling seasons snapshot (exported for backwards compatibility). */
export const SEASONS: SeasonDefinition[] = buildRollingQuarterlySeasons();

/** Same slugs and titles as the study guides in `apps/web/lib/topics.ts`. */
const TOPIC_TITLES: Record<string, string> = {
  'access-control': 'Access control',
  'sql-injection': 'SQL injection',
  xss: 'Cross-site scripting (XSS)',
  csrf: 'Cross-site request forgery (CSRF)',
  clickjacking: 'Clickjacking',
  'dom-based': 'DOM-based vulnerabilities',
  cors: 'Cross-origin resource sharing (CORS)',
  authentication: 'Authentication & sessions',
  jwt: 'JWT & signed tokens',
  oauth: 'OAuth 2.0 & OIDC',
  'business-logic': 'Business logic vulnerabilities',
  'race-conditions': 'Race conditions',
  ssrf: 'Server-side request forgery (SSRF)',
  ssti: 'Server-side template injection (SSTI)',
  'os-command-injection': 'OS command injection',
  xxe: 'XML external entity (XXE)',
  'path-traversal': 'Path traversal',
  'file-upload': 'File upload vulnerabilities',
  'insecure-deserialization': 'Insecure deserialization',
  'nosql-injection': 'NoSQL injection',
  graphql: 'GraphQL API security',
  'api-testing': 'REST API security',
  'request-smuggling': 'HTTP request smuggling',
  'host-header': 'HTTP Host header attacks',
  'web-cache': 'Web cache poisoning & deception',
  'prototype-pollution': 'Prototype pollution',
  websockets: 'WebSockets security',
  'information-disclosure': 'Information disclosure',
  cryptography: 'Cryptography & secrets hygiene',
  'llm-security': 'Web LLM & AI agent attacks',
  'mcp-security': 'MCP server vulnerabilities',
};

/** Other names used by lab manifests and tags. */
const TOPIC_ALIASES: Record<string, string> = {
  'web-cache-poisoning': 'web-cache',
  idor: 'access-control',
  bola: 'access-control',
  'mass-assignment': 'access-control',
  'info-disclosure': 'information-disclosure',
  session: 'authentication',
  mfa: 'authentication',
  'race-condition': 'race-conditions',
  sqli: 'sql-injection',
  nosqli: 'nosql-injection',
  llm: 'llm-security',
  mcp: 'mcp-security',
};

const EXPERT_LAB_IDS = new Set([
  'ch02-jwt-weak-secret',
  'ch02-race-coupon',
  'ch03-sqli-union',
  'ch06-llm-agency',
  'ch06-mcp-authz',
]);

const APPRENTICE_LAB_IDS = new Set([
  'ch01-orders-idor',
  'ch01-price-trust',
  'ch01-info-errors',
  'ch02-mfa-bypass',
  'ch02-jwt-unverified',
  'ch03-file-viewer',
  'ch03-filter-scope',
  'ch03-sqli-filter',
  'ch03-sqli-login',
  'ch03-nosql-auth',
  'ch04-xss-reflected',
  'ch04-xss-stored',
  'ch04-xss-dom',
  'ch04-csrf-basic',
  'ch04-cors-reflect',
  'ch05-path-simple',
  'ch05-upload-mime',
  'ch05-graphql-private',
  'ch05-api-docs',
]);

export function difficultyForLab(
  spec: Pick<LabSpec, 'id' | 'mode' | 'tags'> & { difficulty?: LabSpec['difficulty'] },
): Difficulty {
  if (
    spec.difficulty === 'apprentice' ||
    spec.difficulty === 'practitioner' ||
    spec.difficulty === 'expert'
  ) {
    return spec.difficulty;
  }
  if (spec.mode === 'capstone' || EXPERT_LAB_IDS.has(spec.id)) return 'expert';
  if (APPRENTICE_LAB_IDS.has(spec.id)) return 'apprentice';
  if (spec.tags.includes('expert')) return 'expert';
  if (spec.tags.includes('apprentice')) return 'apprentice';
  return 'practitioner';
}

export function topicForLab(spec: Pick<LabSpec, 'id' | 'tags'> & { topic?: LabSpec['topic'] }): {
  slug: string;
  title: string;
} {
  // The manifest names its topic; tags only help the few labs that do not.
  for (const name of [spec.topic, ...spec.tags]) {
    const key = name?.toLowerCase() ?? '';
    const slug = TOPIC_ALIASES[key] ?? key;
    const title = TOPIC_TITLES[slug];
    if (title) return { slug, title };
  }
  return { slug: 'access-control', title: TOPIC_TITLES['access-control']! };
}

export function tierForPoints(points: number): {
  current: RankTier;
  next: RankTier | null;
  pointsToNext: number;
} {
  let current = RANK_TIERS[0];
  let next: RankTier | null = null;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (points >= RANK_TIERS[i].minPoints) {
      current = RANK_TIERS[i];
      next = RANK_TIERS[i + 1] ?? null;
    }
  }
  return {
    current,
    next,
    pointsToNext: next ? Math.max(0, next.minPoints - points) : 0,
  };
}

export function eloTierForRating(elo: number): EloTier {
  let current = ELO_TIERS[0];
  for (const tier of ELO_TIERS) {
    if (elo >= tier.minElo) current = tier;
  }
  return current;
}

export function leagueForPoints(points: number): {
  current: LeagueDef;
  next: LeagueDef | null;
  pointsToNext: number;
  progressPercent: number;
} {
  let current = LEAGUES[0];
  let next: LeagueDef | null = null;
  for (let i = 0; i < LEAGUES.length; i++) {
    if (points >= LEAGUES[i].minPoints) {
      current = LEAGUES[i];
      next = LEAGUES[i + 1] ?? null;
    }
  }
  if (!next) {
    return { current, next: null, pointsToNext: 0, progressPercent: 100 };
  }
  const span = Math.max(1, next.minPoints - current.minPoints);
  const gained = Math.max(0, points - current.minPoints);
  return {
    current,
    next,
    pointsToNext: Math.max(0, next.minPoints - points),
    progressPercent: Math.min(100, Math.round((gained / span) * 100)),
  };
}

export function normalizeLeagueParam(raw: unknown): LeagueName | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  const found = LEAGUES.find((l) => l.name.toLowerCase() === trimmed);
  return found ? found.name : null;
}

export function normalizeWindowParam(raw: unknown): LeaderboardWindow {
  if (raw === '7d' || raw === '30d' || raw === 'season' || raw === 'all') return raw;
  return 'all';
}

export function isUserRanked(
  user: Pick<User, 'disabled' | 'showOnLeaderboard' | 'leaderboardOptIn'> & { role?: User['role'] },
): boolean {
  if (user.disabled) return false;
  if (user.role === 'staff') return false;
  if (user.leaderboardOptIn === false) return false;
  if (user.showOnLeaderboard === false) return false;
  return user.showOnLeaderboard === true || user.leaderboardOptIn === true;
}

export function buildSeasonMeta(def: SeasonDefinition, nowMs = Date.now()): SeasonMeta {
  const remainingMs = def.status === 'active' ? Math.max(0, def.endsAt - nowMs) : 0;
  const remainingDays = remainingMs > 0 ? Math.ceil(remainingMs / 86_400_000) : 0;
  const totalSpan = Math.max(1, def.endsAt - def.startsAt);
  const progressPercent =
    def.status === 'archived'
      ? 100
      : Math.min(100, Math.max(0, Math.round(((nowMs - def.startsAt) / totalSpan) * 100)));
  return {
    ...def,
    remainingMs,
    remainingDays,
    progressPercent,
  };
}

export function activeSeasonMeta(
  nowMs = Date.now(),
  seasons?: ReadonlyArray<SeasonDefinition>,
): SeasonMeta {
  const pool = seasons && seasons.length > 0 ? seasons : buildRollingQuarterlySeasons(nowMs);
  const active = pool.find((s) => s.status === 'active') ?? pool[0];
  return buildSeasonMeta(active, nowMs);
}

export function dayKeyUtc(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

/**
 * Single source of truth for per-day activity counts used by heatmap & streak calculations
 * across /api/me/analytics, /api/leaderboard, /api/public/users/:handle, and /api/me/missions.
 */
export function buildActivityDayCounts(params: {
  progressEntries: ReadonlyArray<{ labId: string; progress: { solvedAt?: number } }>;
  visibleLabIds: ReadonlySet<string>;
  submissions?: ReadonlyArray<{ uid?: string; ts: number }>;
  events?: ReadonlyArray<{ uid: string; type: string; ts: number }>;
  uid?: string;
}): Map<string, number> {
  const dayCounts = new Map<string, number>();
  for (const entry of params.progressEntries) {
    if (!params.visibleLabIds.has(entry.labId)) continue;
    if (entry.progress.solvedAt) {
      const dk = dayKeyUtc(entry.progress.solvedAt);
      dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 2);
    }
  }
  if (params.submissions) {
    for (const sub of params.submissions) {
      if (params.uid && sub.uid && sub.uid !== params.uid) continue;
      const dk = dayKeyUtc(sub.ts);
      dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
    }
  }
  if (params.events) {
    for (const ev of params.events) {
      if (params.uid && ev.uid !== params.uid) continue;
      if (ev.type === 'launch' || ev.type === 'solve') {
        const dk = dayKeyUtc(ev.ts);
        dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
      }
    }
  }
  return dayCounts;
}

export function computeStreaks(dayCounts: Map<string, number>, nowMs = Date.now()) {
  const activeDays = [...dayCounts.entries()]
    .filter(([, count]) => count > 0)
    .map(([day]) => day)
    .sort();
  if (activeDays.length === 0) return { currentStreak: 0, longestStreak: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < activeDays.length; i++) {
    const prev = Date.parse(`${activeDays[i - 1]}T00:00:00Z`);
    const cur = Date.parse(`${activeDays[i]}T00:00:00Z`);
    if (cur - prev === 86_400_000) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const today = dayKeyUtc(nowMs);
  const yesterday = dayKeyUtc(nowMs - 86_400_000);
  let current = 0;
  let cursor = dayCounts.has(today) ? today : dayCounts.has(yesterday) ? yesterday : '';
  while (cursor && (dayCounts.get(cursor) ?? 0) > 0) {
    current++;
    cursor = dayKeyUtc(Date.parse(`${cursor}T00:00:00Z`) - 86_400_000);
  }
  return { currentStreak: current, longestStreak: longest };
}

export interface SolveScoreBreakdown {
  basePoints: number;
  firstBloodBonus: number;
  precisionBonus: number;
  speedBonus: number;
  totalPoints: number;
  isFirstBlood: boolean;
  isCleanSolve: boolean;
  isFastSolve: boolean;
}

export function scoreSolve(params: {
  difficulty: Difficulty;
  wrongSubmits: number;
  activeMinutes: number;
  isFirstBlood: boolean;
  earlyL2Unlocked?: boolean;
}): SolveScoreBreakdown {
  const rawBasePoints = DIFFICULTY_POINTS[params.difficulty];
  const basePoints = params.earlyL2Unlocked ? Math.round(rawBasePoints * 0.8) : rawBasePoints;
  const firstBloodBonus = params.isFirstBlood ? FIRST_BLOOD_BONUS : 0;
  const isCleanSolve = params.wrongSubmits === 0;
  const precisionBonus = isCleanSolve ? PRECISION_BONUS : 0;
  const isFastSolve = params.activeMinutes <= SPEED_THRESHOLD_MINUTES;
  const speedBonus = isFastSolve ? SPEED_BONUS : 0;
  return {
    basePoints,
    firstBloodBonus,
    precisionBonus,
    speedBonus,
    totalPoints: basePoints + firstBloodBonus + precisionBonus + speedBonus,
    isFirstBlood: params.isFirstBlood,
    isCleanSolve,
    isFastSolve,
  };
}

export function computeEloRating(params: {
  apprenticeSolved: number;
  practitionerSolved: number;
  expertSolved: number;
  cleanSolves: number;
  fastSolves: number;
  firstBloods: number;
  streak: number;
}): { rating: number; tier: string } {
  const raw =
    ELO_BASE +
    params.apprenticeSolved * ELO_DIFFICULTY_WEIGHT.apprentice +
    params.practitionerSolved * ELO_DIFFICULTY_WEIGHT.practitioner +
    params.expertSolved * ELO_DIFFICULTY_WEIGHT.expert +
    params.cleanSolves * ELO_PRECISION_WEIGHT +
    params.fastSolves * ELO_SPEED_WEIGHT +
    params.firstBloods * ELO_FIRST_BLOOD_WEIGHT +
    Math.min(params.streak, ELO_STREAK_CAP_DAYS) * ELO_STREAK_DAY_WEIGHT;
  const rating = Math.min(ELO_MAX, Math.max(ELO_BASE, Math.round(raw)));
  return { rating, tier: eloTierForRating(rating).name };
}

export interface FirstBloodAchievement {
  labId: string;
  labTitle: string;
  difficulty: Difficulty;
  topicSlug: string;
  topicTitle: string;
  uid: string;
  name: string;
  handle: string | null;
  country: string | null;
  solvedAt: number;
  bonusXp: number;
}

/**
 * Determines the unique First Blood solver per live lab (earliest solvedAt; deterministic tie-break by uid).
 * Respects user ranking privacy so disabled/opted-out accounts are never exposed in public First Blood feeds.
 */
export function computeFirstBloodMap(
  users: User[],
  allProgress: ProgressEntry[],
  visibleLabs: Array<
    Pick<LabSpec, 'id' | 'title' | 'mode' | 'tags'> & { difficulty?: LabSpec['difficulty'] }
  >,
): Map<string, FirstBloodAchievement> {
  const rankedUsers = new Map<string, User>();
  for (const u of users) {
    if (isUserRanked(u)) rankedUsers.set(u.id, u);
  }
  const labMap = new Map(visibleLabs.map((l) => [l.id, l]));
  const winners = new Map<string, FirstBloodAchievement>();

  for (const entry of allProgress) {
    const solvedAt = entry.progress.solvedAt;
    if (!solvedAt) continue;
    const user = rankedUsers.get(entry.uid);
    if (!user) continue;
    const spec = labMap.get(entry.labId);
    if (!spec) continue;

    const existing = winners.get(entry.labId);
    if (
      !existing ||
      solvedAt < existing.solvedAt ||
      (solvedAt === existing.solvedAt && entry.uid.localeCompare(existing.uid) < 0)
    ) {
      const topic = topicForLab(spec);
      winners.set(entry.labId, {
        labId: spec.id,
        labTitle: spec.title,
        difficulty: difficultyForLab(spec),
        topicSlug: topic.slug,
        topicTitle: topic.title,
        uid: user.id,
        name: user.name,
        handle: user.handle ?? null,
        country: user.country ?? null,
        solvedAt,
        bonusXp: FIRST_BLOOD_BONUS,
      });
    }
  }

  return winners;
}

export interface RankedLearner {
  rank: number;
  uid: string;
  name: string;
  handle: string | null;
  country: string | null;
  points: number;
  basePoints: number;
  bonusPoints: number;
  firstBloodBonus: number;
  precisionBonus: number;
  speedBonus: number;
  missionBonusXp: number;
  firstBloods: number;
  cleanSolves: number;
  fastSolves: number;
  solvedCount: number;
  apprenticeSolved: number;
  practitionerSolved: number;
  expertSolved: number;
  streak: number;
  eloRating: number;
  eloTier: string;
  league: LeagueName;
  leagueColor: string;
  leagueRank: number;
  leagueSize: number;
  zone: LeagueZone;
  nextLeague: LeagueName | null;
  nextLeaguePoints: number | null;
  pointsToNextLeague: number;
  leagueProgressPercent: number;
  rankTier: string;
  tierBadge: string;
  lastSolvedAt: number | null;
  isMe: boolean;
}

export interface LeagueSummaryItem {
  name: LeagueName;
  tier: number;
  minPoints: number;
  color: string;
  accentBg: string;
  count: number;
  promotionCutoffRank: number;
}

export interface TopicOption {
  slug: string;
  title: string;
  labCount: number;
}

export interface LeaderboardComputeInput {
  users: User[];
  allProgress: ProgressEntry[];
  visibleLabs: Array<
    Pick<LabSpec, 'id' | 'title' | 'mode' | 'tags'> & { difficulty?: LabSpec['difficulty'] }
  >;
  meUid?: string | null;
  window?: LeaderboardWindow;
  topic?: string;
  league?: LeagueName | null;
  q?: string;
  page?: number;
  limit?: number;
  nowMs?: number;
  missionBonusXpByUser?: ReadonlyMap<string, number> | Record<string, number>;
  allEvents?: ActivityEvent[];
  allSubmissions?: Submission[];
  seasons?: ReadonlyArray<SeasonDefinition>;
}

export interface LeaderboardComputeResult {
  window: LeaderboardWindow;
  topic: string | null;
  league: LeagueName | null;
  q: string | null;
  items: RankedLearner[];
  entries: RankedLearner[];
  top3: RankedLearner[];
  total: number;
  totalRanked: number;
  page: number;
  limit: number;
  totalPages: number;
  season: SeasonMeta;
  myEntry: RankedLearner | null;
  me: RankedLearner | null;
  aroundMe: RankedLearner[];
  leagueSummary: LeagueSummaryItem[];
  availableTopics: TopicOption[];
}

export function computeLeaderboard(input: LeaderboardComputeInput): LeaderboardComputeResult {
  const nowMs = input.nowMs ?? Date.now();
  const windowMode: LeaderboardWindow = input.window ?? 'all';
  const topicFilter = (input.topic ?? '').trim().toLowerCase();
  const leagueFilter = input.league ?? null;
  const searchQuery = (input.q ?? '').trim();
  const searchLower = searchQuery.toLowerCase();
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 25)));
  const requestedPage = Math.max(1, Math.floor(input.page ?? 1));

  const season = activeSeasonMeta(nowMs, input.seasons);
  const labMap = new Map(input.visibleLabs.map((l) => [l.id, l]));

  // Available topics from all live visible labs
  const topicCounts = new Map<string, TopicOption>();
  for (const lab of input.visibleLabs) {
    const t = topicForLab(lab);
    const existing = topicCounts.get(t.slug);
    if (existing) existing.labCount += 1;
    else topicCounts.set(t.slug, { slug: t.slug, title: t.title, labCount: 1 });
  }
  const availableTopics = [...topicCounts.values()].sort((a, b) => a.title.localeCompare(b.title));

  // First blood winners are global across all ranked solves of each lab
  const firstBloodMap = computeFirstBloodMap(input.users, input.allProgress, input.visibleLabs);

  // Determine window predicate
  const inWindow = (solvedAt: number): boolean => {
    if (windowMode === 'all') return true;
    if (windowMode === '7d') return solvedAt >= nowMs - 7 * 86_400_000;
    if (windowMode === '30d') return solvedAt >= nowMs - 30 * 86_400_000;
    return solvedAt >= season.startsAt && solvedAt <= season.endsAt;
  };

  interface UserAgg {
    points: number;
    basePoints: number;
    firstBloodBonus: number;
    precisionBonus: number;
    speedBonus: number;
    firstBloods: number;
    cleanSolves: number;
    fastSolves: number;
    solvedCount: number;
    apprenticeSolved: number;
    practitionerSolved: number;
    expertSolved: number;
    lastSolvedAt: number;
    dayCounts: Map<string, number>;
  }

  const byUser = new Map<string, UserAgg>();

  for (const entry of input.allProgress) {
    const solvedAt = entry.progress.solvedAt;
    if (!solvedAt || !inWindow(solvedAt)) continue;
    const spec = labMap.get(entry.labId);
    if (!spec) continue;
    if (topicFilter && topicForLab(spec).slug !== topicFilter) continue;

    const diff = difficultyForLab(spec);
    const fbWinner = firstBloodMap.get(entry.labId);
    const isFirstBlood = fbWinner?.uid === entry.uid;
    const scored = scoreSolve({
      difficulty: diff,
      wrongSubmits: entry.progress.wrongSubmits ?? 0,
      activeMinutes: entry.progress.activeMinutes ?? 0,
      isFirstBlood,
      earlyL2Unlocked: Boolean(entry.progress.earlyL2Unlocked),
    });

    let agg = byUser.get(entry.uid);
    if (!agg) {
      agg = {
        points: 0,
        basePoints: 0,
        firstBloodBonus: 0,
        precisionBonus: 0,
        speedBonus: 0,
        firstBloods: 0,
        cleanSolves: 0,
        fastSolves: 0,
        solvedCount: 0,
        apprenticeSolved: 0,
        practitionerSolved: 0,
        expertSolved: 0,
        lastSolvedAt: 0,
        dayCounts: new Map(),
      };
      byUser.set(entry.uid, agg);
    }

    agg.points += scored.totalPoints;
    agg.basePoints += scored.basePoints;
    agg.firstBloodBonus += scored.firstBloodBonus;
    agg.precisionBonus += scored.precisionBonus;
    agg.speedBonus += scored.speedBonus;
    if (scored.isFirstBlood) agg.firstBloods += 1;
    if (scored.isCleanSolve) agg.cleanSolves += 1;
    if (scored.isFastSolve) agg.fastSolves += 1;
    agg.solvedCount += 1;
    if (diff === 'apprentice') agg.apprenticeSolved += 1;
    else if (diff === 'practitioner') agg.practitionerSolved += 1;
    else agg.expertSolved += 1;
    if (solvedAt > agg.lastSolvedAt) agg.lastSolvedAt = solvedAt;
    const dk = dayKeyUtc(solvedAt);
    agg.dayCounts.set(dk, (agg.dayCounts.get(dk) ?? 0) + 1);
  }

  const getMissionBonusXp = (uid: string): number => {
    if (windowMode !== 'all' || topicFilter) return 0;
    const src = input.missionBonusXpByUser;
    if (!src) return 0;
    const raw = src instanceof Map ? src.get(uid) : (src as Record<string, number>)[uid];
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  };

  // Pre-group optional events & submissions by uid for unified streak calculation in overall view
  const eventsByUser = new Map<string, Array<{ uid: string; type: string; ts: number }>>();
  if (windowMode === 'all' && !topicFilter && input.allEvents) {
    for (const ev of input.allEvents) {
      if (ev.type !== 'launch' && ev.type !== 'solve') continue;
      let list = eventsByUser.get(ev.uid);
      if (!list) {
        list = [];
        eventsByUser.set(ev.uid, list);
      }
      list.push(ev);
    }
  }
  const subsByUser = new Map<string, Array<{ uid: string; ts: number }>>();
  if (windowMode === 'all' && !topicFilter && input.allSubmissions) {
    for (const sub of input.allSubmissions) {
      let list = subsByUser.get(sub.uid);
      if (!list) {
        list = [];
        subsByUser.set(sub.uid, list);
      }
      list.push(sub);
    }
  }
  const progressByUser = new Map<string, ProgressEntry[]>();
  const visibleIds = new Set(input.visibleLabs.map((l) => l.id));
  if (windowMode === 'all' && !topicFilter) {
    for (const entry of input.allProgress) {
      let list = progressByUser.get(entry.uid);
      if (!list) {
        list = [];
        progressByUser.set(entry.uid, list);
      }
      list.push(entry);
    }
  }

  const rankedRaw = input.users
    .filter((u) => isUserRanked(u))
    .map((u) => {
      const agg = byUser.get(u.id);
      const missionBonusXp = getMissionBonusXp(u.id);
      const basePoints = agg?.basePoints ?? 0;
      const firstBloodBonus = agg?.firstBloodBonus ?? 0;
      const precisionBonus = agg?.precisionBonus ?? 0;
      const speedBonus = agg?.speedBonus ?? 0;
      const bonusPoints = firstBloodBonus + precisionBonus + speedBonus + missionBonusXp;
      const points = (agg?.points ?? 0) + missionBonusXp;
      const firstBloods = agg?.firstBloods ?? 0;
      const cleanSolves = agg?.cleanSolves ?? 0;
      const fastSolves = agg?.fastSolves ?? 0;
      const solvedCount = agg?.solvedCount ?? 0;
      const apprenticeSolved = agg?.apprenticeSolved ?? 0;
      const practitionerSolved = agg?.practitionerSolved ?? 0;
      const expertSolved = agg?.expertSolved ?? 0;
      const dayCounts =
        windowMode === 'all' && !topicFilter
          ? buildActivityDayCounts({
              progressEntries: progressByUser.get(u.id) ?? [],
              visibleLabIds: visibleIds,
              submissions: subsByUser.get(u.id),
              events: eventsByUser.get(u.id),
              uid: u.id,
            })
          : (agg?.dayCounts ?? new Map());
      const { currentStreak } = computeStreaks(dayCounts, nowMs);
      const { rating: eloRating, tier: eloTier } = computeEloRating({
        apprenticeSolved,
        practitionerSolved,
        expertSolved,
        cleanSolves,
        fastSolves,
        firstBloods,
        streak: currentStreak,
      });
      const { current: tier } = tierForPoints(points);
      const leagueInfo = leagueForPoints(points);

      return {
        uid: u.id,
        name: u.name,
        handle: u.handle ?? null,
        country: u.country ?? null,
        points,
        basePoints,
        bonusPoints,
        firstBloodBonus,
        precisionBonus,
        speedBonus,
        missionBonusXp,
        firstBloods,
        cleanSolves,
        fastSolves,
        solvedCount,
        apprenticeSolved,
        practitionerSolved,
        expertSolved,
        streak: currentStreak,
        eloRating,
        eloTier,
        league: leagueInfo.current.name,
        leagueColor: leagueInfo.current.color,
        nextLeague: leagueInfo.next?.name ?? null,
        nextLeaguePoints: leagueInfo.next?.minPoints ?? null,
        pointsToNextLeague: leagueInfo.pointsToNext,
        leagueProgressPercent: leagueInfo.progressPercent,
        rankTier: tier.name,
        tierBadge: tier.badge,
        lastSolvedAt: agg?.lastSolvedAt || null,
        isMe: !!input.meUid && u.id === input.meUid,
      };
    })
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.eloRating - a.eloRating ||
        b.solvedCount - a.solvedCount ||
        (a.lastSolvedAt ?? Infinity) - (b.lastSolvedAt ?? Infinity) ||
        a.name.localeCompare(b.name),
    );

  // Assign global rank + per-league rank & Promotion Zone (top 20% of each league below Master)
  const leagueBuckets = new Map<LeagueName, number[]>();
  for (const def of LEAGUES) leagueBuckets.set(def.name, []);
  rankedRaw.forEach((row, idx) => {
    leagueBuckets.get(row.league)!.push(idx);
  });

  const ranked: RankedLearner[] = rankedRaw.map((row, idx) => {
    const bucket = leagueBuckets.get(row.league)!;
    const posInLeague = bucket.indexOf(idx) + 1;
    const leagueSize = bucket.length;
    const promoCutoff = Math.max(1, Math.ceil(leagueSize * 0.2));
    const zone: LeagueZone =
      row.league !== 'Master' && row.points > 0 && posInLeague <= promoCutoff
        ? 'promotion'
        : 'safe';
    return {
      rank: idx + 1,
      ...row,
      leagueRank: posInLeague,
      leagueSize,
      zone,
    };
  });

  const leagueSummary: LeagueSummaryItem[] = LEAGUES.map((def) => {
    const count = leagueBuckets.get(def.name)?.length ?? 0;
    return {
      name: def.name,
      tier: def.tier,
      minPoints: def.minPoints,
      color: def.color,
      accentBg: def.accentBg,
      count,
      promotionCutoffRank: count > 0 ? Math.max(1, Math.ceil(count * 0.2)) : 0,
    };
  });

  const myIndex = input.meUid ? ranked.findIndex((x) => x.uid === input.meUid) : -1;
  const myEntry = myIndex >= 0 ? ranked[myIndex] : null;
  const aroundMe =
    myIndex >= 0
      ? ranked.slice(Math.max(0, myIndex - 2), Math.min(ranked.length, myIndex + 3))
      : [];

  // Apply league and search filters while keeping canonical global ranks
  let filtered = ranked;
  if (leagueFilter) {
    filtered = filtered.filter((r) => r.league === leagueFilter);
  }
  if (searchLower) {
    filtered = filtered.filter(
      (r) =>
        r.name.toLowerCase().includes(searchLower) ||
        (r.handle && r.handle.toLowerCase().includes(searchLower)) ||
        (r.country && r.country.toLowerCase().includes(searchLower)),
    );
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * limit;
  const items = filtered.slice(offset, offset + limit);

  return {
    window: windowMode,
    topic: topicFilter || null,
    league: leagueFilter,
    q: searchQuery || null,
    items,
    entries: items,
    top3: ranked.slice(0, 3),
    total,
    totalRanked: ranked.length,
    page,
    limit,
    totalPages,
    season,
    myEntry,
    me: myEntry,
    aroundMe,
    leagueSummary,
    availableTopics,
  };
}
