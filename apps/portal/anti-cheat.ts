/**
 * @module apps/portal/anti-cheat
 *
 * CHT-012..CHT-020 / CHT-032..CHT-035:
 * Non-accusatory anti-cheat telemetry, anomaly analysis, and staff review workflow.
 *
 * SECURITY & FAIRNESS INVARIANTS:
 *  - NEVER auto-bans, auto-disables, revokes sessions, or rejects valid learner flags (CHT-033).
 *  - Cross-user flag detection returns an identical generic "wrong" response to submitters (CHT-014).
 *  - Every user-visible or staff-visible signal uses neutral, non-accusatory phrasing (CHT-034).
 *  - Multiple signals for the same (uid, labId) consolidate into a single pending review item (CHT-020).
 */
import type { Progress } from '../../core/hints.ts';
import type {
  PortalStore,
  Review,
  ReviewSignal,
  ReviewSignalType,
  ReviewStatus,
  Submission,
  UserSession,
} from '../../core/store.ts';

/** CHT-034: Neutral, non-accusatory summaries for every anti-cheat signal type. */
export const NEUTRAL_SIGNAL_SUMMARIES: Readonly<Record<ReviewSignalType, string>> = {
  cross_user_flag: 'Flag match across accounts — needs verification',
  zero_activity_solve: 'Solved without recorded lab activity — needs verification',
  fast_solve: 'Solve time significantly below lab median — needs verification',
  submission_burst: 'High-frequency submission burst — needs verification',
  identical_wrong_sequence:
    'Identical sequence of wrong attempts across accounts — needs verification',
  shared_session_context:
    'Multiple accounts observed on shared browser context — needs verification',
};

/** CHT-034: Accusatory words prohibited in signal descriptions, UI notices, and default messages. */
export const ACCUSATORY_WORD_PATTERNS: readonly RegExp[] = [
  /\bcheater\b/i,
  /\bcheating\b/i,
  /\bcheated\b/i,
  /\bgian\s*lận\b/i,
  /\bkẻ\s*gian\b/i,
  /\bphạm\s*tội\b/i,
  /\bauto[-\s]?ban\b/i,
  /\bbanned\b/i,
  /\bguilty\b/i,
];

/** CHT-034: Verify a signal/UI message contains no accusatory language. */
export function isNeutralWording(text: string): boolean {
  return !ACCUSATORY_WORD_PATTERNS.some((re) => re.test(text));
}

export interface SolveVelocityInput {
  uid: string;
  labId: string;
  progress: Progress;
  /** Historical solve durations (ms) recorded for this specific lab (empirical distribution, CHT-016). */
  labSolveDurationsMs: readonly number[];
  now?: number;
  /** Minimum baseline threshold in ms when insufficient empirical samples exist (default 10s). */
  impossibleSpeedFloorMs?: number;
}

export interface DetectedSignal {
  type: ReviewSignalType;
  summary: string;
  ts: number;
  metadata: Record<string, unknown>;
}

/** Compute median of a non-empty numeric array. */
export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * CHT-016 & CHT-017: Evaluate solve velocity and zero-activity anomalies.
 * - Uses empirical lab median when >= 3 historical solves exist (< 20% of median, floored at 10s).
 * - Flags zero-activity first-try solves when solved with 0 activeMinutes and < 10s after open (or no prior open).
 * - Purely advisory soft signal — never blocks solving or auto-punishes.
 */
