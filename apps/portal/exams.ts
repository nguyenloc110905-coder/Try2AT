import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Response } from 'express';
import type { LabSpec } from '@try2at/lab-contract';
import { normalizeFlag, verifyFlag } from '../../core/crypto.ts';
import { touch } from '../../core/hints.ts';
import type { Certificate, PortalStore } from '../../core/store.ts';
import type { Config } from './config.ts';
import { HttpError, checkRateLimit } from './http.ts';
import type { LabsService } from './labs-service.ts';
import { type Difficulty, difficultyForLab } from './ranking.ts';

export type ExamTierId = 'tcwa' | 'tcwp' | 'tcae';
export type ExamStatus = 'in_progress' | 'passed' | 'failed' | 'expired';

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
    difficultyLabel: 'Apprentice – Practitioner',
    difficultyMix: ['apprentice', 'practitioner'],
    passThresholdPct: 100,
    summary:
      'Prove core web exploitation fluency across 2 live targets drawn from Apprentice and Practitioner modules under strict exam conditions.',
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
    difficultyLabel: 'Practitioner – Expert',
    difficultyMix: ['practitioner', 'expert'],
    passThresholdPct: 100,
    summary:
      'Commercial BSCP-caliber practical certification testing real-world vulnerability discovery and exploitation across 3 live targets.',
    rules: [
      '90-minute proctored countdown across 3 distinct randomized targets.',
      'Practitioner–Expert difficulty mix — 100% pass threshold (3/3 flags).',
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
    difficultyLabel: 'Multi-Chapter Expert',
    difficultyMix: ['expert', 'practitioner'],
    passThresholdPct: 100,
    summary:
      'Flagship senior offensive security exam spanning 4 live multi-chapter targets covering auth, injection, client-side, API, and AI/MCP flaws.',
    rules: [
      '120-minute endurance assessment spanning multiple vulnerability domains.',
      '4 randomized live targets across distinct chapters — 100% pass rule (4/4).',
      'Full Split-Screen HTTP Repeater workspace available with zero hint access.',
      'Highest Try2AT practical credential with permanent public verification.',
    ],
    badgeTone: 'expert',
  },
] as const;

export function getExamTier(tierId: string): ExamTierDef | undefined {
  return EXAM_TIERS.find((t) => t.id === tierId);
}

export interface ExamStageRecord {
  stageIndex: number;
  label: string;
  labId: string;
  launched: boolean;
  solved: boolean;
  solvedAt: number | null;
  attempts: number;
}

export interface ExamAttemptRecord {
  id: string;
  uid: string;
  tierId: ExamTierId;
  tierCode: 'TCWA' | 'TCWP' | 'TCAE';
  tierTitle: string;
  durationMinutes: number;
  status: ExamStatus;
  startedAt: number;
  expiresAt: number;
  finishedAt: number | null;
  durationSeconds: number | null;
  scorePct: number;
  certificateId: string | null;
  stages: ExamStageRecord[];
}

export interface ExamStageView {
  stageIndex: number;
  label: string;
  labId: string;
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
  pdfUrl: string | null;
  verifyUrl: string | null;
  stages: ExamStageView[];
}

export interface ExamTierOverview extends ExamTierDef {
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
  pdfUrl: string | null;
  verifyUrl: string | null;
}

export interface ExamOverviewResponse {
  tiers: ExamTierOverview[];
  activeAttempt: ExamAttemptView | null;
  history: ExamHistoryItem[];
}

/** Isolated in-memory/file-backed exam attempt repository (zero Firestore schema coupling). */
export class ExamRepository {
  private attempts = new Map<string, ExamAttemptRecord>();

  constructor(private readonly file?: string) {
    if (file && existsSync(file)) {
      try {
        const parsed = JSON.parse(readFileSync(file, 'utf8')) as ExamAttemptRecord[];
        if (Array.isArray(parsed)) {
          for (const rec of parsed) {
            if (rec && typeof rec.id === 'string') {
              this.attempts.set(rec.id, rec);
            }
          }
        }
      } catch {
        // Ignore corrupted or unreadable optional snapshot file in dev
      }
    }
  }

