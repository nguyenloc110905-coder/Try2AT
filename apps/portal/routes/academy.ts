import { Router, type RequestHandler } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { emptyProgress, type Progress } from '../../../core/hints.ts';
import { SharedReads } from '../../../core/shared-reads.ts';
import type { Certificate, PortalStore, TopicProgressData } from '../../../core/store.ts';
import {
  buildActivityTimeline,
  buildLearningPathDetail,
  computeProcessingAnalytics,
  normalizeActivityFilter,
} from '../analytics.ts';
import type { Config } from '../config.ts';
import { maskCertificateLabId } from '../exams.ts';
import { HttpError, type Authed, parse, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';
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
  {
    id: 'injection-frontline',
    title: 'Injection Frontline',
    subtitle:
      'Exploit and fix SQL, NoSQL, command, template, XML and prototype pollution injection flaws.',
    difficulty: 'practitioner',
    labIds: [
      'ch03-sqli-filter',
      'ch03-sqli-login',
      'ch03-sqli-union',
      'ch03-nosql-auth',
      'ch03-cmdi-simple',
      'ch03-ssti-basic',
      'ch03-xxe-files',
      'ch04-proto-merge-basic',
    ],
  },
  {
    id: 'identity-abuse',
    title: 'Identity & Abuse Resistance',
    subtitle:
      'Forge weak tokens, abuse recovery flows and race windows, and bypass method-based authorization.',
    difficulty: 'practitioner',
    labIds: [
      'ch02-jwt-unverified',
      'ch02-jwt-none-alg',
      'ch02-jwt-weak-secret',
      'ch02-race-coupon',
      'ch02-rate-limit-header',
      'ch02-reset-logic',
      'ch01-negative-quantity',
      'ch01-method-override-authz',
    ],
  },
  {
    id: 'client-side-attacks',
    title: 'Client-Side Attacks',
    subtitle:
      'Run script in a victim’s browser, forge their requests, frame their clicks and read across origins.',
    difficulty: 'practitioner',
    labIds: [
      'ch04-xss-reflected',
      'ch04-xss-stored',
      'ch04-xss-js-string',
      'ch04-xss-csp-bypass',
      'ch04-csrf-get-mutation',
      'ch04-csrf-content-type',
      'ch04-csrf-token-scope',
      'ch04-csrf-referer-flaw',
      'ch04-clickjack-basic',
      'ch04-clickjack-framebuster',
      'ch04-clickjack-prefill',
      'ch04-clickjack-multistep',
      'ch04-dom-open-redirect',
      'ch04-dom-postmessage',
      'ch04-dom-postmessage-regex',
      'ch04-dom-clobbering',
      'ch04-cors-reflect',
      'ch04-cors-null',
      'ch04-cors-prefix-regex',
    ],
  },
  {
    id: 'identity-and-secrets',
    title: 'Identity, Sessions & Secrets',
    subtitle: 'Abuse OAuth flows, sessions, tokens, weak cryptography and accidental disclosure.',
    difficulty: 'practitioner',
    labIds: [
      'ch02-oauth-state',
      'ch02-oauth-email-link',
      'ch02-oauth-redirect',
      'ch02-oauth-token-replay',
      'ch02-logout-revocation',
      'ch02-jwt-kid-lookup',
      'ch02-crypto-weak-hash',
      'ch02-crypto-ecb-mode',
      'ch02-crypto-math-random',
      'ch02-crypto-nonce-reuse',
      'ch02-info-backup-file',
      'ch02-info-sourcemaps',
      'ch02-info-timing-oracle',
    ],
  },
  {
    id: 'server-side-injection',
    title: 'Server-Side Injection',
    subtitle:
      'From databases and shells to template engines, XML parsers, serialised objects and prototypes.',
    difficulty: 'practitioner',
    labIds: [
      'ch03-sqli-second-order',
      'ch03-nosql-filter-param',
      'ch03-nosql-update-op',
      'ch03-nosql-extract',
      'ch03-cmdi-argument-flag',
      'ch03-cmdi-blind',
      'ch03-cmdi-filter-bypass',
      'ch03-ssti-email-subject',
      'ch03-ssti-error-page',
      'ch03-ssti-sandbox',
      'ch03-xxe-svg-upload',
      'ch03-xxe-xinclude',
      'ch03-xxe-blind-oob',
      'ch03-deser-cookie',
      'ch03-deser-type-juggle',
      'ch03-deser-yaml-load',
      'ch03-deser-gadgets',
      'ch04-proto-query-parse',
      'ch04-proto-json-patch',
      'ch04-proto-server',
    ],
  },
  {
    id: 'protocol-and-infrastructure',
    title: 'Protocols & Infrastructure',
    subtitle: 'Files, internal networks, HTTP framing, Host headers, shared caches and WebSockets.',
    difficulty: 'expert',
    labIds: [
      'ch05-path-double-encode',
      'ch05-path-filter',
      'ch05-path-zip-slip',
      'ch05-upload-extension',
      'ch05-upload-mime',
      'ch05-upload-filename-path',
      'ch05-upload-polyglot',
      'ch03-ssrf-localhost',
      'ch03-ssrf-redirect',
      'ch03-ssrf-dns-rebinding',
      'ch05-smuggle-ambiguous-hdr',
      'ch05-smuggle-clte',
      'ch05-smuggle-tecl',
      'ch05-smuggle-te-obfuscation',
      'ch05-host-reset',
      'ch05-host-routing',
      'ch05-host-x-forwarded',
      'ch05-host-dangling-link',
      'ch04-cache-static-ext',
      'ch04-cache-deception',
      'ch04-cache-fat-get',
      'ch04-ws-message',
      'ch04-ws-cswsh',
      'ch04-ws-room-idor',
      'ch04-ws-session-expiry',
    ],
  },
  {
    id: 'logic-api-and-agents',
    title: 'Logic, APIs & AI Agents',
    subtitle:
      'Race conditions, money logic, GraphQL, internal APIs, assistants and agent tool servers.',
    difficulty: 'practitioner',
    labIds: [
      'ch02-logic-timezone',
      'ch02-bundle-refund',
      'ch02-share-signature',
      'ch05-cursor-tamper',
      'ch02-unicode-account',
      'ch02-job-retarget',
      'ch03-ldap-login',
      'ch03-ldap-blind',
      'ch03-xpath-login',
      'ch03-csv-formula',
      'ch03-mail-header',
      'ch03-log-forging',
      'ch02-saml-wrapping',
      'ch06-llm-memory',
      'ch06-mcp-deputy',
      'ch02-currency-rounding',
      'ch02-race-multi-endpoint',
      'ch02-race-wallet-withdraw',
      'ch02-race-webhook-idempotency',
      'ch05-graphql-private',
      'ch05-graphql-suggestions',
      'ch05-api-mass-assign',
      'ch05-api-sspp',
      'ch05-api-webhook-replay',
      'ch06-llm-system-leak',
      'ch06-llm-indirect',
      'ch06-mcp-authz',
      'ch06-mcp-path-scope',
      'ch06-mcp-tool-poisoning',
      'ch06-mcp-cross-tenant',
    ],
  },
];

