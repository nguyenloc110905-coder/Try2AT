import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { Response } from 'express';
import type { LabSpec } from '@try2at/lab-contract';
import { normalizeFlag, verifyFlag } from '../../core/crypto.ts';
import { touch } from '../../core/hints.ts';
import type {
  Certificate,
  ExamAttemptRecord,
  ExamStageRecord,
  ExamStatus,
  ExamTierId,
  PortalStore,
} from '../../core/store.ts';
import type { Config } from './config.ts';
import { checkExamAccess, shouldEnforceEntitlements } from './entitlements.ts';
import { getVoucherSku } from './billing.ts';
import { HttpError, checkRateLimit } from './http.ts';
import type { LabProxyRequestInput, LabsService } from './labs-service.ts';
import { type Difficulty, difficultyForLab } from './ranking.ts';

export type { ExamAttemptRecord, ExamStageRecord, ExamStatus, ExamTierId };

export interface ExamTierDef {
  id: ExamTierId;
  code: 'TCWA' | 'TCWP' | 'TCAE';
  title: string;
  shortTitle: string;
  durationMinutes: number;
  stageCount: number;
  difficultyLabel: string;
  difficultyMix: Difficulty[];
  passThresholdPct: number;
  summary: string;
  rules: string[];
  badgeTone: 'associate' | 'practitioner' | 'expert';
}

export const EXAM_TIERS: readonly ExamTierDef[] = [
  {
    id: 'tcwa',
    code: 'TCWA',
    title: 'Try2AT Certified Web Associate (TCWA)',
    shortTitle: 'Certified Web Associate',
    durationMinutes: 45,
    stageCount: 2,
    difficultyLabel: 'Spark – Blade',
    difficultyMix: ['apprentice', 'practitioner'],
    passThresholdPct: 100,
    summary:
      'Prove core web exploitation fluency across 2 live targets drawn from Spark and Blade modules under strict exam conditions.',
    rules: [
      '45-minute live countdown timer begins immediately upon launch.',
      '2 randomized live targets — 100% pass threshold (2/2 flags required).',
      'Zero hints, zero vulnerability tags, and zero writeups while active.',
      'Instant PDF 1.4 Official Certificate and public verification URL upon pass.',
    ],
    badgeTone: 'associate',
  },
  {
    id: 'tcwp',
    code: 'TCWP',
    title: 'Try2AT Certified Web Practitioner (TCWP)',
    shortTitle: 'Certified Web Practitioner',
    durationMinutes: 90,
    stageCount: 3,
    difficultyLabel: 'Blade – Phantom',
    difficultyMix: ['practitioner', 'expert'],
    passThresholdPct: 100,
    summary:
      'Practical certification testing real-world vulnerability discovery and exploitation across 3 live targets drawn from Blade and Phantom modules.',
    rules: [
      '90-minute zero-hint timed exam across 3 distinct randomized targets.',
      'Blade–Phantom difficulty mix — 100% pass threshold (3/3 flags).',
      'Hints, tags, and writeups are cryptographically gated until exam ends.',
      'Official Try2AT TCWP PDF credential issued automatically on completion.',
    ],
    badgeTone: 'practitioner',
  },
  {
    id: 'tcae',
    code: 'TCAE',
    title: 'Try2AT Certified AppSec Expert (TCAE)',
    shortTitle: 'Certified AppSec Expert',
    durationMinutes: 120,
    stageCount: 4,
    difficultyLabel: 'Multi-Chapter Phantom',
    difficultyMix: ['expert', 'practitioner'],
    passThresholdPct: 100,
    summary:
      'Flagship senior offensive security exam spanning 4 live multi-chapter targets covering access control, authentication, business logic, path traversal, CORS, and API authorization flaws.',
    rules: [
      '120-minute endurance assessment spanning multiple vulnerability domains.',
      '4 randomized live targets across distinct chapters — 100% pass rule (4/4).',
      'Full Split-Screen HTTP Forge workspace available with zero hint access.',
      'Highest Try2AT practical credential with permanent public verification.',
    ],
    badgeTone: 'expert',
  },
] as const;

export function getExamTier(tierId: string): ExamTierDef | undefined {
  return EXAM_TIERS.find((t) => t.id === tierId);
}

