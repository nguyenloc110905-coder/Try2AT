import { Router, type RequestHandler } from 'express';
import { createHash } from 'node:crypto';
import type { LabSpec } from '@try2at/lab-contract';
import type { Certificate, PortalStore } from '../../../core/store.ts';
import { HttpError, type Authed, wrap } from '../http.ts';
import type { LabsService } from '../labs-service.ts';

export type Difficulty = 'apprentice' | 'practitioner' | 'expert';

export const DIFFICULTY_POINTS: Record<Difficulty, number> = {
  apprentice: 100,
  practitioner: 250,
  expert: 500,
};

export interface RankTier {
  name: string;
  minPoints: number;
  badge: string;
}

export const RANK_TIERS: RankTier[] = [
  { name: 'Apprentice', minPoints: 0, badge: 'Tier I' },
  { name: 'Practitioner', minPoints: 300, badge: 'Tier II' },
  { name: 'Specialist', minPoints: 900, badge: 'Tier III' },
  { name: 'Expert', minPoints: 1800, badge: 'Tier IV' },
  { name: 'Master', minPoints: 3000, badge: 'Tier V' },
  { name: 'Legend', minPoints: 4500, badge: 'Tier VI' },
];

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
    subtitle: 'Master access control, SQL injection, XSS, CSRF, and authentication fundamentals.',
    difficulty: 'apprentice',
    labIds: [
      'ch01-orders-idor',
      'ch01-admin-access',
      'ch03-sqli-filter',
      'ch03-sqli-login',
      'ch04-xss-reflected',
      'ch04-csrf-basic',
    ],
  },
  {
    id: 'auth-business-logic',
    title: 'Authentication & Business Logic',
    subtitle: 'Break session handling, MFA, JWT signatures, OAuth state, and checkout workflows.',
    difficulty: 'practitioner',
    labIds: [
      'ch01-checkout-workflow',
      'ch01-price-trust',
      'ch02-session-fixation',
      'ch02-mfa-bypass',
      'ch02-jwt-unverified',
      'ch02-oauth-state',
      'ch02-race-coupon',
    ],
  },
  {
    id: 'api-injection',
    title: 'API, GraphQL & Injection Mastery',
    subtitle:
      'Exploit UNION SQLi, NoSQL operators, GraphQL exposure, REST APIs, and path traversal.',
    difficulty: 'practitioner',
    labIds: [
      'ch03-sqli-union',
      'ch03-nosql-auth',
      'ch05-path-simple',
      'ch05-upload-mime',
      'ch05-graphql-private',
      'ch05-api-docs',
    ],
  },
  {
    id: 'client-ai-frontier',
    title: 'Client-Side & AI/MCP Security',
    subtitle:
      'Defend against stored/DOM XSS, CORS misconfigurations, LLM excessive agency, and MCP flaws.',
    difficulty: 'expert',
    labIds: [
      'ch04-xss-stored',
      'ch04-xss-dom',
      'ch04-cors-reflect',
      'ch06-llm-agency',
      'ch06-mcp-authz',
    ],
  },
];