export function certCode(uid: string, pathId: string): string {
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
      title: 'Spark Graduate',
      description: 'Solve 5 Spark-tier labs.',
      unlocked: tierCounts.apprentice >= 5,
      progress: `${Math.min(tierCounts.apprentice, 5)}/5`,
    },
    {
      id: 'practitioner-pro',
      title: 'Blade Operator',
      description: 'Solve 5 Blade-tier labs.',
      unlocked: tierCounts.practitioner >= 5,
      progress: `${Math.min(tierCounts.practitioner, 5)}/5`,
    },
    {
      id: 'expert-breaker',
      title: 'Phantom Breaker',
      description: 'Solve a Phantom-tier lab.',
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

const TopicSlugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9-]{1,80}$/, 'Invalid topic slug.');
const TopicProgressChangeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('read'), read: z.boolean() }),
  z.object({
    kind: z.literal('quiz'),
    score: z.number().int().nonnegative().max(100),
    total: z.number().int().positive().max(100),
  }),
  z.object({
    kind: z.literal('checklist'),
    index: z.number().int().nonnegative().max(200),
    checked: z.boolean(),
  }),
]);

/**
 * The stored seasons, plus the current quarter when none of them is running: the first start
 * on an empty store, and every time the last stored season ends. A season an operator stored
 * under the same id is left as it is.
 */
