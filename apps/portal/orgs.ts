/**
 * @module apps/portal/orgs
 *
 * B2B Organizations, Cohorts, Lab Assignments, Private Org Leaderboard,
 * OWASP Skill Matrix, RFC-4180 Formula-Safe CISO CSV Reporting, and Enterprise SCIM helpers.
 */
import { createHash, randomBytes } from 'node:crypto';
import { safeEqual } from '../../core/crypto.ts';
import type {
  OrganizationAssignment,
  OrganizationMember,
  OrganizationRecord,
  OrganizationSsoConfig,
  PortalStore,
  ProgressEntry,
  User,
} from '../../core/store.ts';
import type { LabsService } from './labs-service.ts';
import { difficultyForLab } from './ranking.ts';

export interface OrgSeatUsage {
  used: number;
  limit: number;
  remaining: number;
  utilizationPct: number;
}

export interface OrgLeaderboardRow {
  rank: number;
  uid: string;
  displayName: string;
  role: OrganizationMember['role'];
  cohortId: string | null;
  solvedCount: number;
  points: number;
  activeMinutes: number;
  lastSolvedAt: number | null;
}

export interface OrgOwaspSkillRow {
  topic: string;
  totalLabs: number;
  memberSolves: number;
  possibleSolves: number;
  coveragePct: number;
}

export interface OrgAssignmentMemberProgress {
  uid: string;
  displayName: string;
  completedLabIds: string[];
  completedCount: number;
  totalLabs: number;
  completionPct: number;
}

export interface OrgAssignmentView extends OrganizationAssignment {
  labLinks: { id: string; title: string; status: 'open' | 'hidden' | 'unavailable' }[];
  averageCompletionPct: number;
  completedMembersCount: number;
  totalMembersCount: number;
  memberProgress: OrgAssignmentMemberProgress[];
}

export const ORG_SSO_SECRET_CONTEXT = 'try2at-org-sso-secret-v1';

/** Derive a per-organization AES-256-GCM key context so ciphertexts cannot be transplanted across orgs. */
export function orgSsoSecretContext(orgId: string): string {
  return `${ORG_SSO_SECRET_CONTEXT}:${orgId}`;
}

export interface SanitizedOrganizationSsoConfig extends Omit<
  OrganizationSsoConfig,
  'oidcClientSecretEnc'
> {
  hasOidcClientSecret: boolean;
}

export interface SanitizedOrganization {
  id: string;
  name: string;
  slug: string;
  ownerUid: string;
  seatLimit: number;
  ssoDomain: string | null;
  ssoConfig: SanitizedOrganizationSsoConfig | null;
  scimEnabled: boolean;
  scimTokenPrefix: string | null;
  members: OrganizationMember[];
  cohorts: OrganizationRecord['cohorts'];
  assignments: OrganizationRecord['assignments'];
  createdAt: number;
  updatedAt: number;
}

const FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/;

/** Hash a SCIM bearer token using SHA-256 hex (never store plaintext tokens). */
export function hashScimToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

/** Generate a new high-entropy SCIM 2.0 bearer token (`scim_<48-hex>`). */
export function generateScimToken(): {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const rawToken = `scim_${randomBytes(24).toString('hex')}`;
  return {
    rawToken,
    tokenHash: hashScimToken(rawToken),
    tokenPrefix: rawToken.slice(0, 12),
  };
}

/** Constant-time verification of an incoming SCIM bearer token against the stored hash. */
export function verifyScimBearerToken(
  authHeader: string | undefined,
  expectedHash: string | undefined,
): boolean {
  if (!authHeader || !expectedHash) return false;
  const m = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!m) return false;
  const candidateHash = hashScimToken(m[1]);
  return safeEqual(candidateHash, expectedHash);
}

/** Strip encrypted OIDC client secret ciphertext before returning SSO config to API clients. */
export function sanitizeSsoConfig(
  ssoConfig: OrganizationSsoConfig | undefined,
): SanitizedOrganizationSsoConfig | null {
  if (!ssoConfig) return null;
  const { oidcClientSecretEnc, ...rest } = ssoConfig;
  return {
    ...rest,
    hasOidcClientSecret: Boolean(oidcClientSecretEnc),
  };
}

/** Strip secret hashes & encrypted SSO secrets before returning organization records to API clients. */
export function sanitizeOrganization(org: OrganizationRecord): SanitizedOrganization {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    ownerUid: org.ownerUid,
    seatLimit: org.seatLimit,
    ssoDomain: org.ssoDomain ?? org.ssoConfig?.allowedDomain ?? null,
    ssoConfig: sanitizeSsoConfig(org.ssoConfig),
    scimEnabled: Boolean(org.scimTokenHash),
    scimTokenPrefix: org.scimTokenPrefix ?? null,
    members: org.members.map((m) => ({ ...m })),
    cohorts: org.cohorts.map((c) => ({ ...c })),
    assignments: org.assignments.map((a) => ({ ...a, labIds: [...a.labIds] })),
    createdAt: org.createdAt,
    updatedAt: org.updatedAt,
  };
}