export const EXAM_DOMAIN_LABELS: Readonly<Record<string, string>> = {
  'ch90-exam-catalog': 'API Discovery & Schema Audit',
  'ch90-exam-registry': 'MCP & Tool Authorization',
  'ch90-exam-directory': 'Access Control & Directory Scope',
  'ch90-exam-graphql': 'GraphQL Security',
  'ch90-exam-router': 'Service Routing & Egress',
  'ch90-exam-rag': 'AI/RAG Clearance Control',
};

/**
 * Mask internal `ch90-exam-*` slugs into human-readable competency domain labels so raw exam
 * target IDs never leak onto public `/verify/[certId]` pages or post-exam dead lab links.
 */
export function maskCertificateLabId(labId: string): string {
  if (labId in EXAM_DOMAIN_LABELS) {
    return EXAM_DOMAIN_LABELS[labId]!;
  }
  if (labId.startsWith('ch90-exam-')) {
    return 'Practical Assessment Stage';
  }
  return labId;
}

export interface ExamStageView {
  stageIndex: number;
  stageToken: string;
  label: string;
  labId?: string;
  labTitle?: string;
  examOnly?: boolean;
  domainLabel?: string;
  launched: boolean;
  solved: boolean;
  solvedAt: number | null;
  attempts: number;
  workspaceUrl: string;
}

export interface ExamAttemptView {
  id: string;
  tierId: ExamTierId;
  tierCode: 'TCWA' | 'TCWP' | 'TCAE';
  tierTitle: string;
  status: ExamStatus;
  startedAt: number;
  expiresAt: number;
  finishedAt: number | null;
  durationMinutes: number;
  remainingSeconds: number;
  durationSeconds: number | null;
  solvedCount: number;
  totalStages: number;
  scorePct: number;
  certificateId: string | null;
  isStaffPractice?: boolean;
  pdfUrl: string | null;
  verifyUrl: string | null;
  stages: ExamStageView[];
}

export interface ExamTierOverview extends ExamTierDef {
  access: {
    voucherCount: number | null;
    blockedBy: 'voucher_required' | 'retake_cooldown' | null;
  };
  earnedCertificateId: string | null;
  earnedAt: number | null;
  pdfUrl: string | null;
  verifyUrl: string | null;
}

export interface ExamHistoryItem {
  id: string;
  tierId: ExamTierId;
  tierCode: 'TCWA' | 'TCWP' | 'TCAE';
  tierTitle: string;
  status: ExamStatus;
  startedAt: number;
  expiresAt: number;
  finishedAt: number | null;
  durationMinutes: number;
  durationSeconds: number | null;
  solvedCount: number;
  totalStages: number;
  scorePct: number;
  certificateId: string | null;
  isStaffPractice?: boolean;
  pdfUrl: string | null;
  verifyUrl: string | null;
}

export interface ExamOverviewResponse {
  tiers: ExamTierOverview[];
  activeAttempt: ExamAttemptView | null;
  history: ExamHistoryItem[];
}

function examCertCode(uid: string, tier: ExamTierDef): string {
  const digest = createHash('sha256').update(`${uid}:exam-${tier.id}:try2at-v1`).digest('hex');
  return `T2A-${tier.code}-${digest.slice(0, 8).toUpperCase()}`;
}

function cryptoShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Draw N distinct verified live labs for a certification tier, prioritizing dedicated
 * `examOnly: true` assessment targets while respecting difficulty mix and preferring
 * distinct chapters so every exam covers broad practical attack surfaces.
 */
