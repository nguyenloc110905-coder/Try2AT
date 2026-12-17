/**
 * Nguồn sự thật duy nhất cho mô hình dữ liệu Firestore. Mô tả đầy đủ: docs/DATA-MODEL.md.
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
  meta: 'meta', // meta/schema: data model version
  invites: 'invites', // managed invite codes (AUT-041 / ADM-019)
  bookmarks: 'bookmarks', // bookmarks/{userId}_{labId} saved labs
  certificates: 'certificates', // certificates/{userId}_{pathId} earned completion credentials
  apiTokens: 'api_tokens', // api_tokens/{tokenId} personal API tokens (hashed, revocable)
  sessions: 'sessions', // sessions/{sessionId} active browser/API sessions (revocable)
  seasons: 'seasons', // seasons/{seasonId} competitive leaderboard seasons
} as const;

export const SCHEMA_VERSION = 4;

export type EventType = 'login' | 'launch' | 'solve';
export interface ActivityEvent {
  uid: string;
  type: EventType;
  labId?: string;
  provider?: string;
  ts: number;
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