export function computeSeatUsage(org: OrganizationRecord): OrgSeatUsage {
  const used = org.members.length;
  const limit = Math.max(1, org.seatLimit);
  const remaining = Math.max(0, limit - used);
  const utilizationPct = Math.min(100, Math.round((used / limit) * 100));
  return { used, limit, remaining, utilizationPct };
}

/**
 * RFC-4180 CSV cell escaping with strict spreadsheet formula-injection neutralization
 * (OWASP CSV Injection defense: neutralizes leading =, +, -, @, TAB, CR).
 */
export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const neutralized = FORMULA_TRIGGER_RE.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

const DIFFICULTY_POINTS: Record<'apprentice' | 'practitioner' | 'expert', number> = {
  apprentice: 100,
  practitioner: 250,
  expert: 500,
};

async function collectOrgMemberContext(
  org: OrganizationRecord,
  store: PortalStore,
): Promise<{
  usersById: Map<string, User>;
  progressByUid: Map<string, ProgressEntry[]>;
}> {
  const usersById = new Map<string, User>();
  const progressByUid = new Map<string, ProgressEntry[]>();
  await Promise.all(
    org.members.map(async (m) => {
      const [u, prog] = await Promise.all([store.getUser(m.uid), store.listUserProgress(m.uid)]);
      if (u) usersById.set(m.uid, u);
      progressByUid.set(m.uid, prog);
    }),
  );
  return { usersById, progressByUid };
}

function resolveMemberName(member: OrganizationMember, user: User | undefined): string {
  return member.displayName?.trim() || user?.name?.trim() || member.email || member.uid;
}

/** Compute private org-only leaderboard, OWASP skill matrix, and assignment completion metrics. */
export async function buildOrgAnalytics(
  org: OrganizationRecord,
  store: PortalStore,
  labs: LabsService,
): Promise<{
  seatUsage: OrgSeatUsage;
  leaderboard: OrgLeaderboardRow[];
  owaspSkillMatrix: OrgOwaspSkillRow[];
  assignments: OrgAssignmentView[];
  totalLiveLabs: number;
}> {
  const visibleLabs = labs.visible();
  const labById = new Map(visibleLabs.map((l) => [l.id, l]));
  const catalogById = new Map(labs.allCatalogSpecs().map((lab) => [lab.id, lab]));
  const { usersById, progressByUid } = await collectOrgMemberContext(org, store);

  // Private org-only leaderboard
  const leaderboard: OrgLeaderboardRow[] = org.members.map((member) => {
    const user = usersById.get(member.uid);
    const entries = progressByUid.get(member.uid) ?? [];
    let solvedCount = 0;
    let points = 0;
    let activeMinutes = 0;
    let lastSolvedAt: number | null = null;
    for (const entry of entries) {
      activeMinutes += entry.progress.activeMinutes ?? 0;
      if (entry.progress.solvedAt) {
        solvedCount += 1;
        const spec = labById.get(entry.labId);
        const diff = spec ? difficultyForLab(spec) : 'apprentice';
        points += DIFFICULTY_POINTS[diff];
        if (!lastSolvedAt || entry.progress.solvedAt > lastSolvedAt) {
          lastSolvedAt = entry.progress.solvedAt;
        }
      }
    }
    return {
      rank: 0,
      uid: member.uid,
      displayName: resolveMemberName(member, user),
      role: member.role,
      cohortId: member.cohortId ?? null,
      solvedCount,
      points,
      activeMinutes: Math.round(activeMinutes),
      lastSolvedAt,
    };
  });

  leaderboard.sort(
    (a, b) =>
      b.points - a.points ||
      b.solvedCount - a.solvedCount ||
      (a.lastSolvedAt ?? Number.MAX_SAFE_INTEGER) - (b.lastSolvedAt ?? Number.MAX_SAFE_INTEGER) ||
      a.displayName.localeCompare(b.displayName),
  );
  leaderboard.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  // OWASP / vulnerability topic coverage matrix across org members
  const topicLabs = new Map<string, Set<string>>();
  for (const lab of visibleLabs) {
    const topic = (lab.tags?.[0] || `chapter-${lab.chapter}`).toLowerCase();
    let set = topicLabs.get(topic);
    if (!set) {
      set = new Set<string>();
      topicLabs.set(topic, set);
    }
    set.add(lab.id);
  }

  const memberCount = Math.max(1, org.members.length);
  const owaspSkillMatrix: OrgOwaspSkillRow[] = [...topicLabs.entries()]
    .map(([topic, labSet]) => {
      let memberSolves = 0;
      for (const member of org.members) {
        const entries = progressByUid.get(member.uid) ?? [];
        for (const e of entries) {
          if (e.progress.solvedAt && labSet.has(e.labId)) {
            memberSolves += 1;
          }
        }
      }
      const possibleSolves = labSet.size * memberCount;
      const coveragePct =
        possibleSolves > 0 ? Math.round((memberSolves / possibleSolves) * 100) : 0;
      return {
        topic,
        totalLabs: labSet.size,
        memberSolves,
        possibleSolves,
        coveragePct,
      };
    })
    .sort((a, b) => b.coveragePct - a.coveragePct || a.topic.localeCompare(b.topic));

  // Per-assignment completion percentages per member
  const assignableLabIds = new Set(labs.assignmentCatalog().map((lab) => lab.id));
  const assignments: OrgAssignmentView[] = org.assignments.map((assignment) => {
    const targetMembers = assignment.cohortId
      ? org.members.filter((m) => m.cohortId === assignment.cohortId)
      : org.members;
    const totalLabs = Math.max(1, assignment.labIds.length);
    const memberProgress: OrgAssignmentMemberProgress[] = targetMembers.map((member) => {
      const user = usersById.get(member.uid);
      const entries = progressByUid.get(member.uid) ?? [];
      const solvedSet = new Set(
        entries.filter((e) => Boolean(e.progress.solvedAt)).map((e) => e.labId),
      );
      const completedLabIds = assignment.labIds.filter((id) => solvedSet.has(id));
      const completionPct = Math.round((completedLabIds.length / totalLabs) * 100);
      return {
        uid: member.uid,
        displayName: resolveMemberName(member, user),
        completedLabIds,
        completedCount: completedLabIds.length,
        totalLabs: assignment.labIds.length,
        completionPct,
      };
    });

    const averageCompletionPct =
      memberProgress.length > 0
        ? Math.round(
            memberProgress.reduce((sum, mp) => sum + mp.completionPct, 0) / memberProgress.length,
          )
        : 0;
    const completedMembersCount = memberProgress.filter((mp) => mp.completionPct === 100).length;

    return {
      ...assignment,
      labIds: [...assignment.labIds],
      labLinks: assignment.labIds.map((id) => ({
        id,
        title: catalogById.get(id)?.title ?? id,
        status: assignableLabIds.has(id) ? 'open' : labs.isHidden(id) ? 'hidden' : 'unavailable',
      })),
      averageCompletionPct,
      completedMembersCount,
      totalMembersCount: memberProgress.length,
      memberProgress,
    };
  });

  return {
    seatUsage: computeSeatUsage(org),
    leaderboard,
    owaspSkillMatrix,
    assignments,
    totalLiveLabs: visibleLabs.length,
  };
}