export function selectLabsForTier(tier: ExamTierDef, availableLabs: readonly LabSpec[]): LabSpec[] {
  const pool = cryptoShuffle(availableLabs);
  if (pool.length < tier.stageCount) {
    throw new HttpError(
      503,
      `Not enough verified live labs available to start ${tier.code} (need ${tier.stageCount}, found ${pool.length}).`,
      'exam_insufficient_labs',
    );
  }

  const byDiff: Record<Difficulty, LabSpec[]> = {
    apprentice: [],
    practitioner: [],
    expert: [],
  };
  for (const lab of pool) {
    byDiff[difficultyForLab(lab)].push(lab);
  }

  const chosen: LabSpec[] = [];
  const chosenIds = new Set<string>();
  const usedChapters = new Set<number>();

  const tryPickFrom = (candidates: LabSpec[], preferNewChapter: boolean): boolean => {
    const remaining = candidates.filter((c) => !chosenIds.has(c.id));
    const examOnly = remaining.filter((c) => Boolean(c.examOnly));
    const standard = remaining.filter((c) => !c.examOnly);
    const orderGroup = (group: LabSpec[]) =>
      preferNewChapter
        ? [
            ...group.filter((c) => !usedChapters.has(c.chapter)),
            ...group.filter((c) => usedChapters.has(c.chapter)),
          ]
        : group;
    const ordered = [...orderGroup(examOnly), ...orderGroup(standard)];
    const pick = ordered[0];
    if (!pick) return false;
    chosen.push(pick);
    chosenIds.add(pick.id);
    usedChapters.add(pick.chapter);
    return true;
  };

  if (tier.id === 'tcwa') {
    // 2 stages: Spark + Blade mix
    tryPickFrom(byDiff.apprentice, true);
    tryPickFrom(byDiff.practitioner, true);
  } else if (tier.id === 'tcwp') {
    // 3 stages: Blade–Phantom mix
    tryPickFrom(byDiff.practitioner, true);
    tryPickFrom(byDiff.expert, true);
    tryPickFrom([...byDiff.practitioner, ...byDiff.expert], true);
  } else {
    // TCAE (4 stages): Multi-chapter Expert + Practitioner spread
    tryPickFrom(byDiff.expert, true);
    tryPickFrom(byDiff.practitioner, true);
    tryPickFrom([...byDiff.expert, ...byDiff.practitioner], true);
    tryPickFrom(pool, true);
  }

  // Fallback fill to guarantee exact stageCount distinct labs (preferring new chapters first)
  while (chosen.length < tier.stageCount) {
    if (!tryPickFrom(pool, true)) break;
  }

  return cryptoShuffle(chosen);
}

export interface ExamServiceOptions {
  now?: () => number;
  file?: string;
}

export class ExamService {
  private readonly clock: () => number;

  constructor(
    private readonly store: PortalStore,
    private readonly labs: LabsService,
    private readonly cfg: Config,
    opts?: ExamServiceOptions,
  ) {
    this.clock = opts?.now ?? (() => Date.now());
  }

  private now(): number {
    return this.clock();
  }

  private async syncExpiration(attempt: ExamAttemptRecord): Promise<ExamAttemptRecord> {
    const now = this.now();
    if (attempt.status === 'in_progress' && now > attempt.expiresAt) {
      attempt.status = 'expired';
      attempt.finishedAt = attempt.expiresAt;
      attempt.durationSeconds = Math.max(
        1,
        Math.round((attempt.expiresAt - attempt.startedAt) / 1000),
      );
      const solvedCount = attempt.stages.filter((s) => s.solved).length;
      attempt.scorePct = attempt.stages.length
        ? Math.round((solvedCount / attempt.stages.length) * 100)
        : 0;
      await this.store.saveExamAttempt(attempt);
    }
    return attempt;
  }

  private stageTokenFor(attempt: ExamAttemptRecord, stage: ExamStageRecord): string {
    if (stage.stageToken && /^stg_[0-9a-f]{16}$/i.test(stage.stageToken)) {
      return stage.stageToken;
    }
    return `stg_${createHash('sha256')
      .update(`${attempt.id}:${attempt.attemptSeed ?? ''}:${stage.stageIndex}`)
      .digest('hex')
      .slice(0, 16)}`;
  }

  private labMetaSafe(labId: string): { title?: string; examOnly: boolean; domainLabel?: string } {
    try {
      const spec = this.labs.get(labId);
      const examOnly = Boolean(spec.examOnly) || labId.startsWith('ch90-exam-');
      return {
        title: spec.title,
        examOnly,
        ...(examOnly ? { domainLabel: maskCertificateLabId(labId) } : {}),
      };
    } catch {
      const examOnly = labId.startsWith('ch90-exam-');
      return {
        examOnly,
        ...(examOnly ? { domainLabel: maskCertificateLabId(labId) } : {}),
      };
    }
  }

