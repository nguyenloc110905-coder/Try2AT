import { Router, type RequestHandler } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { emptyProgress } from '../../../core/hints.ts';
import type { Certificate, PortalStore, TopicProgressData } from '../../../core/store.ts';
import {
  buildActivityTimeline,
  buildLearningPathDetail,
  computeProcessingAnalytics,
  normalizeActivityFilter,
} from '../analytics.ts';
import type { Config } from '../config.ts';
import { requirePlan } from '../entitlements.ts';
import { maskCertificateLabId } from '../exams.ts';
import { HttpError, type Authed, parse, wrap } from '../http.ts';
import { labRequiresPro, type LabsService } from '../labs-service.ts';
import { MissionsService } from '../missions.ts';
import { computeCertificateSignature, generateCertificatePdf } from '../pdf-cert.ts';
import {
  DIFFICULTY_POINTS,
  LEAGUES,
  RANK_TIERS,
  SEASONS,
  activeSeasonMeta,
  buildActivityDayCounts,
  buildRollingQuarterlySeasons,
  buildSeasonMeta,
  computeEloRating,
  computeFirstBloodMap,
  computeLeaderboard,
  computeStreaks,
  dayKeyUtc,
  difficultyForLab,
  isUserRanked,
  leagueForPoints,
  normalizeLeagueParam,
  normalizeWindowParam,
  resolveSeasons,
  scoreSolve,
  seasonDefinitionToRecord,
  tierForPoints,
  topicForLab,
  type Difficulty,
  type RankTier,
  type SeasonDefinition,
} from '../ranking.ts';

export {
  DIFFICULTY_POINTS,
  LEAGUES,
  RANK_TIERS,
  SEASONS,
  difficultyForLab,
  tierForPoints,
  topicForLab,
  type Difficulty,
  type RankTier,
};

export interface LearningPathDef {
  id: string;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  labIds: string[];
}

export const LEARNING_PATHS: LearningPathDef[] = [
  {
    id: 'owasp-core',
    title: 'OWASP Web Security Core',
    subtitle:
      'Master broken access control, IDOR, diagnostic error disclosure, and administrative authorization flaws.',
    difficulty: 'apprentice',
    labIds: ['ch01-orders-idor', 'ch01-info-errors', 'ch01-admin-access'],
  },
  {
    id: 'auth-business-logic',
    title: 'Authentication & Business Logic',
    subtitle:
      'Break multi-step checkout state machines, client-side price trust, and two-step MFA enforcement.',
    difficulty: 'practitioner',
    labIds: ['ch01-checkout-workflow', 'ch01-price-trust', 'ch02-mfa-step'],
  },
  {
    id: 'api-injection',
    title: 'Data, File & API Security',
    subtitle:
      'Audit query visibility filters, path traversal file containment, OpenAPI endpoints, HR directory authorization, GraphQL introspection & alias batching, SSRF virtual routing, edge cache poisoning, MCP tool authorization, and RAG document clearance.',
    difficulty: 'practitioner',
    labIds: [
      'ch03-filter-scope',
      'ch03-file-viewer',
      'ch05-api-docs',
      'ch05-hr-directory',
      'ch05-graphql-introspection',
      'ch05-graphql-batching',
      'ch05-mcp-tool-scope',
      'ch05-service-routing',
      'ch05-cache-headers',
      'ch05-rag-scope',
    ],
  },
  {
    id: 'client-ai-frontier',
    title: 'Client-Side & Capstone Mastery',
    subtitle:
      'Exploit credentialed CORS origin reflection and conquer the multi-control Chapter 1 Capstone.',
    difficulty: 'expert',
    labIds: ['ch04-cors-config', 'ch01-capstone'],
  },
];

function certCode(uid: string, pathId: string): string {
  const digest = createHash('sha256').update(`${uid}:${pathId}:try2at-v1`).digest('hex');
  return `T2A-${pathId
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)}-${digest.slice(0, 8).toUpperCase()}`;
}