/** Generate RFC-4180 + formula-injection safe CISO / Instructor OWASP skill report CSV. */
export async function generateOrgCisoReportCsv(
  org: OrganizationRecord,
  store: PortalStore,
  labs: LabsService,
): Promise<string> {
  const visibleLabs = labs.visible();
  const labById = new Map(visibleLabs.map((l) => [l.id, l]));
  const cohortNameById = new Map(org.cohorts.map((c) => [c.id, c.name]));
  const analytics = await buildOrgAnalytics(org, store, labs);
  const { usersById, progressByUid } = await collectOrgMemberContext(org, store);

  const header = [
    'Organization',
    'Member UID',
    'Display Name',
    'Role',
    'Cohort',
    'Labs Solved',
    'Total Live Labs',
    'Completion %',
    'Points',
    'OWASP Topics Covered',
    'Assignment Avg %',
    'Last Solved ISO',
  ];

  const rows: string[] = [header.map(escapeCsvCell).join(',')];

  for (const row of analytics.leaderboard) {
    const member = org.members.find((m) => m.uid === row.uid);
    const user = usersById.get(row.uid);
    const entries = progressByUid.get(row.uid) ?? [];
    const topicsCovered = new Set<string>();
    for (const e of entries) {
      if (e.progress.solvedAt) {
        const spec = labById.get(e.labId);
        if (spec?.tags?.[0]) topicsCovered.add(spec.tags[0]);
      }
    }

    const memberAssignPcts: number[] = [];
    for (const a of analytics.assignments) {
      const mp = a.memberProgress.find((p) => p.uid === row.uid);
      if (mp) memberAssignPcts.push(mp.completionPct);
    }
    const assignAvg =
      memberAssignPcts.length > 0
        ? Math.round(memberAssignPcts.reduce((s, v) => s + v, 0) / memberAssignPcts.length)
        : 0;

    const completionPct =
      analytics.totalLiveLabs > 0
        ? Math.round((row.solvedCount / analytics.totalLiveLabs) * 100)
        : 0;

    const cohortName = member?.cohortId
      ? (cohortNameById.get(member.cohortId) ?? member.cohortId)
      : 'Unassigned';
    const displayName = member ? resolveMemberName(member, user) : row.displayName;

    rows.push(
      [
        org.name,
        row.uid,
        displayName,
        row.role,
        cohortName,
        row.solvedCount,
        analytics.totalLiveLabs,
        `${completionPct}%`,
        row.points,
        [...topicsCovered].sort().join('; '),
        `${assignAvg}%`,
        row.lastSolvedAt ? new Date(row.lastSolvedAt).toISOString() : '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return `${rows.join('\r\n')}\r\n`;
}