  private toView(attempt: ExamAttemptRecord): ExamAttemptView {
    const now = this.now();
    const solvedCount = attempt.stages.filter((s) => s.solved).length;
    const totalStages = attempt.stages.length;
    const scorePct = totalStages ? Math.round((solvedCount / totalStages) * 100) : 0;
    const isActive = attempt.status === 'in_progress';
    const remainingSeconds = isActive
      ? Math.max(0, Math.ceil((attempt.expiresAt - now) / 1000))
      : 0;
    const certId = attempt.certificateId;
    const isStaffPractice = Boolean(attempt.isStaffPractice);
    return {
      id: attempt.id,
      tierId: attempt.tierId,
      tierCode: attempt.tierCode,
      tierTitle: attempt.tierTitle,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      finishedAt: attempt.finishedAt,
      durationMinutes: attempt.durationMinutes,
      remainingSeconds,
      durationSeconds: attempt.durationSeconds,
      solvedCount,
      totalStages,
      scorePct,
      certificateId: certId,
      ...(isStaffPractice ? { isStaffPractice: true } : {}),
      pdfUrl:
        certId && !isStaffPractice ? `/api/certificates/${encodeURIComponent(certId)}/pdf` : null,
      verifyUrl: certId ? `/verify/${encodeURIComponent(certId)}` : null,
      // Strictly anonymized while active: OMIT labId & titles, expose only opaque stageToken (`stg_<16-hex>`).
      // Reveal labId & solved lab titles only after the exam finishes/passes/expires.
      stages: attempt.stages.map((s) => {
        const stageToken = this.stageTokenFor(attempt, s);
        if (isActive) {
          return {
            stageIndex: s.stageIndex,
            stageToken,
            label: s.label,
            launched: s.launched,
            solved: s.solved,
            solvedAt: s.solvedAt,
            attempts: s.attempts,
            workspaceUrl: `/labs/${encodeURIComponent(stageToken)}/workspace?exam=1&examAttempt=${encodeURIComponent(attempt.id)}&stage=${s.stageIndex}`,
          };
        }
        const meta = this.labMetaSafe(s.labId);
        return {
          stageIndex: s.stageIndex,
          stageToken,
          label: s.label,
          labId: s.labId,
          ...(meta.title ? { labTitle: meta.title } : {}),
          ...(meta.examOnly ? { examOnly: true, domainLabel: meta.domainLabel } : {}),
          launched: s.launched,
          solved: s.solved,
          solvedAt: s.solvedAt,
          attempts: s.attempts,
          workspaceUrl: meta.examOnly ? '' : `/labs/${encodeURIComponent(s.labId)}/workspace`,
        };
      }),
    };
  }

  private toHistoryItem(attempt: ExamAttemptRecord): ExamHistoryItem {
    const solvedCount = attempt.stages.filter((s) => s.solved).length;
    const totalStages = attempt.stages.length;
    const scorePct = totalStages ? Math.round((solvedCount / totalStages) * 100) : 0;
    const certId = attempt.certificateId;
    const isStaffPractice = Boolean(attempt.isStaffPractice);
    return {
      id: attempt.id,
      tierId: attempt.tierId,
      tierCode: attempt.tierCode,
      tierTitle: attempt.tierTitle,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      finishedAt: attempt.finishedAt,
      durationMinutes: attempt.durationMinutes,
      durationSeconds: attempt.durationSeconds,
      solvedCount,
      totalStages,
      scorePct,
      certificateId: certId,
      ...(isStaffPractice ? { isStaffPractice: true } : {}),
      pdfUrl:
        certId && !isStaffPractice ? `/api/certificates/${encodeURIComponent(certId)}/pdf` : null,
      verifyUrl: certId ? `/verify/${encodeURIComponent(certId)}` : null,
    };
  }

  /**
   * Resolve an opaque `stg_<16-hex>` token back to the learner's active exam stage & underlying `labId`.
   * Returns `null` if the exam is expired, closed, or belongs to a different learner.
   */
  async resolveStageToken(
    uid: string,
    token: string,
  ): Promise<{ attemptId: string; stageIndex: number; labId: string } | null> {
    if (!token.startsWith('stg_')) return null;
    const attempts = await this.store.listExamAttempts(uid);
    for (const attempt of attempts) {
      if (attempt.status !== 'in_progress') continue;
      await this.syncExpiration(attempt);
      if (attempt.status !== 'in_progress') continue;
      for (const stage of attempt.stages) {
        if (this.stageTokenFor(attempt, stage) === token) {
          return {
            attemptId: attempt.id,
            stageIndex: stage.stageIndex,
            labId: stage.labId,
          };
        }
      }
    }
    return null;
  }

  /**
   * Zero-Hint Exam Guard lookup: returns true iff the learner currently has an
   * unexpired `in_progress` practical exam containing `labId`.
   */
  async hasActiveExamForLab(uid: string, labId: string): Promise<boolean> {
    return (await this.activeExamLabIds(uid)).has(labId);
  }