  private persist(): void {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify([...this.attempts.values()]));
  }

  put(record: ExamAttemptRecord): void {
    this.attempts.set(record.id, record);
    this.persist();
  }

  get(id: string): ExamAttemptRecord | null {
    return this.attempts.get(id) ?? null;
  }

  listByUser(uid: string): ExamAttemptRecord[] {
    return [...this.attempts.values()]
      .filter((a) => a.uid === uid)
      .sort((a, b) => b.startedAt - a.startedAt);
  }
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
 * Draw N distinct verified live labs for a certification tier, respecting difficulty mix
 * and preferring distinct chapters so every exam covers broad practical attack surfaces.
 */
export function selectLabsForTier(tier: ExamTierDef, visibleLabs: readonly LabSpec[]): LabSpec[] {
  const pool = cryptoShuffle(visibleLabs);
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
    const ordered = preferNewChapter
      ? [
          ...candidates.filter((c) => !chosenIds.has(c.id) && !usedChapters.has(c.chapter)),
          ...candidates.filter((c) => !chosenIds.has(c.id) && usedChapters.has(c.chapter)),
        ]
      : candidates.filter((c) => !chosenIds.has(c.id));
    const pick = ordered[0];
    if (!pick) return false;
    chosen.push(pick);
    chosenIds.add(pick.id);
    usedChapters.add(pick.chapter);
    return true;
  };

  if (tier.id === 'tcwa') {
    // 2 stages: Apprentice + Practitioner mix
    tryPickFrom(byDiff.apprentice, true);
    tryPickFrom(byDiff.practitioner, true);
  } else if (tier.id === 'tcwp') {
    // 3 stages: Practitioner–Expert mix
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
  private readonly repo: ExamRepository;
  private readonly clock: () => number;

  constructor(
    private readonly store: PortalStore,
    private readonly labs: LabsService,
    private readonly cfg: Config,
    opts?: ExamServiceOptions,
  ) {
    this.repo = new ExamRepository(opts?.file);
    this.clock = opts?.now ?? (() => Date.now());
  }

  private now(): number {
    return this.clock();
  }

  private syncExpiration(attempt: ExamAttemptRecord): ExamAttemptRecord {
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
      this.repo.put(attempt);
    }
    return attempt;
  }

  private toView(attempt: ExamAttemptRecord): ExamAttemptView {
    const now = this.now();
    const solvedCount = attempt.stages.filter((s) => s.solved).length;
    const totalStages = attempt.stages.length;
    const scorePct = totalStages ? Math.round((solvedCount / totalStages) * 100) : 0;
    const remainingSeconds =
      attempt.status === 'in_progress'
        ? Math.max(0, Math.ceil((attempt.expiresAt - now) / 1000))
        : 0;
    const certId = attempt.certificateId;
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
      pdfUrl: certId ? `/api/certificates/${encodeURIComponent(certId)}/pdf` : null,
      verifyUrl: certId ? `/verify/${encodeURIComponent(certId)}` : null,
      // Strictly anonymized stages: zero hints, zero vuln tags, zero lab title spoilers.
      stages: attempt.stages.map((s) => ({
        stageIndex: s.stageIndex,
        label: s.label,
        labId: s.labId,
        launched: s.launched,
        solved: s.solved,
        solvedAt: s.solvedAt,
        attempts: s.attempts,
        workspaceUrl: `/labs/${encodeURIComponent(s.labId)}/workspace?exam=1`,
      })),
    };
  }

  private toHistoryItem(attempt: ExamAttemptRecord): ExamHistoryItem {
    const solvedCount = attempt.stages.filter((s) => s.solved).length;
    const totalStages = attempt.stages.length;
    const scorePct = totalStages ? Math.round((solvedCount / totalStages) * 100) : 0;
    const certId = attempt.certificateId;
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
      pdfUrl: certId ? `/api/certificates/${encodeURIComponent(certId)}/pdf` : null,
      verifyUrl: certId ? `/verify/${encodeURIComponent(certId)}` : null,
    };
  }

  /**
   * Zero-Hint Exam Guard lookup: returns true iff the learner currently has an
   * unexpired `in_progress` practical exam containing `labId`.
   */
  hasActiveExamForLab(uid: string, labId: string): boolean {
    const attempts = this.repo.listByUser(uid);
    for (const attempt of attempts) {
      if (attempt.status !== 'in_progress') continue;
      this.syncExpiration(attempt);
      if (attempt.status === 'in_progress' && attempt.stages.some((s) => s.labId === labId)) {
        return true;
      }
    }
    return false;
  }

  private findActiveAttempt(uid: string): ExamAttemptRecord | null {
    for (const attempt of this.repo.listByUser(uid)) {
      if (attempt.status !== 'in_progress') continue;
      this.syncExpiration(attempt);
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
    const cert: Certificate = {
      id: existing?.id ?? examCertCode(uid, tier),
      uid,
      pathId,
      pathTitle: tier.title,
      issuedAt: existing?.issuedAt ?? issuedAt,
      solvedLabIds: attempt.stages.map((s) => s.labId),
    };
    await this.store.putCertificate(cert);
    return cert;
  }

  async overview(uid: string): Promise<ExamOverviewResponse> {
    const allAttempts = this.repo.listByUser(uid).map((a) => this.syncExpiration(a));
    const active = allAttempts.find((a) => a.status === 'in_progress') ?? null;
    const certs = await this.store.listCertificates(uid);
    const certByPath = new Map(certs.map((c) => [c.pathId, c]));

    const tiers: ExamTierOverview[] = EXAM_TIERS.map((tier) => {
      const cert = certByPath.get(`exam-${tier.id}`) ?? null;
      return {
        ...tier,
        earnedCertificateId: cert?.id ?? null,
        earnedAt: cert?.issuedAt ?? null,
        pdfUrl: cert ? `/api/certificates/${encodeURIComponent(cert.id)}/pdf` : null,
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

  async start(uid: string, tierId: string): Promise<ExamAttemptView> {
    const tier = getExamTier(tierId);
    if (!tier) {
      throw new HttpError(400, 'Invalid certification exam tier.', 'invalid_exam_tier');
    }

    if (this.cfg.requireRulesAcceptance) {
      const user = await this.store.getUser(uid);
      if (!user?.rulesAcceptedAt) {
        throw new HttpError(
          403,
          'You must accept the Academy Rules of Engagement (/rules) before starting an exam.',
          'rules_not_accepted',
        );
      }
    }

    const active = this.findActiveAttempt(uid);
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

    const pickedLabs = selectLabsForTier(tier, this.labs.listVisible());
    const now = this.now();
    const attemptId = `exam_${tier.id}_${randomBytes(8).toString('hex')}`;
    const record: ExamAttemptRecord = {
      id: attemptId,
      uid,
      tierId: tier.id,
      tierCode: tier.code,
      tierTitle: tier.title,
      durationMinutes: tier.durationMinutes,
      status: 'in_progress',
      startedAt: now,
      expiresAt: now + tier.durationMinutes * 60_000,
      finishedAt: null,
      durationSeconds: null,
      scorePct: 0,
      certificateId: null,
      stages: pickedLabs.map((lab, idx) => ({
        stageIndex: idx,
        label: `Stage ${idx + 1} — Live Target`,
        labId: lab.id,
        launched: false,
        solved: false,
        solvedAt: null,
        attempts: 0,
      })),
    };

    this.repo.put(record);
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

  getAttempt(uid: string, attemptId: string): ExamAttemptView {
    const attempt = this.repo.get(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    this.syncExpiration(attempt);
    return this.toView(attempt);
  }

  async launchStage(uid: string, attemptId: string, stageIndex: number, res?: Response) {
    const attempt = this.repo.get(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    this.syncExpiration(attempt);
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
    this.repo.put(attempt);

    return {
      ok: true,
      stageIndex: stage.stageIndex,
      label: stage.label,
      labId: stage.labId,
      url: launched.url,
      runtime: launched.runtime,
      class: launched.class,
      workspaceUrl: `/labs/${encodeURIComponent(stage.labId)}/workspace?exam=1`,
    };
  }

  async submitFlag(
    uid: string,
    attemptId: string,
    stageIndex: number,
    rawFlag: string,
    res?: Response,
  ) {
    const attempt = this.repo.get(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    this.syncExpiration(attempt);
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
    const normalized = normalizeFlag(rawFlag);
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

    this.repo.put(attempt);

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
    const attempt = this.repo.get(attemptId);
    if (!attempt || attempt.uid !== uid) {
      throw new HttpError(404, 'Exam attempt not found.', 'not_found');
    }
    this.syncExpiration(attempt);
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

    this.repo.put(attempt);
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