const TOPIC_BY_TAG: Record<string, { slug: string; title: string }> = {
  idor: { slug: 'access-control', title: 'Access control vulnerabilities' },
  'access-control': { slug: 'access-control', title: 'Access control vulnerabilities' },
  bola: { slug: 'access-control', title: 'Access control vulnerabilities' },
  'mass-assignment': { slug: 'access-control', title: 'Access control vulnerabilities' },
  'business-logic': { slug: 'business-logic', title: 'Business logic vulnerabilities' },
  'info-disclosure': { slug: 'information-disclosure', title: 'Information disclosure' },
  authentication: { slug: 'authentication', title: 'Authentication' },
  session: { slug: 'authentication', title: 'Authentication' },
  mfa: { slug: 'authentication', title: 'Authentication' },
  jwt: { slug: 'jwt', title: 'JWT attacks' },
  oauth: { slug: 'oauth', title: 'OAuth authentication' },
  'race-condition': { slug: 'race-conditions', title: 'Race conditions' },
  sqli: { slug: 'sql-injection', title: 'SQL injection' },
  nosqli: { slug: 'nosql-injection', title: 'NoSQL injection' },
  xss: { slug: 'cross-site-scripting', title: 'Cross-site scripting (XSS)' },
  csrf: { slug: 'csrf', title: 'Cross-site request forgery (CSRF)' },
  cors: { slug: 'cors', title: 'Cross-origin resource sharing (CORS)' },
  'path-traversal': { slug: 'path-traversal', title: 'Path traversal' },
  'file-upload': { slug: 'file-upload', title: 'File upload vulnerabilities' },
  graphql: { slug: 'graphql', title: 'GraphQL API vulnerabilities' },
  'api-testing': { slug: 'api-testing', title: 'API testing' },
  llm: { slug: 'web-llm-attacks', title: 'Web LLM attacks' },
  mcp: { slug: 'mcp-security', title: 'MCP server vulnerabilities' },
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
  'ch01-admin-access',
  'ch01-price-trust',
  'ch01-info-errors',
  'ch02-mfa-bypass',
  'ch02-jwt-unverified',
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

export function difficultyForLab(spec: Pick<LabSpec, 'id' | 'mode' | 'tags'>): Difficulty {
  if (spec.mode === 'capstone' || EXPERT_LAB_IDS.has(spec.id)) return 'expert';
  if (APPRENTICE_LAB_IDS.has(spec.id)) return 'apprentice';
  if (spec.tags.includes('expert')) return 'expert';
  if (spec.tags.includes('apprentice')) return 'apprentice';
  return 'practitioner';
}

export function topicForLab(spec: Pick<LabSpec, 'id' | 'tags'>): { slug: string; title: string } {
  for (const tag of spec.tags) {
    const match = TOPIC_BY_TAG[tag.toLowerCase()];
    if (match) return match;
  }
  return { slug: 'access-control', title: 'Access control vulnerabilities' };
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

function dayKeyUtc(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function computeStreaks(dayCounts: Map<string, number>, nowMs = Date.now()) {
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

function certCode(uid: string, pathId: string): string {
  const digest = createHash('sha256').update(`${uid}:${pathId}:try2at-v1`).digest('hex');
  return `T2A-${pathId
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)}-${digest.slice(0, 8).toUpperCase()}`;
}

export function academyRoutes(store: PortalStore, labs: LabsService, auth: RequestHandler) {
  const r = Router();

  /** GET /api/leaderboard?window=all|7d&topic=<slug> */
  r.get(
    '/leaderboard',
    auth,
    wrap(async (req, res) => {
      const meUid = (req as Authed).user.id;
      const windowParam = req.query.window === '7d' ? '7d' : 'all';
      const topicFilter = typeof req.query.topic === 'string' ? req.query.topic.trim() : '';
      const cutoff = windowParam === '7d' ? Date.now() - 7 * 86_400_000 : 0;

      const visible = labs.visible();
      const labMap = new Map(visible.map((l) => [l.id, l]));
      const [users, allProgress] = await Promise.all([store.listUsers(), store.listAllProgress()]);

      const byUser = new Map<
        string,
        {
          points: number;
          solvedCount: number;
          apprenticeSolved: number;
          practitionerSolved: number;
          expertSolved: number;
          lastSolvedAt: number;
          dayCounts: Map<string, number>;
        }
      >();

      for (const entry of allProgress) {
        const solvedAt = entry.progress.solvedAt;
        if (!solvedAt || solvedAt < cutoff) continue;
        const spec = labMap.get(entry.labId);
        if (!spec) continue;
        if (topicFilter && topicForLab(spec).slug !== topicFilter) continue;

        const diff = difficultyForLab(spec);
        const pts = DIFFICULTY_POINTS[diff];
        let agg = byUser.get(entry.uid);
        if (!agg) {
          agg = {
            points: 0,
            solvedCount: 0,
            apprenticeSolved: 0,
            practitionerSolved: 0,
            expertSolved: 0,
            lastSolvedAt: 0,
            dayCounts: new Map(),
          };
          byUser.set(entry.uid, agg);
        }
        agg.points += pts;
        agg.solvedCount += 1;
        if (diff === 'apprentice') agg.apprenticeSolved += 1;
        else if (diff === 'practitioner') agg.practitionerSolved += 1;
        else agg.expertSolved += 1;
        if (solvedAt > agg.lastSolvedAt) agg.lastSolvedAt = solvedAt;
        const dk = dayKeyUtc(solvedAt);
        agg.dayCounts.set(dk, (agg.dayCounts.get(dk) ?? 0) + 1);
      }

      const ranked = users
        .filter((u) => !u.disabled && u.showOnLeaderboard !== false)
        .map((u) => {
          const agg = byUser.get(u.id);
          const points = agg?.points ?? 0;
          const solvedCount = agg?.solvedCount ?? 0;
          const { currentStreak } = computeStreaks(agg?.dayCounts ?? new Map());
          const { current: tier } = tierForPoints(points);
          return {
            uid: u.id,
            name: u.name,
            handle: u.handle ?? null,
            points,
            solvedCount,
            apprenticeSolved: agg?.apprenticeSolved ?? 0,
            practitionerSolved: agg?.practitionerSolved ?? 0,
            expertSolved: agg?.expertSolved ?? 0,
            streak: currentStreak,
            rankTier: tier.name,
            tierBadge: tier.badge,
            lastSolvedAt: agg?.lastSolvedAt || null,
            isMe: u.id === meUid,
          };
        })
        .sort(
          (a, b) =>
            b.points - a.points ||
            b.solvedCount - a.solvedCount ||
            (a.lastSolvedAt ?? Infinity) - (b.lastSolvedAt ?? Infinity) ||
            a.name.localeCompare(b.name),
        )
        .map((row, idx) => ({ rank: idx + 1, ...row }));

      const me = ranked.find((x) => x.isMe) ?? null;
      res.json({
        window: windowParam,
        topic: topicFilter || null,
        totalRanked: ranked.length,
        entries: ranked.slice(0, 100),
        me,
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

      const [pairs, bookmarks, existingCerts, submissions, events, allUsers, allProgress] =
        await Promise.all([
          Promise.all(visible.map(async (l) => ({ l, p: await store.getProgress(uid, l.id) }))),
          store.listBookmarks(uid),
          store.listCertificates(uid),
          store.listSubmissions({ uid, limit: 200 }),
          store.listEvents(500),
          store.listUsers(),
          store.listAllProgress(),
        ]);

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
          const pts = DIFFICULTY_POINTS[diff];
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

      // Build 84-day (12-week) activity heatmap from solve events + submissions + launches
      const dayCounts = new Map<string, number>();
      for (const s of solveHistory) {
        const dk = dayKeyUtc(s.solvedAt);
        dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 2);
      }
      for (const sub of submissions) {
        const dk = dayKeyUtc(sub.ts);
        dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
      }
      for (const ev of events) {
        if (ev.uid === uid && (ev.type === 'launch' || ev.type === 'solve')) {
          const dk = dayKeyUtc(ev.ts);
          dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
        }
      }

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

      // Achievement Badges
      const uniqueTopicsSolved = [...topicAgg.values()].filter((t) => t.solved > 0).length;
      const badges = [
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
          unlocked: tierBreakdown.apprentice.solved >= 5,
          progress: `${Math.min(tierBreakdown.apprentice.solved, 5)}/5`,
        },
        {
          id: 'practitioner-pro',
          title: 'Practitioner Operator',
          description: 'Solve 5 Practitioner-tier labs.',
          unlocked: tierBreakdown.practitioner.solved >= 5,
          progress: `${Math.min(tierBreakdown.practitioner.solved, 5)}/5`,
        },
        {
          id: 'expert-breaker',
          title: 'Expert Breaker',
          description: 'Solve an Expert-tier lab.',
          unlocked: tierBreakdown.expert.solved >= 1,
          progress: `${Math.min(tierBreakdown.expert.solved, 1)}/1`,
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
          unlocked: certMap.size >= 1,
          progress: `${Math.min(certMap.size, 1)}/1`,
        },
        {
          id: 'academy-finisher',
          title: 'Academy Completionist',
          description: 'Solve 15 or more live Try2AT labs.',
          unlocked: solvedCount >= 15,
          progress: `${Math.min(solvedCount, 15)}/15`,
        },
      ];

      // Compute rank position among all opted-in users
      const labMap = new Map(visible.map((l) => [l.id, l]));
      const scores = new Map<string, number>();
      for (const u of allUsers) {
        if (!u.disabled && u.showOnLeaderboard !== false) scores.set(u.id, 0);
      }
      for (const entry of allProgress) {
        if (!entry.progress.solvedAt) continue;
        if (!scores.has(entry.uid)) continue;
        const spec = labMap.get(entry.labId);
        if (!spec) continue;
        scores.set(
          entry.uid,
          (scores.get(entry.uid) ?? 0) + DIFFICULTY_POINTS[difficultyForLab(spec)],
        );
      }
      const sortedScores = [...scores.entries()].sort((a, b) => b[1] - a[1]);
      const rankIdx = sortedScores.findIndex(([id]) => id === uid);
      const rankPosition = rankIdx >= 0 ? rankIdx + 1 : null;

      // Deterministic Daily Featured Lab (rotates daily across live labs)
      const dayNum = Math.floor(now / 86_400_000);
      const dailyFeaturedLab = visible.length > 0 ? visible[dayNum % visible.length] : null;

      const { current: rankTier, next: nextTier, pointsToNext } = tierForPoints(totalPoints);

      res.json({
        totalPoints,
        rankTier: rankTier.name,
        tierBadge: rankTier.badge,
        nextTier: nextTier?.name ?? null,
        pointsToNext,
        rankPosition,
        totalRankedUsers: sortedScores.length,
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
      labs.get(labId);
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