  /** Every lab id in the learner's running exams, from a single `listExamAttempts` read. */
  async activeExamLabIds(uid: string): Promise<ReadonlySet<string>> {
    const ids = new Set<string>();
    for (const attempt of await this.store.listExamAttempts(uid)) {
      if (attempt.status !== 'in_progress') continue;
      await this.syncExpiration(attempt);
      if (attempt.status !== 'in_progress') continue;
      for (const stage of attempt.stages) ids.add(stage.labId);
    }
    return ids;
  }

  private async findActiveAttempt(uid: string): Promise<ExamAttemptRecord | null> {
    const attempts = await this.store.listExamAttempts(uid);
    for (const attempt of attempts) {
      if (attempt.status !== 'in_progress') continue;
      await this.syncExpiration(attempt);
      if (attempt.status === 'in_progress') return attempt;
    }
    return null;
  }

  private async issueExamCertificate(
    uid: string,
    tier: ExamTierDef,
    attempt: ExamAttemptRecord,
    issuedAt: number,
  ): Promise<Certificate> {
    const pathId = `exam-${tier.id}`;
    const existing = (await this.store.listCertificates(uid)).find((c) => c.pathId === pathId);
    const caller = await this.store.getUser(uid);
    const isStaffPractice = Boolean(attempt.isStaffPractice || caller?.role === 'staff');
    const cert: Certificate = {
      id: existing?.id ?? examCertCode(uid, tier),
      uid,
      pathId,
      pathTitle: tier.title,
      issuedAt: existing?.issuedAt ?? issuedAt,
      solvedLabIds: attempt.stages.map((s) => s.labId),
      ...(isStaffPractice ? { isStaffPractice: true } : {}),
      // Only an operator restores a revoked certificate; passing again must not do it silently.
      ...(existing?.revoked
        ? {
            revoked: true,
            ...(existing.revokedAt ? { revokedAt: existing.revokedAt } : {}),
            ...(existing.revokedReason ? { revokedReason: existing.revokedReason } : {}),
          }
        : {}),
    };
    await this.store.putCertificate(cert);
    return cert;
  }

  async overview(uid: string): Promise<ExamOverviewResponse> {
    const [rawAttempts, certs, user, entitlement] = await Promise.all([
      this.store.listExamAttempts(uid),
      this.store.listCertificates(uid),
      this.store.getUser(uid),
      this.store.getEntitlement(uid),
    ]);
    const allAttempts = await Promise.all(rawAttempts.map((a) => this.syncExpiration(a)));
    const active = allAttempts.find((a) => a.status === 'in_progress') ?? null;
    const certByPath = new Map(certs.map((c) => [c.pathId, c]));
    const now = this.now();

    const tiers: ExamTierOverview[] = EXAM_TIERS.map((tier) => {
      const cert = certByPath.get(`exam-${tier.id}`) ?? null;
      const access = checkExamAccess(entitlement, tier.id, now, { userRole: user?.role });
      const cooldownMs = (getVoucherSku(tier.id)?.retakeCooldownHours ?? 0) * 3_600_000;
      const waiting =
        shouldEnforceEntitlements(user?.role) &&
        allAttempts.some(
          (attempt) =>
            attempt.tierId === tier.id &&
            (attempt.status === 'failed' || attempt.status === 'expired') &&
            attempt.finishedAt !== null &&
            attempt.finishedAt + cooldownMs > now,
        );
      return {
        ...tier,
        access: {
          voucherCount: access.ok && access.bypassed ? null : (entitlement?.vouchers[tier.id] ?? 0),
          blockedBy: waiting ? 'retake_cooldown' : access.ok ? null : access.code,
        },
        earnedCertificateId: cert?.id ?? null,
        earnedAt: cert?.issuedAt ?? null,
        pdfUrl:
          cert && !cert.isStaffPractice
            ? `/api/certificates/${encodeURIComponent(cert.id)}/pdf`
            : null,
        verifyUrl: cert ? `/verify/${encodeURIComponent(cert.id)}` : null,
      };
    });

    const history = allAttempts
      .filter((a) => a.status !== 'in_progress')
      .map((a) => this.toHistoryItem(a));

    return {
      tiers,
      activeAttempt: active ? this.toView(active) : null,
      history,
    };
  }