function buildAchievementBadges(params: {
  solvedCount: number;
  tierCounts: Record<Difficulty, number>;
  uniqueTopicsSolved: number;
  longestStreak: number;
  certificateCount: number;
  capstonesSolved?: number;
  totalLiveLabs?: number;
}) {
  const {
    solvedCount,
    tierCounts,
    uniqueTopicsSolved,
    longestStreak,
    certificateCount,
    capstonesSolved = 0,
    totalLiveLabs = 11,
  } = params;
  const finisherTarget = Math.max(1, Math.min(11, totalLiveLabs));
  return [
    {
      id: 'first-blood',
      title: 'First Exploit',
      description: 'Solve your first live security lab.',
      unlocked: solvedCount >= 1,
      progress: `${Math.min(solvedCount, 1)}/1`,
    },
    {
      id: 'apprentice-grad',
      title: 'Apprentice Graduate',
      description: 'Solve 5 Apprentice-tier labs.',
      unlocked: tierCounts.apprentice >= 5,
      progress: `${Math.min(tierCounts.apprentice, 5)}/5`,
    },
    {
      id: 'practitioner-pro',
      title: 'Practitioner Operator',
      description: 'Solve 5 Practitioner-tier labs.',
      unlocked: tierCounts.practitioner >= 5,
      progress: `${Math.min(tierCounts.practitioner, 5)}/5`,
    },
    {
      id: 'expert-breaker',
      title: 'Expert Breaker',
      description: 'Solve an Expert-tier lab.',
      unlocked: tierCounts.expert >= 1,
      progress: `${Math.min(tierCounts.expert, 1)}/1`,
    },
    {
      id: 'polyglot-hunter',
      title: 'Multi-Domain Hunter',
      description: 'Solve labs across 5 different vulnerability topics.',
      unlocked: uniqueTopicsSolved >= 5,
      progress: `${Math.min(uniqueTopicsSolved, 5)}/5`,
    },
    {
      id: 'streak-3',
      title: 'Consistent Researcher',
      description: 'Maintain a 3-day active lab streak.',
      unlocked: longestStreak >= 3,
      progress: `${Math.min(longestStreak, 3)}/3 days`,
    },
    {
      id: 'path-certified',
      title: 'Path Certified',
      description: 'Complete any structured Learning Path and earn a certificate.',
      unlocked: certificateCount >= 1,
      progress: `${Math.min(certificateCount, 1)}/1`,
    },
    {
      id: 'capstone-champion',
      title: 'Capstone Graduate',
      description: 'Complete a chapter capstone assessment with zero guided hints.',
      unlocked: capstonesSolved >= 1,
      progress: `${Math.min(capstonesSolved, 1)}/1`,
    },
    {
      id: 'academy-finisher',
      title: 'Academy Completionist',
      description: `Solve all ${finisherTarget} live Try2AT labs.`,
      unlocked: solvedCount >= finisherTarget,
      progress: `${Math.min(solvedCount, finisherTarget)}/${finisherTarget}`,
    },
  ];
}

const TopicProgressEntryInputSchema = z.object({
  read: z.boolean(),
  readAt: z.number().finite().nonnegative().optional(),
  quizScore: z.number().int().nonnegative().max(100).optional(),
  quizTotal: z.number().int().nonnegative().max(100).optional(),
  quizMastered: z.boolean().optional(),
  checklistDone: z.array(z.number().int().nonnegative().max(200)).max(200).optional(),
});

const PutTopicProgressBodySchema = z.object({
  topics: z
    .record(
      z
        .string()
        .trim()
        .regex(/^[a-z0-9-]{1,80}$/, 'Invalid topic slug.'),
      TopicProgressEntryInputSchema,
    )
    .refine((obj) => Object.keys(obj).length <= 100, 'Too many topic progress entries.'),
});

async function loadOrSeedSeasons(
  store: PortalStore,
  nowMs = Date.now(),
): Promise<SeasonDefinition[]> {
  const stored = await store.listSeasons();
  if (stored.length > 0) {
    return resolveSeasons(stored, nowMs);
  }
  const rolling = buildRollingQuarterlySeasons(nowMs);
  await Promise.all(
    rolling.map((def) => store.saveSeason(seasonDefinitionToRecord(def)).catch(() => undefined)),
  );
  return rolling;
}

