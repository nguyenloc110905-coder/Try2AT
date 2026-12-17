/**
 * Nguồn sự thật duy nhất cho mô hình dữ liệu Firestore (Schema v4).
 * Mô tả đầy đủ: docs/DATA-MODEL.md.
 * Không có collection flag: flag luôn được tính từ HMAC, không lưu ở đâu cả.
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
} as const;

export const SCHEMA_VERSION = 4;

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
}

export interface AppliedMigration {
  id: string;
  description: string;
  appliedAt: TimestampMs;
}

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
] as const;