  async start(uid: string, tierId: string, requestId?: string): Promise<ExamAttemptView> {
    const tier = getExamTier(tierId);
    if (!tier) {
      throw new HttpError(400, 'Invalid certification exam tier.', 'invalid_exam_tier');
    }

    const user = await this.store.getUser(uid);
    if (this.cfg.requireRulesAcceptance) {
      if (!user?.rulesAcceptedAt) {
        throw new HttpError(
          403,
          'You must accept the Academy Rules of Engagement (/rules) before starting an exam.',
          'rules_not_accepted',
        );
      }
    }

    const attemptId = requestId
      ? `exam_${tier.id}_${createHash('sha256').update(`${uid}:${requestId}`).digest('hex').slice(0, 32)}`
      : `exam_${tier.id}_${randomBytes(8).toString('hex')}`;
    const replay = requestId ? await this.store.getExamAttempt(attemptId) : null;
    if (replay?.uid === uid) return this.toView(replay);
    const active = await this.findActiveAttempt(uid);
    if (active) {
      throw new HttpError(
        409,
        `You already have an active ${active.tierCode} exam in progress. Resume or end it before starting a new exam.`,
        'exam_already_active',
        {
          activeAttemptId: active.id,
          tierId: active.tierId,
          expiresAt: active.expiresAt,
        },
      );
    }

    const now = this.now();
    const enforceEntitlements = shouldEnforceEntitlements(user?.role);
    if (enforceEntitlements) {
      const entitlement = await this.store.getEntitlement(uid);
      const access = checkExamAccess(entitlement, tier.id, now, { userRole: user?.role });
      if (!access.ok) {
        throw new HttpError(
          access.status,
          access.error,
          access.code,
          access.retryAfterSeconds ? { retryAfterSeconds: access.retryAfterSeconds } : undefined,
        );
      }
    }

    const pickedLabs = selectLabsForTier(tier, this.labs.listExamPool());

    const attemptSeed = randomBytes(16).toString('hex');
    const isStaffPractice = user?.role === 'staff';
    const record: ExamAttemptRecord = {
      id: attemptId,
      uid,
      tierId: tier.id,
      tierCode: tier.code,
      tierTitle: tier.title,
      durationMinutes: tier.durationMinutes,
      attemptSeed,
      status: 'in_progress',
      startedAt: now,
      expiresAt: now + tier.durationMinutes * 60_000,
      finishedAt: null,
      durationSeconds: null,
      scorePct: 0,
      certificateId: null,
      ...(isStaffPractice ? { isStaffPractice: true } : {}),
      stages: pickedLabs.map((lab, idx) => ({
        stageIndex: idx,
        stageToken: `stg_${createHash('sha256')
          .update(`${attemptId}:${attemptSeed}:${idx}:${randomBytes(8).toString('hex')}`)
          .digest('hex')
          .slice(0, 16)}`,
        label: `Stage ${idx + 1} — Live Target`,
        labId: lab.id,
        launched: false,
        solved: false,
        solvedAt: null,
        attempts: 0,
      })),
    };

    const cooldownMs = (getVoucherSku(tier.id)?.retakeCooldownHours ?? 0) * 3_600_000;
    const saved = await this.store.startExamAttemptAtomic(record, enforceEntitlements, cooldownMs);
    if (saved.status === 'replayed') return this.toView(saved.attempt);
    if (saved.status === 'active')
      throw new HttpError(409, 'An exam is already in progress.', 'exam_already_active', {
        activeAttemptId: saved.attempt.id,
      });
    if (saved.status === 'voucher_required')
      throw new HttpError(
        402,
        `A valid ${tier.code} exam voucher is required.`,
        'voucher_required',
      );
    if (saved.status === 'retake_cooldown')
      throw new HttpError(429, 'Exam retake cooldown is active.', 'retake_cooldown');
    await this.store.addAuditLog?.({
      uid,
      action: 'exam_started',
      targetId: record.id,
      metadata: {
        tierId: tier.id,
        tierCode: tier.code,
        stageCount: record.stages.length,
        durationMinutes: tier.durationMinutes,
      },
      createdAt: now,
    });

    return this.toView(record);
  }