export function academyRoutes(
  store: PortalStore,
  labs: LabsService,
  auth: RequestHandler,
  missionsService?: MissionsService,
  cfg?: Config,
) {
  const r = Router();
  const missions = missionsService ?? new MissionsService(store, labs);
  const publicBaseUrl = (
    cfg?.webOrigin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://academy.try2at.dev'
  ).replace(/\/+$/, '');
  const certSigningSecret =
    cfg?.master || process.env.MASTER_SECRET || 'try2at-cert-attestation-fallback';

  /** GET /api/me/topic-progress — Durable curriculum reading, quiz & checklist progress */
  r.get(
    '/me/topic-progress',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const topics = await store.getTopicProgress(uid);
      res.json({ topics });
    }),
  );

  /** PUT /api/me/topic-progress — Persist learner curriculum reading, quiz & checklist progress */
  r.put(
    '/me/topic-progress',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const body = parse(PutTopicProgressBodySchema, req.body ?? {});
      const saved = await store.saveTopicProgress(uid, body.topics as TopicProgressData);
      res.json({ ok: true, topics: saved });
    }),
  );

  /** GET /api/me/missions — Daily & weekly learner quest progress and claim states */
  r.get(
    '/me/missions',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      res.json(await missions.getMissions(uid));
    }),
  );

  /** POST /api/me/missions/:missionId/claim — Claim completed daily/weekly mission reward XP */
  r.post(
    '/me/missions/:missionId/claim',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const missionId = String(req.params.missionId ?? '').trim();
      res.json(await missions.claimMission(uid, missionId));
    }),
  );

  /**
   * GET /api/leaderboard
   * Query params:
   *  - window=all|season|30d|7d
   *  - topic=<slug>
   *  - league=Bronze|Silver|Gold|Platinum|Diamond|Master
   *  - q=<search>
   *  - page=<int> (default 1)
   *  - limit=<int> (default 25, max 100)
   */
  r.get(
    '/leaderboard',
    auth,
    wrap(async (req, res) => {
      const meUid = (req as Authed).user.id;
      const windowMode = normalizeWindowParam(req.query.window);
      const topicFilter = typeof req.query.topic === 'string' ? req.query.topic.trim() : '';
      const leagueFilter = normalizeLeagueParam(req.query.league);
      const searchQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const rawPage = Number.parseInt(String(req.query.page ?? '1'), 10);
      const rawLimit = Number.parseInt(String(req.query.limit ?? '25'), 10);
      const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, rawLimit) : 25;

      const nowMs = Date.now();
      const visible = labs.visible();
      const [users, allProgress, allEvents, allSubmissions, missionBonusXpByUser, seasons] =
        await Promise.all([
          store.listUsers(),
          store.listAllProgress(),
          store.listEvents(500),
          store.listSubmissions({ limit: 500 }),
          missions.getAllBonusXp(),
          loadOrSeedSeasons(store, nowMs),
        ]);

      const result = computeLeaderboard({
        users,
        allProgress,
        visibleLabs: visible,
        meUid,
        window: windowMode,
        topic: topicFilter,
        league: leagueFilter,
        q: searchQ,
        page,
        limit,
        nowMs,
        missionBonusXpByUser,
        allEvents,
        allSubmissions,
        seasons,
      });

      res.json(result);
    }),
  );

  /** GET /api/leaderboard/seasons — Active + archived competitive season metadata & leagues */
  r.get(
    '/leaderboard/seasons',
    auth,
    wrap(async (_req, res) => {
      const nowMs = Date.now();
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const [users, allProgress, seasonDefs] = await Promise.all([
        store.listUsers(),
        store.listAllProgress(),
        loadOrSeedSeasons(store, nowMs),
      ]);
      const rankedIds = new Set(users.filter((u) => isUserRanked(u)).map((u) => u.id));

      const seasons = seasonDefs.map((def) => {
        const meta = buildSeasonMeta(def, nowMs);
        const participants = new Set<string>();
        let totalSolves = 0;
        for (const entry of allProgress) {
          const solvedAt = entry.progress.solvedAt;
          if (!solvedAt || !rankedIds.has(entry.uid) || !visibleIds.has(entry.labId)) continue;
          if (solvedAt >= def.startsAt && solvedAt <= def.endsAt) {
            participants.add(entry.uid);
            totalSolves += 1;
          }
        }
        return {
          ...meta,
          participantCount: participants.size,
          totalSolves,
        };
      });

      const active =
        seasons.find((s) => s.status === 'active') ?? activeSeasonMeta(nowMs, seasonDefs);
      res.json({
        active,
        seasons,
        leagues: LEAGUES,
      });
    }),
  );

  /** GET /api/leaderboard/first-bloods — Latest First Blood achievements across all live labs */
  r.get(
    '/leaderboard/first-bloods',
    auth,
    wrap(async (req, res) => {
      const topicFilter =
        typeof req.query.topic === 'string' ? req.query.topic.trim().toLowerCase() : '';
      const rawLimit = Number.parseInt(String(req.query.limit ?? '25'), 10);
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, rawLimit) : 25;

      const visible = labs.visible();
      const [users, allProgress] = await Promise.all([store.listUsers(), store.listAllProgress()]);
      const fbMap = computeFirstBloodMap(users, allProgress, visible);

      let items = [...fbMap.values()].sort((a, b) => b.solvedAt - a.solvedAt);
      if (topicFilter) {
        items = items.filter((item) => item.topicSlug === topicFilter);
      }

      res.json({
        total: items.length,
        items: items.slice(0, limit),
      });
    }),
  );

  /** GET /api/me/analytics — complete commercial progress, heatmap, paths, badges, certificates, bookmarks */
  r.get(
    '/me/analytics',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));

      const [
        bookmarks,
        existingCerts,
        submissions,
        allSubmissions,
        events,
        allUsers,
        allProgress,
        missionBonusXpByUser,
        entitlement,
      ] = await Promise.all([
        store.listBookmarks(uid),
        store.listCertificates(uid),
        store.listSubmissions({ uid, limit: 200 }),
        store.listSubmissions({ limit: 500 }),
        store.listEvents(500),
        store.listUsers(),
        store.listAllProgress(),
        missions.getAllBonusXp(),
        store.getEntitlement(uid),
      ]);

      const myProgressByLab = new Map(
        allProgress.filter((e) => e.uid === uid).map((e) => [e.labId, e.progress]),
      );
      const pairs = visible.map((l) => ({ l, p: myProgressByLab.get(l.id) ?? emptyProgress() }));

      let totalPoints = 0;
      let solvedCount = 0;
      let activeMinutes = 0;
      const tierBreakdown: Record<Difficulty, { solved: number; total: number }> = {
        apprentice: { solved: 0, total: 0 },
        practitioner: { solved: 0, total: 0 },
        expert: { solved: 0, total: 0 },
      };
      const topicAgg = new Map<
        string,
        { slug: string; title: string; solved: number; total: number; points: number }
      >();
      const solvedSet = new Set<string>();
      const solveHistory: {
        labId: string;
        title: string;
        topic: string;
        difficulty: Difficulty;
        points: number;
        solvedAt: number;
      }[] = [];

      const firstBloodMap = computeFirstBloodMap(allUsers, allProgress, visible);

      for (const { l, p } of pairs) {
        const diff = difficultyForLab(l);
        const topic = topicForLab(l);
        tierBreakdown[diff].total += 1;
        activeMinutes += p.activeMinutes;

        let tRow = topicAgg.get(topic.slug);
        if (!tRow) {
          tRow = { slug: topic.slug, title: topic.title, solved: 0, total: 0, points: 0 };
          topicAgg.set(topic.slug, tRow);
        }
        tRow.total += 1;

        if (p.solvedAt) {
          const scored = scoreSolve({
            difficulty: diff,
            wrongSubmits: p.wrongSubmits ?? 0,
            activeMinutes: p.activeMinutes ?? 0,
            isFirstBlood: firstBloodMap.get(l.id)?.uid === uid,
          });
          const pts = scored.totalPoints;
          solvedSet.add(l.id);
          solvedCount += 1;
          totalPoints += pts;
          tierBreakdown[diff].solved += 1;
          tRow.solved += 1;
          tRow.points += pts;
          solveHistory.push({
            labId: l.id,
            title: l.title,
            topic: topic.title,
            difficulty: diff,
            points: pts,
            solvedAt: p.solvedAt,
          });
        }
      }
      solveHistory.sort((a, b) => b.solvedAt - a.solvedAt);

      // Build 84-day (12-week) activity heatmap & unified streak from shared helper
      const dayCounts = buildActivityDayCounts({
        progressEntries: pairs.map(({ l, p }) => ({ labId: l.id, progress: p })),
        visibleLabIds: visibleIds,
        submissions,
        events,
        uid,
      });

      const now = Date.now();
      const heatmap84Days: { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }[] = [];
      for (let i = 83; i >= 0; i--) {
        const date = dayKeyUtc(now - i * 86_400_000);
        const count = dayCounts.get(date) ?? 0;
        const level: 0 | 1 | 2 | 3 | 4 =
          count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
        heatmap84Days.push({ date, count, level });
      }
      const { currentStreak, longestStreak } = computeStreaks(dayCounts, now);

      // Learning paths + automatic certificate issuance on 100% completion
      const certMap = new Map(existingCerts.map((c) => [c.pathId, c]));
      const learningPaths = [];
      for (const path of LEARNING_PATHS) {
        const availableLabIds = path.labIds.filter((id) => visibleIds.has(id));
        const solvedInPath = availableLabIds.filter((id) => solvedSet.has(id));
        const completed =
          availableLabIds.length > 0 && solvedInPath.length === availableLabIds.length;
        let cert: Certificate | undefined = certMap.get(path.id);
        if (completed && !cert) {
          cert = {
            id: certCode(uid, path.id),
            uid,
            pathId: path.id,
            pathTitle: path.title,
            issuedAt: now,
            solvedLabIds: solvedInPath,
          };
          await store.putCertificate(cert);
          certMap.set(path.id, cert);
        }
        learningPaths.push({
          ...path,
          availableLabIds,
          solvedLabIds: solvedInPath,
          totalCount: availableLabIds.length,
          solvedCount: solvedInPath.length,
          percent: availableLabIds.length
            ? Math.round((solvedInPath.length / availableLabIds.length) * 100)
            : 0,
          completed,
          certificateId: cert?.id ?? null,
        });
      }

      // Auto-issue Capstone Completion Certificate whenever a learner solves a capstone assessment
      let capstonesSolved = 0;
      for (const { l, p } of pairs) {
        if (l.mode !== 'capstone' || !p.solvedAt) continue;
        capstonesSolved += 1;
        const capPathId = `capstone-${l.id}`;
        if (!certMap.has(capPathId)) {
          const capCert: Certificate = {
            id: certCode(uid, capPathId),
            uid,
            pathId: capPathId,
            pathTitle: l.title,
            issuedAt: p.solvedAt,
            solvedLabIds: [l.id],
          };
          await store.putCertificate(capCert);
          certMap.set(capPathId, capCert);
        }
      }

      // Achievement Badges
      const uniqueTopicsSolved = [...topicAgg.values()].filter((t) => t.solved > 0).length;
      const badges = buildAchievementBadges({
        solvedCount,
        tierCounts: {
          apprentice: tierBreakdown.apprentice.solved,
          practitioner: tierBreakdown.practitioner.solved,
          expert: tierBreakdown.expert.solved,
        },
        uniqueTopicsSolved,
        longestStreak,
        certificateCount: certMap.size,
        capstonesSolved,
        totalLiveLabs: visible.length,
      });

      // Compute rank position & competitive metadata using the unified ranking engine (including missionBonusXp & unified streaks)
      const lb = computeLeaderboard({
        users: allUsers,
        allProgress,
        visibleLabs: visible,
        meUid: uid,
        window: 'all',
        nowMs: now,
        missionBonusXpByUser,
        allEvents: events,
        allSubmissions,
      });
      const rankPosition = lb.myEntry?.rank ?? null;

      const meUser = allUsers.find((u) => u.id === uid) ?? (req as Authed).user;
      const hasProAccess = requirePlan(entitlement, 'pro', { userRole: meUser?.role }).ok;

      // Filter chapter-locked & Pro-locked labs before choosing Daily Featured Lab and Adaptive Study Plan recommendations
      const locks = await labs.computeLocksForUser(uid, visible, solvedSet);
      const lockedLabIds = new Set(
        [...locks.entries()].filter(([, isLocked]) => isLocked).map(([id]) => id),
      );
      const proLockedLabIds = new Set(
        visible.filter((l) => labRequiresPro(l) && !hasProAccess).map((l) => l.id),
      );
      const accessibleVisible = visible.filter(
        (l) => !lockedLabIds.has(l.id) && !proLockedLabIds.has(l.id),
      );
      const unlockedVisible = visible.filter((l) => !lockedLabIds.has(l.id));
      const featuredPool =
        accessibleVisible.length > 0
          ? accessibleVisible
          : unlockedVisible.length > 0
            ? unlockedVisible
            : visible;

      // Deterministic Daily Featured Lab (rotates daily across accessible unlocked live labs)
      const dayNum = Math.floor(now / 86_400_000);
      const dailyFeaturedLab =
        featuredPool.length > 0 ? featuredPool[dayNum % featuredPool.length] : null;

      const missionBonusXp = missionBonusXpByUser.get(uid) ?? 0;
      totalPoints += missionBonusXp;

      const { current: rankTier, next: nextTier, pointsToNext } = tierForPoints(totalPoints);
      const leagueInfo = leagueForPoints(totalPoints);

      const processing = computeProcessingAnalytics({
        user: meUser,
        pairs: pairs.map(({ l, p }) => ({ lab: l, progress: p })),
        submissions,
        events,
        learningPaths: LEARNING_PATHS,
        firstBloodMap,
        lockedLabIds,
        proLockedLabIds,
        nowMs: now,
      });

      res.json({
        totalPoints,
        missionBonusXp,
        rankTier: rankTier.name,
        tierBadge: rankTier.badge,
        nextTier: nextTier?.name ?? null,
        pointsToNext,
        rankPosition,
        totalRankedUsers: lb.totalRanked,
        eloRating: lb.myEntry?.eloRating ?? 1000,
        eloTier: lb.myEntry?.eloTier ?? 'Initiate',
        league: lb.myEntry?.league ?? leagueInfo.current.name,
        firstBloods: lb.myEntry?.firstBloods ?? 0,
        solvedCount,
        totalLiveLabs: visible.length,
        activeMinutes: Math.floor(activeMinutes),
        currentStreak,
        longestStreak,
        tierBreakdown,
        topicProgress: [...topicAgg.values()].sort((a, b) => a.title.localeCompare(b.title)),
        heatmap84Days,
        learningPaths,
        badges,
        certificates: [...certMap.values()].sort((a, b) => b.issuedAt - a.issuedAt),
        bookmarks: bookmarks.map((b) => b.labId),
        solveHistory,
        efficiency: processing.efficiency,
        weeklyVelocity: processing.weeklyVelocity,
        skillRadar: processing.skillRadar,
        studyPlan: processing.studyPlan,
        dailyFeaturedLab: dailyFeaturedLab
          ? {
              id: dailyFeaturedLab.id,
              title: dailyFeaturedLab.title,
              difficulty: difficultyForLab(dailyFeaturedLab),
              topic: topicForLab(dailyFeaturedLab).title,
            }
          : null,
      });
    }),
  );

  /** GET /api/me/activity — Filterable chronological learner activity timeline */
  r.get(
    '/me/activity',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const type = normalizeActivityFilter(req.query.type);
      const rawLimit = Number.parseInt(String(req.query.limit ?? '50'), 10);
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(200, rawLimit) : 50;

      const visible = labs.visible();
      const events = await store.listEvents(500);
      res.json(buildActivityTimeline({ uid, events, visibleLabs: visible, type, limit }));
    }),
  );

  /** GET /api/paths — Ordered catalog of all structured Learning Paths with learner status */
  r.get(
    '/paths',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const [userProgressEntries, existingCerts] = await Promise.all([
        store.listUserProgress(uid),
        store.listCertificates(uid),
      ]);
      const rawByLab = new Map(userProgressEntries.map((e) => [e.labId, e.progress]));
      const progressByLab = new Map(
        visible.map((l) => [l.id, rawByLab.get(l.id) ?? emptyProgress()]),
      );
      const certMap = new Map(existingCerts.map((c) => [c.pathId, c]));
      const now = Date.now();

      const paths = [];
      for (const path of LEARNING_PATHS) {
        const availableLabIds = path.labIds.filter((id) => visibleIds.has(id));
        const solvedInPath = availableLabIds.filter((id) =>
          Boolean(progressByLab.get(id)?.solvedAt),
        );
        const completed =
          availableLabIds.length > 0 && solvedInPath.length === availableLabIds.length;
        let cert = certMap.get(path.id) ?? null;
        if (completed && !cert) {
          cert = {
            id: certCode(uid, path.id),
            uid,
            pathId: path.id,
            pathTitle: path.title,
            issuedAt: now,
            solvedLabIds: solvedInPath,
          };
          await store.putCertificate(cert);
          certMap.set(path.id, cert);
        }
        paths.push(
          buildLearningPathDetail({
            path,
            visibleLabs: visible,
            progressByLab,
            certificate: cert,
          }),
        );
      }

      res.json({ paths });
    }),
  );

  /** GET /api/paths/:pathId — Detailed step-by-step roadmap for a single Learning Path */
  r.get(
    '/paths/:pathId',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const pathId = String(req.params.pathId);
      const path = LEARNING_PATHS.find((p) => p.id === pathId);
      if (!path) throw new HttpError(404, 'Learning path not found.', 'not_found');

      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const [userProgressEntries, existingCerts] = await Promise.all([
        store.listUserProgress(uid),
        store.listCertificates(uid),
      ]);
      const rawByLab = new Map(userProgressEntries.map((e) => [e.labId, e.progress]));
      const progressByLab = new Map(
        visible.map((l) => [l.id, rawByLab.get(l.id) ?? emptyProgress()]),
      );
      let cert = existingCerts.find((c) => c.pathId === path.id) ?? null;

      const availableLabIds = path.labIds.filter((id) => visibleIds.has(id));
      const solvedInPath = availableLabIds.filter((id) => Boolean(progressByLab.get(id)?.solvedAt));
      const completed =
        availableLabIds.length > 0 && solvedInPath.length === availableLabIds.length;
      if (completed && !cert) {
        cert = {
          id: certCode(uid, path.id),
          uid,
          pathId: path.id,
          pathTitle: path.title,
          issuedAt: Date.now(),
          solvedLabIds: solvedInPath,
        };
        await store.putCertificate(cert);
      }

      res.json(
        buildLearningPathDetail({
          path,
          visibleLabs: visible,
          progressByLab,
          certificate: cert,
        }),
      );
    }),
  );

  /** Bookmarks */
  r.get(
    '/bookmarks',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      res.json({ bookmarks: await store.listBookmarks(uid) });
    }),
  );

  r.post(
    '/labs/:id/bookmark',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const labId = String(req.params.id);
      const spec = labs.get(labId);
      await labs.assertExamOnlyVisible(uid, spec);
      const item = await store.addBookmark(uid, labId);
      res.status(201).json(item);
    }),
  );

  r.delete(
    '/labs/:id/bookmark',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const labId = String(req.params.id);
      await store.removeBookmark(uid, labId);
      res.json({ ok: true });
    }),
  );

  /** ACC-03: Public unauthenticated security researcher portfolio by handle (never leaks private fields). */
  r.get(
    '/public/users/:handle',
    wrap(async (req, res) => {
      const rawHandle = String(req.params.handle ?? '').trim();
      if (!rawHandle) throw new HttpError(404, 'Researcher profile not found.', 'not_found');
      const user = await store.findUserByHandle(rawHandle);
      if (!user || user.disabled) {
        throw new HttpError(404, 'Researcher profile not found.', 'not_found');
      }

      const now = Date.now();
      const visible = labs.visible();
      const visibleIds = new Set(visible.map((l) => l.id));
      const [
        allUsers,
        allProgress,
        userProgress,
        certificates,
        userSubmissions,
        allSubmissions,
        events,
      ] = await Promise.all([
        store.listUsers(),
        store.listAllProgress(),
        store.listUserProgress(user.id),
        store.listCertificates(user.id),
        store.listSubmissions({ uid: user.id, limit: 200 }),
        store.listSubmissions({ limit: 500 }),
        store.listEvents(500),
      ]);

      const firstBloodMap = computeFirstBloodMap(allUsers, allProgress, visible);
      const progressByLab = new Map(userProgress.map((p) => [p.labId, p.progress]));

      const tierCounts: Record<Difficulty, number> = {
        apprentice: 0,
        practitioner: 0,
        expert: 0,
      };
      const solvedTopics = new Set<string>();
      let xp = 0;
      let solvedCount = 0;
      let firstBloods = 0;
      let cleanSolves = 0;
      let fastSolves = 0;

      const recentSolves: {
        labId: string;
        title: string;
        topic: string;
        difficulty: Difficulty;
        points: number;
        solvedAt: number;
        firstBlood: boolean;
      }[] = [];

      for (const lab of visible) {
        const prog = progressByLab.get(lab.id);
        if (!prog?.solvedAt) continue;
        const diff = difficultyForLab(lab);
        const topic = topicForLab(lab);
        const isFb = firstBloodMap.get(lab.id)?.uid === user.id;
        const scored = scoreSolve({
          difficulty: diff,
          wrongSubmits: prog.wrongSubmits ?? 0,
          activeMinutes: prog.activeMinutes ?? 0,
          isFirstBlood: isFb,
        });

        solvedCount += 1;
        tierCounts[diff] += 1;
        solvedTopics.add(topic.slug);
        xp += scored.totalPoints;
        if (isFb) firstBloods += 1;
        if (scored.isCleanSolve) cleanSolves += 1;
        if (scored.isFastSolve) fastSolves += 1;

        recentSolves.push({
          labId: lab.id,
          title: lab.title,
          topic: topic.title,
          difficulty: diff,
          points: scored.totalPoints,
          solvedAt: prog.solvedAt,
          firstBlood: isFb,
        });
      }

      recentSolves.sort((a, b) => b.solvedAt - a.solvedAt);

      const missionBonusXpByUser = await missions.getAllBonusXp();
      const missionBonusXp = missionBonusXpByUser.get(user.id) ?? 0;
      xp += missionBonusXp;

      const dayCounts = buildActivityDayCounts({
        progressEntries: userProgress,
        visibleLabIds: visibleIds,
        submissions: userSubmissions,
        events,
        uid: user.id,
      });
      const { currentStreak, longestStreak } = computeStreaks(dayCounts, now);
      const lb = computeLeaderboard({
        users: allUsers,
        allProgress,
        visibleLabs: visible,
        meUid: user.id,
        window: 'all',
        nowMs: now,
        missionBonusXpByUser,
        allEvents: events,
        allSubmissions,
      });

      const ranked = isUserRanked(user);
      const rank = ranked ? (lb.myEntry?.rank ?? null) : null;
      const leagueInfo = leagueForPoints(xp);
      const eloComputed = computeEloRating({
        apprenticeSolved: tierCounts.apprentice,
        practitionerSolved: tierCounts.practitioner,
        expertSolved: tierCounts.expert,
        cleanSolves,
        fastSolves,
        firstBloods,
        streak: currentStreak,
      });
      const rankTier = tierForPoints(xp).current;

      const capstonesSolvedPublic = visible.filter(
        (l) => l.mode === 'capstone' && Boolean(progressByLab.get(l.id)?.solvedAt),
      ).length;
      const badges = buildAchievementBadges({
        solvedCount,
        tierCounts,
        uniqueTopicsSolved: solvedTopics.size,
        longestStreak,
        certificateCount: certificates.length,
        capstonesSolved: capstonesSolvedPublic,
        totalLiveLabs: visible.length,
      });

      const safeSocialLinks: { github?: string; linkedin?: string; website?: string } = {};
      if (user.socialLinks?.github) safeSocialLinks.github = user.socialLinks.github;
      if (user.socialLinks?.linkedin) safeSocialLinks.linkedin = user.socialLinks.linkedin;
      if (user.socialLinks?.website) safeSocialLinks.website = user.socialLinks.website;

      res.json({
        handle: user.handle ?? rawHandle,
        name: user.name,
        avatarUrl: user.avatarUrl ?? null,
        bio: user.bio ?? null,
        country: user.country ?? null,
        organization: user.organization ?? null,
        socialLinks: safeSocialLinks,
        joinedAt: user.createdAt ?? null,
        rank,
        league: lb.myEntry?.league ?? leagueInfo.current.name,
        leagueColor: lb.myEntry?.leagueColor ?? leagueInfo.current.color,
        elo: lb.myEntry?.eloRating ?? eloComputed.rating,
        eloTier: lb.myEntry?.eloTier ?? eloComputed.tier,
        rankTier: rankTier.name,
        xp,
        streakDays: currentStreak,
        longestStreak,
        firstBloods,
        solvedCount,
        totalLiveLabs: visible.length,
        tierCounts,
        badges,
        certificates: certificates.map((c) => ({
          id: c.id,
          pathId: c.pathId,
          pathTitle: c.pathTitle,
          issuedAt: c.issuedAt,
          solvedCount: c.solvedLabIds.length,
          verifyUrl: `/verify/${encodeURIComponent(c.id)}`,
          pdfUrl: `/api/certificates/${encodeURIComponent(c.id)}/pdf`,
        })),
        recentSolves: recentSolves.slice(0, 12),
      });
    }),
  );

  /** Public unauthenticated certificate verification endpoint (never leaks private fields) */
  const handlePublicVerifyCertificate = wrap(async (req, res) => {
    const certId = String(req.params.certId).trim();
    if (!certId) throw new HttpError(404, 'Certificate not found.', 'not_found');
    const found = await store.findCertificateById(certId);
    if (!found) throw new HttpError(404, 'Certificate not found.', 'not_found');
    const user = await store.getUser(found.uid);
    const revoked = Boolean(found.revoked || found.revokedAt);
    const isStaffPractice = Boolean(
      found.isStaffPractice || (user?.role === 'staff' && found.pathId.startsWith('exam-')),
    );
    const signatureDigest = isStaffPractice
      ? null
      : computeCertificateSignature({
          secret: certSigningSecret,
          certId: found.id,
          uid: found.uid,
          pathId: found.pathId,
          issuedAt: found.issuedAt,
        });
    res.json({
      valid: !revoked && !isStaffPractice,
      revoked,
      isStaffPractice,
      status: isStaffPractice
        ? 'Staff practice run — not a public credential'
        : revoked
          ? 'revoked'
          : 'verified',
      revokedAt: found.revokedAt ?? null,
      revokedReason: found.revokedReason ?? null,
      signatureDigest,
      certId: found.id,
      recipientName: user?.name ?? 'Try2AT Learner',
      recipientHandle: user?.handle ?? null,
      pathId: found.pathId,
      pathTitle: found.pathTitle,
      issuedAt: found.issuedAt,
      solvedCount: found.solvedLabIds.length,
      solvedLabIds: found.solvedLabIds.map(maskCertificateLabId),
      issuer: 'Try2AT Web Security Academy',
      pdfUrl:
        revoked || isStaffPractice ? null : `/api/certificates/${encodeURIComponent(found.id)}/pdf`,
    });
  });

  r.get('/public/certificates/:certId', handlePublicVerifyCertificate);
  r.get('/verify/:certId', handlePublicVerifyCertificate);

  /** Downloadable PDF 1.4 certificate endpoint with vector QR code & HMAC-SHA256 digest */
  r.get(
    '/certificates/:certId/pdf',
    wrap(async (req, res) => {
      const certId = String(req.params.certId).trim();
      if (!certId) throw new HttpError(404, 'Certificate not found.', 'not_found');
      const found = await store.findCertificateById(certId);
      if (!found) throw new HttpError(404, 'Certificate not found.', 'not_found');
      if (found.revoked || found.revokedAt) {
        throw new HttpError(
          410,
          'This certificate has been revoked and cannot be downloaded.',
          'certificate_revoked',
          {
            certId: found.id,
            revoked: true,
            revokedAt: found.revokedAt ?? null,
            revokedReason: found.revokedReason ?? null,
          },
        );
      }
      const user = await store.getUser(found.uid);
      if (found.isStaffPractice || (user?.role === 'staff' && found.pathId.startsWith('exam-'))) {
        throw new HttpError(
          403,
          'Staff practice run — not a public credential',
          'staff_practice_certificate',
          {
            certId: found.id,
            isStaffPractice: true,
          },
        );
      }
      const safeFileCertId = found.id.replace(/[^a-zA-Z0-9_-]/g, '');
      const signatureDigest = computeCertificateSignature({
        secret: certSigningSecret,
        certId: found.id,
        uid: found.uid,
        pathId: found.pathId,
        issuedAt: found.issuedAt,
      });
      const pdf = generateCertificatePdf({
        certId: found.id,
        recipientName: user?.name ?? 'Try2AT Learner',
        recipientHandle: user?.handle ?? null,
        pathTitle: found.pathTitle,
        issuedAt: found.issuedAt,
        solvedCount: found.solvedLabIds.length,
        verificationUrl: `${publicBaseUrl}/verify/${encodeURIComponent(found.id)}`,
        signatureDigest,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="Try2AT-Certificate-${safeFileCertId}.pdf"`,
      );
      res.setHeader('Content-Length', String(pdf.length));
      res.send(pdf);
    }),
  );

  /** Verifiable certificate lookup */
  r.get(
    '/certificates/:certId',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const certId = String(req.params.certId);
      const certs = await store.listCertificates(uid);
      const found = certs.find((c) => c.id === certId);
      if (!found) throw new HttpError(404, 'Certificate not found.', 'not_found');
      const user = await store.getUser(uid);
      res.json({ ...found, holderName: user?.name ?? uid, handle: user?.handle ?? null });
    }),
  );

  return r;
}