export function evaluateSolveVelocity(input: SolveVelocityInput): DetectedSignal[] {
  const now = input.now ?? Date.now();
  const floorMs = input.impossibleSpeedFloorMs ?? 10_000;
  const signals: DetectedSignal[] = [];

  const hasOpen = typeof input.progress.firstOpenAt === 'number';
  const elapsedMs = hasOpen ? Math.max(0, now - input.progress.firstOpenAt!) : null;
  const zeroActivity =
    input.progress.activeMinutes === 0 &&
    input.progress.wrongSubmits === 0 &&
    (!hasOpen || (elapsedMs !== null && elapsedMs < floorMs));

  if (zeroActivity) {
    signals.push({
      type: 'zero_activity_solve',
      summary: NEUTRAL_SIGNAL_SUMMARIES.zero_activity_solve,
      ts: now,
      metadata: {
        uid: input.uid,
        labId: input.labId,
        activeMinutes: input.progress.activeMinutes,
        elapsedMs,
        hadPriorOpen: hasOpen,
      },
    });
  }

  if (elapsedMs !== null) {
    const hasEmpirical = input.labSolveDurationsMs.length >= 3;
    const medianMs = hasEmpirical ? computeMedian(input.labSolveDurationsMs) : null;
    const dynamicThresholdMs =
      medianMs !== null ? Math.max(floorMs, Math.floor(medianMs * 0.2)) : floorMs;

    if (elapsedMs < dynamicThresholdMs) {
      signals.push({
        type: 'fast_solve',
        summary: NEUTRAL_SIGNAL_SUMMARIES.fast_solve,
        ts: now,
        metadata: {
          uid: input.uid,
          labId: input.labId,
          elapsedMs,
          thresholdMs: dynamicThresholdMs,
          empiricalMedianMs: medianMs,
          sampleSize: input.labSolveDurationsMs.length,
        },
      });
    }
  }

  return signals;
}

/**
 * Evaluate rapid burst submissions (>= 5 submissions within 10 seconds for the same user/lab).
 * Logged as a soft review signal alongside rate limiting.
 */
export function evaluateSubmissionBurst(
  recentUserLabSubmissions: readonly Submission[],
  now = Date.now(),
  windowMs = 10_000,
  thresholdCount = 5,
): DetectedSignal | null {
  const inWindow = recentUserLabSubmissions.filter((s) => now - s.ts <= windowMs);
  if (inWindow.length < thresholdCount) return null;
  return {
    type: 'submission_burst',
    summary: NEUTRAL_SIGNAL_SUMMARIES.submission_burst,
    ts: now,
    metadata: {
      count: inWindow.length,
      windowMs,
    },
  };
}

/**
 * CHT-019: Detect identical sequences of >= 3 wrong submissions across two different accounts
 * on the same lab (indicator of copy-pasted attempt sequences — needs human verification).
 */
export function detectIdenticalWrongSequence(
  labSubmissions: readonly Submission[],
  uid: string,
  labId: string,
  sequenceLength = 3,
): { matchedUid: string; sequence: string[] } | null {
  const wrongByUser = new Map<string, string[]>();
  const chronological = [...labSubmissions]
    .filter((s) => s.labId === labId && !s.correct && s.value.trim().length > 0)
    .sort((a, b) => a.ts - b.ts);

  for (const sub of chronological) {
    const list = wrongByUser.get(sub.uid) ?? [];
    list.push(sub.value.trim());
    wrongByUser.set(sub.uid, list);
  }

  const targetSeq = wrongByUser.get(uid);
  if (!targetSeq || targetSeq.length < sequenceLength) return null;
  const recentTarget = targetSeq.slice(-sequenceLength);
  const needle = recentTarget.join('\u0000');

  for (const [otherUid, otherSeq] of wrongByUser.entries()) {
    if (otherUid === uid || otherSeq.length < sequenceLength) continue;
    for (let i = 0; i <= otherSeq.length - sequenceLength; i++) {
      const slice = otherSeq.slice(i, i + sequenceLength);
      if (slice.join('\u0000') === needle) {
        return { matchedUid: otherUid, sequence: recentTarget };
      }
    }
  }
  return null;
}

export interface SharedSessionSignal {
  uids: string[];
  ipHash: string;
  userAgent: string;
  firstSeenAt: number;
  lastSeenAt: number;
  summary: string;
}

/**
 * CHT-018: Detect multiple accounts active on the same browser context (ipHash + userAgent)
 * within a tight concurrent window (default 15 minutes).
 * Longer gaps on shared classroom machines are ignored to avoid false positives.
 */