async function loadOrSeedSeasons(
  store: PortalStore,
  nowMs = Date.now(),
): Promise<SeasonDefinition[]> {
  const stored = await store.listSeasons();
  const seasons = stored.length > 0 ? resolveSeasons(stored, nowMs) : [];
  if (seasons.some((season) => season.status === 'active')) return seasons;
  const missing = buildRollingQuarterlySeasons(nowMs)
    .filter((def) => !stored.some((record) => record.id === def.id))
    .map(seasonDefinitionToRecord);
  if (missing.length === 0) return seasons;
  await Promise.all(missing.map((record) => store.saveSeason(record).catch(() => undefined)));
  return resolveSeasons([...stored, ...missing], nowMs);
}

export function academyRoutes(
  store: PortalStore,
  labs: LabsService,
  auth: RequestHandler,
  missionsService?: MissionsService,
  cfg?: Config,
  shared: SharedReads = new SharedReads(store, 0),
) {
  /** Learning paths without the labs an operator hid. */
  const shownPaths = () =>
    LEARNING_PATHS.map((p) => ({ ...p, labIds: p.labIds.filter((id) => !labs.isHidden(id)) }));
  // Operational visibility does not change the curriculum required for a credential.
  function pathRequirements(
    pathId: string,
    progress: Map<string, Progress>,
    visibleIds: Set<string>,
  ) {
    const required = LEARNING_PATHS.find((path) => path.id === pathId)?.labIds ?? [];
    const solved = required.filter((id) => Boolean(progress.get(id)?.solvedAt));
    const missing = required.filter((id) => !progress.get(id)?.solvedAt);
    return {
      solved,
      remaining: missing.length,
      unavailable: missing.filter((id) => !visibleIds.has(id)).length,
      eligible: required.length > 0 && missing.length === 0,
    };
  }
  const r = Router();
  const missions = missionsService ?? new MissionsService(store, labs);
  /** Everyone's mission XP, with the caller's own total read fresh so a claim shows immediately. */
  const bonusXpByUser = async (uid: string): Promise<Map<string, number>> => {
    const [totals, own] = await Promise.all([
      shared.cached('missionXp', () => missions.getAllBonusXp()),
      missions.getBonusXp(uid),
    ]);
    return new Map(totals).set(uid, own);
  };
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

  /** Update one field of a topic against the latest saved progress. */
  r.patch(
    '/me/topic-progress/:slug',
    auth,
    wrap(async (req, res) => {
      const uid = (req as Authed).user.id;
      const slug = parse(TopicSlugSchema, req.params.slug);
      const change = parse(TopicProgressChangeSchema, req.body);
      if (change.kind === 'quiz' && change.score > change.total) {
        throw new HttpError(400, 'Quiz score cannot exceed the total.');
      }
      const entry = await store.updateTopicProgressEntry(uid, slug, (current) => {
        switch (change.kind) {
          case 'read':
            return {
              ...current,
              read: change.read,
              readAt: change.read ? (current.readAt ?? Date.now()) : undefined,
            };
          case 'quiz':
            return {
              ...current,
              quizScore: change.score,
              quizTotal: change.total,
              quizMastered: Boolean(current.quizMastered || change.score === change.total),
            };
          case 'checklist': {
            const done = new Set(current.checklistDone);
            if (change.checked) done.add(change.index);
            else done.delete(change.index);
            return { ...current, checklistDone: [...done].sort((a, b) => a - b) };
          }
        }
      });
      res.json({ entry });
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
      const me = (req as Authed).user;
      const meUid = me.id;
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
          shared.users(me),
          shared.allProgress(meUid),
          shared.recentEvents(500),
          shared.recentSubmissions(500),
          bonusXpByUser(meUid),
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
        shared.users(),
        shared.allProgress(),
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
      const [users, allProgress] = await Promise.all([shared.users(), shared.allProgress()]);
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
        allEvents,
        allUsers,
        allProgress,
        missionBonusXpByUser,
      ] = await Promise.all([
        store.listBookmarks(uid),
        store.listCertificates(uid),
        store.listSubmissions({ uid, limit: 200 }),
        shared.recentSubmissions(500),
        store.listEvents(500, uid),
        shared.recentEvents(500),
        shared.users((req as Authed).user),
        shared.allProgress(uid),
        bonusXpByUser(uid),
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
      for (const path of shownPaths()) {
        const availableLabIds = path.labIds.filter((id) => visibleIds.has(id));
        const solvedInPath = availableLabIds.filter((id) => solvedSet.has(id));
        const completed =
          availableLabIds.length > 0 && solvedInPath.length === availableLabIds.length;
        const requirements = pathRequirements(path.id, myProgressByLab, visibleIds);
        let cert: Certificate | undefined = certMap.get(path.id);
        if (requirements.eligible && !cert) {
          cert = {
            id: certCode(uid, path.id),
            uid,
            pathId: path.id,
            pathTitle: path.title,
            issuedAt: now,
            solvedLabIds: requirements.solved,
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
          certificateRevoked: Boolean(cert?.revoked || cert?.revokedAt),
          certificateRemaining: requirements.remaining,
          certificateUnavailable: requirements.unavailable,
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
        allEvents,
        allSubmissions,
      });
      const rankPosition = lb.myEntry?.rank ?? null;

      const meUser = allUsers.find((u) => u.id === uid) ?? (req as Authed).user;
      // Deterministic Daily Featured Lab (rotates daily across live labs)
      const dayNum = Math.floor(now / 86_400_000);
      const dailyFeaturedLab = visible.length > 0 ? visible[dayNum % visible.length] : null;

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
      const events = await store.listEvents(500, uid);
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
      for (const path of shownPaths()) {
        const requirements = pathRequirements(path.id, rawByLab, visibleIds);
        let cert = certMap.get(path.id) ?? null;
        if (requirements.eligible && !cert) {
          cert = {
            id: certCode(uid, path.id),
            uid,
            pathId: path.id,
            pathTitle: path.title,
            issuedAt: now,
            solvedLabIds: requirements.solved,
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
            requirements,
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
      const path = shownPaths().find((p) => p.id === pathId);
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

      const requirements = pathRequirements(path.id, rawByLab, visibleIds);
      if (requirements.eligible && !cert) {
        cert = {
          id: certCode(uid, path.id),
          uid,
          pathId: path.id,
          pathTitle: path.title,
          issuedAt: Date.now(),
          solvedLabIds: requirements.solved,
        };
        await store.putCertificate(cert);
      }

      res.json(
        buildLearningPathDetail({
          path,
          visibleLabs: visible,
          progressByLab,
          certificate: cert,
          requirements,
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
      await labs.assertLabAccess(uid, spec);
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
        allEvents,
        missionBonusXpByUser,
      ] = await Promise.all([
        shared.users(user),
        shared.allProgress(user.id),
        store.listUserProgress(user.id),
        store.listCertificates(user.id),
        store.listSubmissions({ uid: user.id, limit: 200 }),
        shared.recentSubmissions(500),
        store.listEvents(500, user.id),
        shared.recentEvents(500),
        bonusXpByUser(user.id),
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
        allEvents,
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
        certificates: certificates
          .filter(
            (c) =>
              !c.revoked &&
              !c.revokedAt &&
              !c.isStaffPractice &&
              !(user.role === 'staff' && c.pathId.startsWith('exam-')),
          )
          .map((c) => ({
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