  async getAttempt(uid: string, attemptId: string): Promise<ExamAttemptView> {
    const attempt = await this.store.getExamAttempt(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    await this.syncExpiration(attempt);
    return this.toView(attempt);
  }

  async launchStage(uid: string, attemptId: string, stageIndex: number, res?: Response) {
    const attempt = await this.store.getExamAttempt(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    await this.syncExpiration(attempt);
    if (attempt.status === 'expired') {
      throw new HttpError(
        410,
        'This certification exam has expired. Targets can no longer be launched.',
        'exam_expired',
      );
    }
    if (attempt.status !== 'in_progress') {
      throw new HttpError(
        409,
        'This exam attempt is already finalized and cannot launch targets.',
        'exam_not_active',
      );
    }
    const stage = attempt.stages[stageIndex];
    if (!stage) {
      throw new HttpError(400, 'Invalid exam stage index.', 'invalid_stage');
    }

    const launched = await this.labs.launchForExam(uid, stage.labId, res);
    stage.launched = true;
    const stageToken = this.stageTokenFor(attempt, stage);
    stage.stageToken = stageToken;
    await this.store.saveExamAttempt(attempt);

    return {
      ok: true,
      stageIndex: stage.stageIndex,
      stageToken,
      label: stage.label,
      url: launched.url,
      runtime: launched.runtime,
      class: launched.class,
      workspaceUrl: `/labs/${encodeURIComponent(stageToken)}/workspace?exam=1&examAttempt=${encodeURIComponent(attempt.id)}&stage=${stage.stageIndex}`,
    };
  }

  private async resolveActiveStage(
    uid: string,
    attemptId: string,
    stageIndex: number,
  ): Promise<{ attempt: ExamAttemptRecord; stage: ExamStageRecord; stageToken: string }> {
    const attempt = await this.store.getExamAttempt(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    await this.syncExpiration(attempt);
    if (attempt.status === 'expired') {
      throw new HttpError(
        410,
        'This certification exam has expired. Targets are no longer accessible.',
        'exam_expired',
      );
    }
    if (attempt.status !== 'in_progress') {
      throw new HttpError(409, 'This exam attempt is already closed.', 'exam_not_active');
    }
    const stage = attempt.stages[stageIndex];
    if (!stage) {
      throw new HttpError(400, 'Invalid exam stage index.', 'invalid_stage');
    }
    return { attempt, stage, stageToken: this.stageTokenFor(attempt, stage) };
  }

  /** Opaque Forge proxy scoped to an active exam stage (zero labId exposure). */
  async proxyStage(
    uid: string,
    attemptId: string,
    stageIndex: number,
    input: LabProxyRequestInput,
    res?: Response,
  ) {
    const { stage } = await this.resolveActiveStage(uid, attemptId, stageIndex);
    return this.labs.proxyRequest(uid, stage.labId, input, res, { bypassUnlock: true });
  }

  /** Opaque live traffic capture scoped to an active exam stage (returns stageToken as labId). */
  async getStageTraffic(uid: string, attemptId: string, stageIndex: number, after = 0) {
    const { stage, stageToken } = await this.resolveActiveStage(uid, attemptId, stageIndex);
    return this.labs.getLabTraffic(uid, stage.labId, after, {
      bypassUnlock: true,
      displayLabId: stageToken,
    });
  }

  /** Clear captured HTTP traffic for an active exam stage (returns stageToken as labId). */
  async clearStageTraffic(uid: string, attemptId: string, stageIndex: number) {
    const { stage, stageToken } = await this.resolveActiveStage(uid, attemptId, stageIndex);
    return this.labs.clearLabTraffic(uid, stage.labId, {
      bypassUnlock: true,
      displayLabId: stageToken,
    });
  }

  async submitFlag(
    uid: string,
    attemptId: string,
    stageIndex: number,
    rawFlag: string,
    res?: Response,
  ) {
    const attempt = await this.store.getExamAttempt(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    await this.syncExpiration(attempt);
    if (attempt.status === 'expired') {
      throw new HttpError(
        410,
        'Exam time limit has expired. No further flag submissions are accepted.',
        'exam_expired',
      );
    }
    if (attempt.status !== 'in_progress') {
      throw new HttpError(409, 'This exam attempt is already closed.', 'exam_not_active');
    }

    const stage = attempt.stages[stageIndex];
    if (!stage) {
      throw new HttpError(400, 'Invalid exam stage index.', 'invalid_stage');
    }

    await checkRateLimit(
      this.store,
      res,
      `exam_submit_${uid}_${attemptId}`,
      25,
      5 * 60_000,
      'Too many exam flag submissions. Wait a moment before retrying.',
    );

    const now = this.now();
    const normalized = normalizeFlag(typeof rawFlag === 'string' ? rawFlag : '');
    if (!normalized) {
      throw new HttpError(400, 'Flag cannot be empty.', 'empty_flag');
    }
    const keyVersion = this.cfg.labKeyVersions?.[stage.labId];
    const correct = verifyFlag(this.cfg.master, stage.labId, uid, normalized, {
      keyVersion,
      previousMasters: this.cfg.previousMasters,
    });

    stage.attempts += 1;
    await this.store.addSubmission({
      uid,
      labId: stage.labId,
      value: normalized,
      correct,
      ts: now,
    });

    let newlyPassed = false;
    if (correct) {
      if (!stage.solved) {
        stage.solved = true;
        stage.solvedAt = now;
      }

      // Sync normal progress cleanly so learner also receives credit for solving the target.
      const prevProg = await this.store.getProgress(uid, stage.labId);
      const nextProg = touch(prevProg, now);
      if (!prevProg.solvedAt) {
        await this.store.addEvent({ uid, type: 'solve', labId: stage.labId, ts: now });
      }
      await this.store.putProgress(uid, stage.labId, {
        ...nextProg,
        solvedAt: prevProg.solvedAt ?? now,
      });

      const solvedCount = attempt.stages.filter((s) => s.solved).length;
      attempt.scorePct = attempt.stages.length
        ? Math.round((solvedCount / attempt.stages.length) * 100)
        : 0;

      if (solvedCount === attempt.stages.length) {
        attempt.status = 'passed';
        attempt.finishedAt = now;
        attempt.durationSeconds = Math.max(1, Math.round((now - attempt.startedAt) / 1000));
        attempt.scorePct = 100;
        const tier = getExamTier(attempt.tierId)!;
        const cert = await this.issueExamCertificate(uid, tier, attempt, now);
        attempt.certificateId = cert.id;
        newlyPassed = true;
        await this.store.addAuditLog?.({
          uid,
          action: 'exam_passed',
          targetId: attempt.id,
          metadata: {
            tierId: tier.id,
            tierCode: tier.code,
            durationSeconds: attempt.durationSeconds,
            certificateId: cert.id,
          },
          createdAt: now,
        });
      }
    } else {
      // Increment wrongSubmits on the underlying lab progress so unearned Precision Bonuses aren't granted.
      const prevProg = await this.store.getProgress(uid, stage.labId);
      const nextProg = touch(prevProg, now);
      await this.store.putProgress(uid, stage.labId, {
        ...nextProg,
        wrongSubmits: (prevProg.wrongSubmits ?? 0) + 1,
      });
    }

    await this.store.saveExamAttempt(attempt);

    return {
      correct,
      stageIndex: stage.stageIndex,
      stageSolved: stage.solved,
      passed: attempt.status === 'passed',
      newlyPassed,
      attempt: this.toView(attempt),
    };
  }

  async finish(uid: string, attemptId: string): Promise<ExamAttemptView> {
    const attempt = await this.store.getExamAttempt(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    await this.syncExpiration(attempt);
    if (attempt.status !== 'in_progress') {
      return this.toView(attempt);
    }

    const now = this.now();
    const solvedCount = attempt.stages.filter((s) => s.solved).length;
    const allSolved = attempt.stages.length > 0 && solvedCount === attempt.stages.length;
    attempt.scorePct = attempt.stages.length
      ? Math.round((solvedCount / attempt.stages.length) * 100)
      : 0;
    attempt.finishedAt = now;
    attempt.durationSeconds = Math.max(1, Math.round((now - attempt.startedAt) / 1000));

    if (allSolved) {
      attempt.status = 'passed';
      attempt.scorePct = 100;
      if (!attempt.certificateId) {
        const tier = getExamTier(attempt.tierId)!;
        const cert = await this.issueExamCertificate(uid, tier, attempt, now);
        attempt.certificateId = cert.id;
      }
    } else {
      attempt.status = 'failed';
    }

    await this.store.saveExamAttempt(attempt);
    await this.store.addAuditLog?.({
      uid,
      action: 'exam_finished',
      targetId: attempt.id,
      metadata: {
        tierId: attempt.tierId,
        status: attempt.status,
        scorePct: attempt.scorePct,
        durationSeconds: attempt.durationSeconds,
      },
      createdAt: now,
    });

    return this.toView(attempt);
  }
}