export function detectSharedSessionAccounts(
  sessions: readonly UserSession[],
  windowMs = 15 * 60_000,
): SharedSessionSignal[] {
  const groups = new Map<string, UserSession[]>();
  for (const s of sessions) {
    if (s.revoked || !s.ipHash || !s.userAgent) continue;
    const key = `${s.ipHash}\u0000${s.userAgent}`;
    const list = groups.get(key) ?? [];
    list.push(s);
    groups.set(key, list);
  }

  const findings: SharedSessionSignal[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.lastSeenAt - b.lastSeenAt);
    const activeUids = new Set<string>();
    let windowStart = sorted[0]?.lastSeenAt ?? 0;
    let windowEnd = windowStart;

    for (let i = 0; i < sorted.length; i++) {
      const base = sorted[i];
      const uidsInWindow = new Set<string>([base.uid]);
      let end = base.lastSeenAt;
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].lastSeenAt - base.lastSeenAt <= windowMs) {
          uidsInWindow.add(sorted[j].uid);
          end = sorted[j].lastSeenAt;
        }
      }
      if (uidsInWindow.size >= 2) {
        for (const u of uidsInWindow) activeUids.add(u);
        windowStart = Math.min(windowStart, base.lastSeenAt);
        windowEnd = Math.max(windowEnd, end);
      }
    }

    if (activeUids.size >= 2) {
      findings.push({
        uids: [...activeUids].sort(),
        ipHash: sorted[0].ipHash!,
        userAgent: sorted[0].userAgent!,
        firstSeenAt: windowStart,
        lastSeenAt: windowEnd,
        summary: NEUTRAL_SIGNAL_SUMMARIES.shared_session_context,
      });
    }
  }

  return findings;
}

export interface RecordSignalInput {
  uid: string;
  labId: string;
  signalType: ReviewSignalType;
  value?: string;
  ownerUid?: string;
  ts?: number;
  metadata?: Record<string, unknown>;
}

/**
 * CHT-015 / CHT-020 / CHT-033: Record a neutral review signal into the staff queue.
 * Consolidates multiple signals for the same (uid, labId) into one pending item.
 * NEVER triggers any automatic punishment or account restriction.
 */
export async function recordReviewSignal(
  store: PortalStore,
  input: RecordSignalInput,
): Promise<Review> {
  const ts = input.ts ?? Date.now();
  const summary = NEUTRAL_SIGNAL_SUMMARIES[input.signalType];
  const signal: ReviewSignal = {
    type: input.signalType,
    summary,
    ts,
    ...(input.metadata ? { metadata: input.metadata } : {}),
  };
  const review: Review = {
    uid: input.uid,
    labId: input.labId,
    value: input.value ?? '',
    ownerUid: input.ownerUid ?? '',
    ts,
    signalType: input.signalType,
    summary,
    signals: [signal],
    status: 'pending',
    updatedAt: ts,
  };

  if (store.upsertReview) {
    return store.upsertReview(review);
  }
  await store.addReview(review);
  return review;
}

export type StaffResolutionStatus = Exclude<ReviewStatus, 'pending'>;

/**
 * CHT-032: Staff resolution workflow with neutral resolution note and security audit trail.
 */
export async function resolveReviewItem(
  store: PortalStore,
  reviewId: string,
  actorUid: string,
  status: StaffResolutionStatus,
  resolutionNote?: string,
): Promise<Review | null> {
  const resolvedAt = Date.now();
  const cleanNote = resolutionNote?.trim() || undefined;
  const resolved = store.resolveReview
    ? await store.resolveReview(reviewId, {
        status,
        resolutionNote: cleanNote,
        resolvedBy: actorUid,
        resolvedAt,
      })
    : null;

  if (!resolved) return null;

  await store.addAuditLog?.({
    uid: actorUid,
    action: 'review_resolved',
    targetId: reviewId,
    metadata: {
      reviewUid: resolved.uid,
      labId: resolved.labId,
      signalType: resolved.signalType ?? 'cross_user_flag',
      status,
      ...(cleanNote ? { resolutionNote: cleanNote } : {}),
    },
    createdAt: resolvedAt,
  });

  return resolved;
}
