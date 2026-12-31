import { z } from 'zod';
import { createHash } from 'node:crypto';

/**
 * Nguồn sự thật duy nhất cho mô hình dữ liệu Firestore (Schema v5).
 * Mô tả đầy đủ: docs/DATA-MODEL.md.
 * Không có collection flag: flag luôn được tính từ HMAC, không lưu ở đâu cả
 * (`flag_index` chỉ lưu HMAC-SHA256 một chiều không thể đảo ngược để phát hiện nộp chéo O(1)).
 */
export const C = {
  users: 'users', // users/{userId}
  progress: 'progress', // progress/{userId}_{labId} (stores uid, labId, updatedAt for indexed queries)
  notes: (progressId: string) => `progress/${progressId}/notes`, // learner notes ("what I tried", unlocks L3)
  submissions: 'submissions', // every flag submission log
  reviewQueue: 'reviewQueue', // another learner's flag submitted (anti-sharing review)
  events: 'events', // activity log: login, launch, solve
  auditLogs: 'audit_logs', // security & admin audit trail
  identities: 'identities', // {provider}_{firebaseUid} -> userId (Google/GitHub/Facebook/Email Auth)
  inviteClaims: 'inviteClaims', // sha256(inviteCode) -> claimed identity
  rate: 'rate', // rate-limit counters, auto-deleted via TTL on expireAt
  meta: 'meta', // meta/schema: data model version & applied migrations
  invites: 'invites', // managed invite codes (AUT-041 / ADM-019)
  bookmarks: 'bookmarks', // bookmarks/{userId}_{labId} saved labs
  certificates: 'certificates', // certificates/{userId}_{pathId} earned completion credentials
  apiTokens: 'api_tokens', // api_tokens/{tokenId} personal API tokens (hashed, revocable)
  sessions: 'sessions', // sessions/{sessionId} active browser/API sessions (revocable)
  seasons: 'seasons', // seasons/{seasonId} competitive leaderboard seasons
  // Schema v5 — 100% persistent stateless control-plane collections:
  examAttempts: 'exam_attempts', // exam_attempts/{attemptId} practical certification attempts
  missionClaims: 'mission_claims', // mission_claims/{uid}_{periodKey}_{missionId} claimed daily/weekly quests
  communityWriteups: 'community_writeups', // community_writeups/{writeupId} unified moderated community writeups & upvotes
  topicProgress: 'topic_progress', // topic_progress/{uid} synced curriculum reading, quiz & checklist progress
  platformState: 'platform_state', // platform_state/{key} durable control-plane settings, overrides, capstone steps & feedback
  flagIndex: 'flag_index', // flag_index/{hmacHash} non-reversible keyed HMAC -> { uid, labId } for O(1) anti-cheat
  // Reserved for Batch T7 (Commercial Billing & B2B Organizations):
  entitlements: 'entitlements', // entitlements/{entitlementId} active plans & seats
  organizations: 'organizations', // organizations/{orgId} B2B cohorts & enterprise tenants
  accountDeletions: 'account_deletions', // ownership guard for in-progress or completed account deletion
  orgInvites: 'org_invites', // org_invites/{inviteId} explicit-consent organization member invitations
  quoteRequests: 'quote_requests', // quote_requests/{quoteId} enterprise seat quote inquiries
  processedWebhooks: 'processed_webhooks', // processed_webhooks/{eventId} idempotency ledger for billing webhooks
} as const;

export const SCHEMA_VERSION = 5;

/** Canonical timestamp representation across all Try2AT documents: Unix epoch milliseconds (UTC). */
export type TimestampMs = number;

/** Return the current canonical timestamp in Unix epoch milliseconds. */
export const nowMs = (): TimestampMs => Date.now();

/**
 * DAT-015: Normalize any timestamp-like value (epoch ms, Date, ISO string, or Firestore Timestamp)
 * into canonical Unix epoch milliseconds. Returns `null` if invalid.
 */
export function normalizeTimestamp(input: unknown): TimestampMs | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input >= 0 ? Math.trunc(input) : null;
  }
  if (input instanceof Date) {
    const ms = input.getTime();
    return Number.isFinite(ms) && ms >= 0 ? ms : null;
  }
  if (typeof input === 'string' && input.trim()) {
    const parsed = Date.parse(input);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  if (
    typeof input === 'object' &&
    input !== null &&
    typeof (input as { toMillis?: unknown }).toMillis === 'function'
  ) {
    const ms = (input as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) && ms >= 0 ? Math.trunc(ms) : null;
  }
  return null;
}

/** DAT-005: Deterministic composite document IDs. */
export const progressDocId = (uid: string, labId: string): string => `${uid}_${labId}`;
export const bookmarkDocId = (uid: string, labId: string): string => `${uid}_${labId}`;
export const certificateDocId = (uid: string, pathId: string): string => `${uid}_${pathId}`;
export const identityDocId = (provider: string, firebaseUid: string): string =>
  `${provider}_${firebaseUid}`;
export const missionClaimDocId = (uid: string, periodKey: string, missionId: string): string =>
  `${uid}_${periodKey}_${missionId}`;

/** DAT-013: Centralized document path builders (prevents ad-hoc string concatenation). */
export const docPath = {
  user: (uid: string) => `${C.users}/${uid}`,
  progress: (uid: string, labId: string) => `${C.progress}/${progressDocId(uid, labId)}`,
  notes: (uid: string, labId: string) => C.notes(progressDocId(uid, labId)),
  submission: (id: string) => `${C.submissions}/${id}`,
  review: (id: string) => `${C.reviewQueue}/${id}`,
  event: (id: string) => `${C.events}/${id}`,
  auditLog: (id: string) => `${C.auditLogs}/${id}`,
  identity: (identityKey: string) => `${C.identities}/${identityKey}`,
  inviteClaim: (codeHash: string) => `${C.inviteClaims}/${codeHash}`,
  rate: (rateKey: string) => `${C.rate}/${rateKey}`,
  meta: (docId = 'schema') => `${C.meta}/${docId}`,
  invite: (code: string) => `${C.invites}/${code}`,
  bookmark: (uid: string, labId: string) => `${C.bookmarks}/${bookmarkDocId(uid, labId)}`,
  certificate: (uid: string, pathId: string) =>
    `${C.certificates}/${certificateDocId(uid, pathId)}`,
  apiToken: (tokenId: string) => `${C.apiTokens}/${tokenId}`,
  session: (sessionId: string) => `${C.sessions}/${sessionId}`,
  season: (seasonId: string) => `${C.seasons}/${seasonId}`,
  examAttempt: (attemptId: string) => `${C.examAttempts}/${attemptId}`,
  missionClaim: (uid: string, periodKey: string, missionId: string) =>
    `${C.missionClaims}/${missionClaimDocId(uid, periodKey, missionId)}`,
  communityWriteup: (writeupId: string) => `${C.communityWriteups}/${writeupId}`,
  topicProgress: (uid: string) => `${C.topicProgress}/${uid}`,
  platformState: (key: string) => `${C.platformState}/${key}`,
  flagIndex: (hash: string) => `${C.flagIndex}/${hash}`,
  entitlement: (id: string) => `${C.entitlements}/${id}`,
  organization: (id: string) => `${C.organizations}/${id}`,
  accountDeletion: (uid: string) =>
    `${C.accountDeletions}/${createHash('sha256').update(uid).digest('hex')}`,
  orgInvite: (inviteId: string) => `${C.orgInvites}/${inviteId}`,
  quoteRequest: (quoteId: string) => `${C.quoteRequests}/${quoteId}`,
  processedWebhook: (eventId: string) => `${C.processedWebhooks}/${eventId}`,
} as const;

export type EventType = 'login' | 'launch' | 'solve';
export interface ActivityEvent {
  uid: string;
  type: EventType;
  labId?: string;
  provider?: string;
  ts: TimestampMs;
}

export interface NoteRecord {
  text: string;
  ts: TimestampMs;
}

export interface AuditLogEntry {
  uid: string;
  action: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: TimestampMs;
}

export interface SeasonRecord {
  id: string;
  title: string;
  startsAt: TimestampMs;
  endsAt: TimestampMs;
  active: boolean;
  number?: number;
  shortName?: string;
  theme?: string;
  highlights?: string;
}

export interface AppliedMigration {
  id: string;
  description: string;
  appliedAt: TimestampMs;
}

export interface QuoteRequestRecord {
  id: string;
  uid: string;
  orgName: string;
  contactEmail: string;
  seats: number;
  notes?: string;
  status: 'pending' | 'contacted' | 'closed';
  createdAt: TimestampMs;
}

export const QuoteRequestSchema: z.ZodType<QuoteRequestRecord> = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  orgName: z.string().min(1).max(140),
  contactEmail: z.string().email().max(254),
  seats: z.number().int().min(1).max(100_000),
  notes: z.string().max(2000).optional(),
  status: z.enum(['pending', 'contacted', 'closed']),
  createdAt: z.number().finite().nonnegative(),
});

export interface SchemaMeta {
  version: number;
  collections: string[];
  createdAt?: TimestampMs;
  updatedAt: TimestampMs;
  appliedMigrations?: AppliedMigration[];
}

/** All root collections (excluding subcollections) for audit & verification scripts. */
export const ROOT_COLLECTIONS = [
  'users',
  'progress',
  'submissions',
  'reviewQueue',
  'events',
  'audit_logs',
  'identities',
  'inviteClaims',
  'rate',
  'meta',
  'invites',
  'bookmarks',
  'certificates',
  'api_tokens',
  'sessions',
  'seasons',
  'exam_attempts',
  'mission_claims',
  'community_writeups',
  'topic_progress',
  'platform_state',
  'flag_index',
  'entitlements',
  'organizations',
  'account_deletions',
  'org_invites',
  'quote_requests',
  'processed_webhooks',
] as const;
