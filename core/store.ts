import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { LAB_ID_LEGACY_PATTERN } from '@try2at/lab-contract';
import { adminApp, hasFirebaseConfig } from './firebase.ts';
import { exportUserProfile } from './user-export.ts';
import {
  C,
  bookmarkDocId,
  certificateDocId,
  docPath,
  missionClaimDocId,
  progressDocId,
  type ActivityEvent,
  type AuditLogEntry,
  type QuoteRequestRecord,
  type SeasonRecord,
} from './schema.ts';
export type { QuoteRequestRecord };
import { type Progress, emptyProgress } from './hints.ts';
import {
  ActivityEventSchema,
  ApiTokenSchema,
  AuditLogSchema,
  BookmarkSchema,
  CertificateSchema,
  CommunityWriteupSchema,
  EntitlementSchema,
  ExamAttemptSchema,
  FlagIndexSchema,
  InviteRecordSchema,
  MissionClaimSchema,
  NoteRecordSchema,
  OrgInviteSchema,
  OrganizationSchema,
  PlatformStateSchema,
  ProcessedWebhookSchema,
  ProgressSchema,
  QuoteRequestSchema,
  ReviewSchema,
  SeasonSchema,
  SubmissionSchema,
  TopicProgressRecordSchema,
  UserSchema,
  UserSessionSchema,
  parseDoc,
  parseDocList,
  serializeDoc,
} from './store-codec.ts';

export type DifficultyPreference = 'apprentice' | 'practitioner' | 'expert';

export interface UserSocialLinks {
  github?: string;
  linkedin?: string;
  website?: string;
}

export interface UserPreferences {
  theme?: 'light' | 'dark' | 'system';
  defaultLabTtlMinutes?: number;
  mysteryMode?: boolean;
  emailDigest?: boolean | 'off' | 'daily' | 'weekly';
  weeklyGoalLabs?: number;
}

export interface User {
  id: string;
  name: string;
  role: 'student' | 'staff';
  email?: string;
  createdAt?: number;
  lastLoginAt?: number;
  disabled?: boolean;
  invitedBy?: string;
  rulesAcceptedAt?: number;
  rulesVersion?: string;
  handle?: string;
  handleLower?: string;
  bio?: string;
  avatarUrl?: string;
  country?: string;
  organization?: string;
  xp?: number;
  leaderboardOptIn?: boolean;
  showOnLeaderboard?: boolean;
  preferredDifficulty?: DifficultyPreference;
  socialLinks?: UserSocialLinks;
  preferences?: UserPreferences;
  mfaEnabled?: boolean;
  mfaSecret?: string;
  mfaPendingSecret?: string;
  mfaBackupCodeHashes?: string[];
  mfaEnabledAt?: number;
}

export interface Bookmark {
  uid: string;
  labId: string;
  createdAt: number;
}

export interface Certificate {
  id: string;
  uid: string;
  pathId: string;
  pathTitle: string;
  issuedAt: number;
  solvedLabIds: string[];
  revoked?: boolean;
  revokedAt?: number;
  revokedReason?: string;
  isStaffPractice?: boolean;
}

export interface ProgressEntry {
  uid: string;
  labId: string;
  progress: Progress;
}

export interface StoredProgress extends Progress {
  uid?: string;
  labId?: string;
  updatedAt?: number;
}

export interface ApiTokenRecord {
  id: string;
  uid: string;
  name: string;
  prefix: string;
  tokenHash: string;
  scopes: string[];
  createdAt: number;
  lastUsedAt?: number;
  expiresAt?: number;
  revoked: boolean;
  revokedAt?: number;
}

export interface UserSession {
  id: string;
  uid: string;
  userAgent?: string;
  ipHash?: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt?: number;
  revoked: boolean;
  revokedAt?: number;
}

export type SessionRecord = UserSession;

export interface InviteRecord {
  code: string;
  uid: string;
  name: string;
  role: 'student' | 'staff';
  expiresAt?: number;
  revoked?: boolean;
  singleUse?: boolean;
  usedAt?: number;
  usedBy?: string;
  createdAt: number;
  createdBy: string;
}

export interface Submission {
  uid: string;
  labId: string;
  value: string;
  correct: boolean;
  ts: number;
  mismatchReason?: 'other_user' | 'wrong_lab';
  matchedLabId?: string;
}

export type ReviewSignalType =
  | 'cross_user_flag'
  | 'zero_activity_solve'
  | 'fast_solve'
  | 'submission_burst'
  | 'identical_wrong_sequence'
  | 'shared_session_context';

export type ReviewStatus = 'pending' | 'reviewed' | 'dismissed' | 'confirmed';

export interface ReviewSignal {
  type: ReviewSignalType;
  summary: string;
  ts: number;
  metadata?: Record<string, unknown>;
}

export interface Review {
  id?: string;
  uid: string;
  labId: string;
  value: string;
  ownerUid: string;
  ts: number;
  signalType?: ReviewSignalType;
  summary?: string;
  signals?: ReviewSignal[];
  status?: ReviewStatus;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: number;
  updatedAt?: number;
}

export interface NoteRevision {
  text: string;
  ts: number;
}

export interface NoteEntry {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  revisions: NoteRevision[];
}

export type NoteOnceResult =
  { status: 'created' | 'existing'; entry: NoteEntry } | { status: 'conflict' };

export type ExamTierId = 'tcwa' | 'tcwp' | 'tcae';
export type ExamStatus = 'in_progress' | 'passed' | 'failed' | 'expired';

export interface ExamStageRecord {
  stageIndex: number;
  stageToken?: string;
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
  attemptSeed?: string;
  status: ExamStatus;
  startedAt: number;
  expiresAt: number;
  finishedAt: number | null;
  durationSeconds: number | null;
  scorePct: number;
  certificateId: string | null;
  isStaffPractice?: boolean;
  stages: ExamStageRecord[];
}

export interface MissionClaimRecord {
  id?: string;
  uid: string;
  periodKey: string;
  missionId: string;
  rewardXp: number;
  claimedAt: number;
}

export interface CommunityWriteup {
  id: string;
  uid: string;
  labId: string;
  title: string;
  summary?: string;
  content: string;
  status: 'pending' | 'approved' | 'rejected';
  authorName?: string;
  authorHandle?: string | null;
  upvoterUids?: string[];
  createdAt: number;
  updatedAt: number;
  reviewedBy?: string;
  reviewedAt?: number;
  reviewNote?: string;
}

export interface TopicProgressEntry {
  read: boolean;
  revision?: number;
  readAt?: number;
  quizScore?: number;
  quizTotal?: number;
  quizMastered?: boolean;
  checklistDone?: number[];
}

export type TopicProgressData = Record<string, TopicProgressEntry>;

export interface TopicProgressRecord {
  uid: string;
  topics: TopicProgressData;
  updatedAt: number;
}

export interface PlatformStateRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}

export interface FlagIndexEntry {
  hash: string;
  uid: string;
  labId: string;
  createdAt: number;
}

export type BillingPlanId = 'free' | 'pro' | 'enterprise';
export type BillingStatus = 'active' | 'past_due' | 'canceled' | 'trialing';
export type BillingProvider = 'stripe' | 'payos' | 'sandbox' | 'manual';

export interface ExamVoucherInventory {
  tcwa: number;
  tcwp: number;
  tcae: number;
}

export interface BillingReceiptRecord {
  id: string;
  provider: BillingProvider;
  eventId: string;
  kind: 'plan' | 'voucher';
  itemId: string;
  amountUsd: number;
  /** What was charged when `currency` is VND. */
  amountVnd?: number;
  currency: string;
  status: 'paid' | 'refunded';
  createdAt: number;
}

export interface EntitlementRecord {
  uid: string;
  plan: BillingPlanId;
  status: BillingStatus;
  provider?: BillingProvider;
  customerId?: string;
  subscriptionId?: string;
  subscriptionEventAt?: number;
  currentPeriodEnd?: number;
  seatLimit?: number;
  vouchers: ExamVoucherInventory;
  retakeCooldownUntil?: number;
  receipts?: BillingReceiptRecord[];
  updatedAt: number;
}

export interface ProcessedWebhookRecord {
  eventId: string;
  provider: string;
  processedAt: number;
}

export type OrgMemberRole = 'owner' | 'manager' | 'member';

export interface OrganizationMember {
  uid: string;
  email?: string;
  displayName?: string;
  role: OrgMemberRole;
  cohortId?: string;
  joinedAt: number;
  consentedAt?: string;
  provisionedBy?: 'manual' | 'scim' | 'sso' | 'invite';
  externalId?: string;
}

export type OrgInviteStatus = 'pending' | 'accepted' | 'declined';

export interface OrgInviteRecord {
  id: string;
  orgId: string;
  orgName: string;
  email: string;
  displayName?: string;
  role: 'manager' | 'member';
  cohortId?: string;
  invitedBy: string;
  status: OrgInviteStatus;
  createdAt: number;
  expiresAt: number;
  respondedAt?: number;
}

export interface OrganizationCohort {
  id: string;
  name: string;
  createdAt: number;
}

export interface OrganizationAssignment {
  id: string;
  title: string;
  labIds: string[];
  dueAt: number;
  cohortId?: string;
  createdBy: string;
  createdAt: number;
}

export interface OrganizationSsoConfig {
  protocol: 'saml2' | 'oidc';
  enabled: boolean;
  allowedDomain: string;
  idpEntityId?: string;
  ssoUrl?: string;
  issuerUrl?: string;
  clientId?: string;
  /** AES-256-GCM encrypted OIDC client secret (NEVER sent to browser/API clients). */
  oidcClientSecretEnc?: string;
  certificateFingerprint?: string;
  /** Optional secondary X.509 SHA-256 fingerprint for zero-downtime SAML certificate rotation. */
  secondaryCertificateFingerprint?: string;
  /** Optional IdP X.509 PEM certificate for SAML IdPs that omit <KeyInfo><X509Certificate>. */
  idpCertificatePem?: string;
  /** Optional secondary IdP X.509 PEM certificate for rotation when <KeyInfo> is omitted. */
  secondaryIdpCertificatePem?: string;
  updatedAt: number;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  ownerUid: string;
  seatLimit: number;
  ssoDomain?: string;
  ssoConfig?: OrganizationSsoConfig;
  scimTokenHash?: string;
  scimTokenPrefix?: string;
  memberUids?: string[];
  members: OrganizationMember[];
  cohorts: OrganizationCohort[];
  assignments: OrganizationAssignment[];
  createdAt: number;
  updatedAt: number;
}

export class OrganizationOwnerUnavailableError extends Error {
  constructor() {
    super('The selected owner is unavailable because their account is being deleted.');
    this.name = 'OrganizationOwnerUnavailableError';
  }
}

export class AccountDeletionUnavailableError extends Error {
  constructor() {
    super('This account is being deleted or has already been deleted.');
    this.name = 'AccountDeletionUnavailableError';
  }
}

export type AccountDeletionStart =
  | { status: 'started' }
  | { status: 'in_progress' }
  | { status: 'profile_exists' }
  | { status: 'owns_organizations'; organizations: Array<{ id: string; name: string }> };

export type AccountDeletionRecoveryStart = AccountDeletionStart | { status: 'not_found' };

export interface UserExport {
  exportedAt: string;
  user: User | null;
  progress: Record<string, Progress>;
  submissions: Submission[];
  notes: Record<string, string[]>;
  noteEntries: Record<string, NoteEntry[]>;
  reviews: Review[];
  communityWriteups?: CommunityWriteup[];
  examAttempts?: ExamAttemptRecord[];
  missionClaims?: MissionClaimRecord[];
  topicProgress?: TopicProgressData;
  entitlement?: EntitlementRecord | null;
  events: ActivityEvent[];
  identities: string[];
  bookmarks?: Bookmark[];
  certificates?: Certificate[];
  apiTokens?: Omit<ApiTokenRecord, 'tokenHash'>[];
  sessions?: UserSession[];
}

function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, '').toLowerCase();
}

function stripProgressMeta(p: StoredProgress): Progress {
  const out: Progress = {
    activeMinutes: p.activeMinutes,
    wrongSubmits: p.wrongSubmits,
  };
  if (p.firstOpenAt !== undefined) out.firstOpenAt = p.firstOpenAt;
  if (p.lastActivityAt !== undefined) out.lastActivityAt = p.lastActivityAt;
  if (p.solvedAt !== undefined) out.solvedAt = p.solvedAt;
  if (p.earlyL2Unlocked !== undefined) out.earlyL2Unlocked = p.earlyL2Unlocked;
  return out;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

/** Mọi truy cập dữ liệu portal đi qua đây. Đổi Firestore sang thứ khác chỉ sửa file này. */
export interface PortalStore {
  getUser(id: string): Promise<User | null>;
  findUserByHandle(handle: string): Promise<User | null>;
  putUser(u: User): Promise<void>;
  listUsers(): Promise<User[]>;
  getProgress(uid: string, labId: string): Promise<Progress>;
  putProgress(uid: string, labId: string, p: Progress): Promise<void>;
  listUserProgress(uid: string): Promise<ProgressEntry[]>;
  listAllProgress(): Promise<ProgressEntry[]>;
  listBookmarks(uid: string): Promise<Bookmark[]>;
  addBookmark(uid: string, labId: string): Promise<Bookmark>;
  removeBookmark(uid: string, labId: string): Promise<void>;
  listCertificates(uid: string): Promise<Certificate[]>;
  findCertificateById(certId: string): Promise<Certificate | null>;
  putCertificate(cert: Certificate): Promise<void>;
  listAllCertificates(): Promise<Certificate[]>;
  createApiToken(token: ApiTokenRecord): Promise<void>;
  listApiTokens(uid: string): Promise<ApiTokenRecord[]>;
  findApiTokenByHash(hash: string): Promise<ApiTokenRecord | null>;
  touchApiToken?(tokenId: string, lastUsedAt: number): Promise<void>;
  revokeApiToken(uid: string, tokenId: string): Promise<boolean>;
  recordSession(session: UserSession): Promise<void>;
  getSession(sessionId: string): Promise<SessionRecord | null>;
  listSessions(uid: string): Promise<UserSession[]>;
  revokeSession(uid: string, sessionId: string): Promise<boolean>;
  revokeAllSessions?(uid: string, exceptSessionId?: string): Promise<number>;
  addAuditLog?(entry: AuditLogEntry): Promise<void>;
  listAuditLogs?(limit?: number): Promise<AuditLogEntry[]>;
  listUserIdentities?(uid: string): Promise<string[]>;
  /** Every linked sign-in, for the admin account list. */
  listIdentities?(): Promise<{ uid: string; key: string }[]>;
  addSubmission(s: Submission): Promise<void>;
  addNote(uid: string, labId: string, text: string): Promise<void>;
  listNotes(uid: string, labId: string): Promise<string[]>;
  /** HNT-027 / HNT-030: Note records with timestamps & revision history. */
  addNoteEntry?(uid: string, labId: string, text: string, now?: number): Promise<NoteEntry>;
  addNoteOnce?(
    uid: string,
    labId: string,
    text: string,
    requestId: string,
    now?: number,
  ): Promise<NoteOnceResult>;
  listNoteEntries?(uid: string, labId: string): Promise<NoteEntry[]>;
  updateNoteEntry?(
    uid: string,
    labId: string,
    noteId: string,
    text: string,
    now?: number,
  ): Promise<NoteEntry | null>;
  addReview(r: Review): Promise<void>;
  /** CHT-020: Consolidate multiple signals for the same (uid, labId) into a single pending review item. */
  upsertReview?(r: Review): Promise<Review>;
  /** CHT-032: Staff resolution workflow (reviewed | dismissed | confirmed). */
  resolveReview?(
    id: string,
    update: {
      status: Exclude<ReviewStatus, 'pending'>;
      resolutionNote?: string;
      resolvedBy: string;
      resolvedAt: number;
    },
  ): Promise<Review | null>;
  listReviews(): Promise<Review[]>;
  /** HNT-042 / HNT-043 / CHT-029: Unified learner writeups with staff moderation & persistent upvotes. */
  saveCommunityWriteup(w: CommunityWriteup): Promise<CommunityWriteup>;
  listAllCommunityWriteups(filter?: {
    labId?: string;
    status?: CommunityWriteup['status'];
  }): Promise<CommunityWriteup[]>;
  toggleWriteupUpvote(
    id: string,
    uid: string,
  ): Promise<{ id: string; upvoted: boolean; upvoteCount: number } | null>;
  addCommunityWriteup?(w: CommunityWriteup): Promise<CommunityWriteup>;
  listCommunityWriteups?(filter?: {
    labId?: string;
    status?: CommunityWriteup['status'];
  }): Promise<CommunityWriteup[]>;
  moderateCommunityWriteup?(
    id: string,
    update: {
      status: 'approved' | 'rejected';
      reviewedBy: string;
      reviewedAt: number;
      reviewNote?: string;
    },
  ): Promise<CommunityWriteup | null>;
  /** Schema v5: Practical certification exam attempts. */
  saveExamAttempt(attempt: ExamAttemptRecord): Promise<void>;
  startExamAttemptAtomic(
    attempt: ExamAttemptRecord,
    enforceVoucher: boolean,
    retakeCooldownMs?: number,
  ): Promise<
    | { status: 'created' | 'replayed'; attempt: ExamAttemptRecord }
    | { status: 'active'; attempt: ExamAttemptRecord }
    | { status: 'voucher_required' | 'retake_cooldown' }
  >;
  getExamAttempt(id: string): Promise<ExamAttemptRecord | null>;
  listExamAttempts(uid?: string): Promise<ExamAttemptRecord[]>;
  /** Schema v5: Daily & weekly mission claims & bonus XP. */
  claimMission(
    claim: MissionClaimRecord,
  ): Promise<{ created: boolean; record: MissionClaimRecord }>;
  listMissionClaims(uid: string): Promise<MissionClaimRecord[]>;
  getMissionBonusXp(uid: string): Promise<number>;
  listAllMissionClaims(): Promise<MissionClaimRecord[]>;
  /** Schema v5: Synced learner topic reading, quiz & checklist progress. */
  getTopicProgress(uid: string): Promise<TopicProgressData>;
  saveTopicProgress(uid: string, data: TopicProgressData): Promise<TopicProgressData>;
  updateTopicProgressEntry(
    uid: string,
    slug: string,
    update: (entry: TopicProgressEntry) => TopicProgressEntry,
  ): Promise<TopicProgressEntry>;
  /** Schema v5: Durable control-plane state (maintenance, publish overrides, capstone steps, feedback). */
  getPlatformState<T = unknown>(key: string): Promise<T | null>;
  setPlatformState<T = unknown>(key: string, value: T): Promise<void>;
  /**
   * Read-modify-write one platform_state document atomically. Production and the local admin console
   * are two processes on the same database, so neither may write back a copy it loaded earlier.
   */
  updatePlatformState<T = unknown>(key: string, update: (current: T | null) => T): Promise<T>;
  /** Optional synchronous snapshot for MemoryStore cold-start hydration. */
  getPlatformStateSync?<T = unknown>(key: string): T | null;
  /** Competitive leaderboard seasons (stored in `seasons/{seasonId}`). */
  listSeasons(): Promise<SeasonRecord[]>;
  saveSeason(season: SeasonRecord): Promise<void>;
  /** Schema v5: Non-reversible keyed HMAC flag-hash index for O(1) cross-user anti-cheat detection. */
  putFlagHash(hash: string, uid: string, labId: string): Promise<void>;
  lookupFlagHash(hash: string): Promise<{ uid: string; labId: string } | null>;
  /** Batch T7: Commercial SaaS Billing Entitlements & Idempotent Webhook Ledger. */
  getEntitlement(uid: string): Promise<EntitlementRecord | null>;
  saveEntitlement(record: EntitlementRecord): Promise<void>;
  /** Atomic read-modify-write that replaces the whole record, so cleared fields really disappear. */
  updateEntitlement(
    uid: string,
    update: (current: EntitlementRecord | null) => EntitlementRecord,
  ): Promise<EntitlementRecord>;
  listEntitlements(): Promise<EntitlementRecord[]>;
  consumeExamVoucher(
    uid: string,
    tierId: ExamTierId,
    now?: number,
  ): Promise<
    | { ok: true; remaining: number; entitlement: EntitlementRecord }
    | { ok: false; reason: 'voucher_required' | 'retake_cooldown'; entitlement: EntitlementRecord }
  >;
  hasProcessedWebhook(eventId: string): Promise<boolean>;
  markWebhookProcessed(eventId: string, provider: string, ts?: number): Promise<boolean>;
  fulfillBillingEvent(
    uid: string,
    eventId: string,
    provider: string,
    ts: number,
    update: (current: EntitlementRecord | null) => EntitlementRecord,
  ): Promise<{ duplicate: boolean; entitlement: EntitlementRecord | null }>;
  /** Batch S3: Enterprise seat quote requests. */
  createQuoteRequest(quote: QuoteRequestRecord): Promise<void>;
  listQuoteRequests(uid?: string): Promise<QuoteRequestRecord[]>;
  /** Batch T7: B2B Organizations, Cohorts, Assignments & Enterprise SSO/SCIM. */
  saveOrganization(org: OrganizationRecord): Promise<void>;
  updateOrganization<T>(
    id: string,
    update: (current: OrganizationRecord | null) => {
      organization?: OrganizationRecord;
      result: T;
    },
  ): Promise<T>;
  getOrganization(orgId: string): Promise<OrganizationRecord | null>;
  getOrganizationBySlug(slug: string): Promise<OrganizationRecord | null>;
  listOrganizationsForUser(uid: string): Promise<OrganizationRecord[]>;
  /** Batch S1: Explicit-consent organization member invitations. */
  createOrgInvite(invite: OrgInviteRecord): Promise<void>;
  getOrgInvite(inviteId: string): Promise<OrgInviteRecord | null>;
  listOrgInvitesForOrg(orgId: string): Promise<OrgInviteRecord[]>;
  listOrgInvitesForEmail(email: string): Promise<OrgInviteRecord[]>;
  updateOrgInvite(
    inviteId: string,
    patch: Partial<Pick<OrgInviteRecord, 'status' | 'respondedAt'>>,
  ): Promise<OrgInviteRecord | null>;
  /** Batch T7: GDPR / Decree 13 audit-log anonymization (retains immutable trail with zero PII). */
  anonymizeUserAuditLogs?(uid: string, replacementUid: string): Promise<number>;
  /** Optional callback hook notified immediately whenever a session is revoked/deleted (for distributed cache eviction). */
  onSessionRevoked?(listener: (sessionId: string) => void | Promise<void>): void;
  /** Log nộp flag, mới nhất trước. Lọc theo người và/hoặc bài. */
  listSubmissions(f: { uid?: string; labId?: string; limit?: number }): Promise<Submission[]>;
  addEvent(e: ActivityEvent): Promise<void>;
  /** Newest events first, for the whole platform or for a single learner. */
  listEvents(limit?: number, uid?: string): Promise<ActivityEvent[]>;
  /** Danh tính đăng nhập xã hội (key = provider_uid) -> userId. */
  getIdentity(key: string): Promise<string | null>;
  linkIdentity(key: string, userId: string): Promise<void>;
  /** Một mã mời chỉ gắn với một danh tính. Trả true nếu chưa ai dùng hoặc chính danh tính này đã dùng. Nguyên tử. */
  claimInvite(codeHash: string, identityKey: string): Promise<boolean>;
  /** Trả true nếu còn trong hạn mức. Phải nguyên tử. */
  rateHit(key: string, limit: number, windowMs: number): Promise<boolean>;
  /** API-012 / API-013: Phiên bản đầy đủ trả về remaining/resetAt/retryAfterSeconds để gắn header X-RateLimit-*. */
  rateHitInfo?(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  /** Read current rate-limit bucket state without incrementing (used for failed-only login rate limits). */
  ratePeek?(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  /** Xuất toàn bộ dữ liệu thuộc về một người dùng (LEG-008). */
  exportUserData(uid: string): Promise<UserExport>;
  /** Atomically fence new organization ownership before beginning account deletion. */
  beginAccountDeletion(
    uid: string,
    options?: { requireMissingUser?: boolean },
  ): Promise<AccountDeletionStart>;
  finishAccountDeletion(
    uid: string,
    completed: boolean,
    options?: { recovery?: boolean },
  ): Promise<void>;
  /** Staff may finish a stuck deletion without releasing the account's ownership fence. */
  claimAccountDeletionRecovery(uid: string): Promise<AccountDeletionRecoveryStart>;
  isAccountDeletionBlocking(uid: string): Promise<boolean>;
  canResumeAccountDeletion(uid: string): Promise<boolean>;
  /** Xoá sạch mọi bản ghi liên quan đến một người dùng (LEG-007). */
  deleteUserData(uid: string, options?: { preserveIdentities?: boolean }): Promise<void>;
  deleteUserIdentities(uid: string): Promise<void>;
  /** Quản lý mã mời có thời hạn và thu hồi (AUT-041 / AUT-046 / ADM-019..023). */
  createInvite(inv: InviteRecord): Promise<void>;
  getInvite(code: string): Promise<InviteRecord | null>;
  listInvites(): Promise<InviteRecord[]>;
  revokeInvite(code: string): Promise<boolean>;
  /** LEG-005 / DAT-054: Xoá lịch sử nộp flag quá hạn lưu trữ (hỗ trợ dryRun). */
  pruneOldSubmissions(maxAgeMs: number, opts?: { dryRun?: boolean }): Promise<number>;
}

interface Data {
  users: Record<string, User>;
  progress: Record<string, StoredProgress>;
  submissions: Submission[];
  notes: Record<string, string[]>;
  noteEntries?: Record<string, NoteEntry[]>;
  reviews: Review[];
  communityWriteups?: CommunityWriteup[];
  examAttempts?: Record<string, ExamAttemptRecord>;
  missionClaims?: Record<string, MissionClaimRecord>;
  topicProgress?: Record<string, TopicProgressRecord>;
  platformState?: Record<string, PlatformStateRecord>;
  flagIndex?: Record<string, FlagIndexEntry>;
  entitlements?: Record<string, EntitlementRecord>;
  processedWebhooks?: Record<string, ProcessedWebhookRecord>;
  organizations?: Record<string, OrganizationRecord>;
  accountDeletions?: Record<string, 'deleting' | 'recovering' | 'failed' | 'deleted'>;
  orgInvites?: Record<string, OrgInviteRecord>;
  quoteRequests?: Record<string, QuoteRequestRecord>;
  rate: Record<string, { start: number; n: number }>;
  identities: Record<string, string>;
  claims: Record<string, string>;
  events: ActivityEvent[];
  auditLogs?: AuditLogEntry[];
  invites?: Record<string, InviteRecord>;
  bookmarks?: Record<string, Bookmark>;
  certificates?: Record<string, Certificate>;
  apiTokens?: Record<string, ApiTokenRecord>;
  sessions?: Record<string, UserSession>;
  seasons?: Record<string, SeasonRecord>;
}

/** Dev/test: bộ nhớ, tuỳ chọn lưu JSON. Một process duy nhất nên không cần khoá. */
export class MemoryStore implements PortalStore {
  private readonly sessionRevokedListeners: Array<(sessionId: string) => void | Promise<void>> = [];
  d: Data = {
    users: {},
    progress: {},
    submissions: [],
    notes: {},
    reviews: [],
    communityWriteups: [],
    examAttempts: {},
    missionClaims: {},
    topicProgress: {},
    platformState: {},
    flagIndex: {},
    entitlements: {},
    processedWebhooks: {},
    organizations: {},
    orgInvites: {},
    quoteRequests: {},
    rate: {},
    identities: {},
    claims: {},
    events: [],
    apiTokens: {},
    sessions: {},
    seasons: {},
  };
  constructor(private file?: string) {
    if (file && existsSync(file))
      this.d = {
        identities: {},
        claims: {},
        events: [],
        apiTokens: {},
        sessions: {},
        seasons: {},
        communityWriteups: [],
        examAttempts: {},
        missionClaims: {},
        topicProgress: {},
        platformState: {},
        flagIndex: {},
        entitlements: {},
        processedWebhooks: {},
        organizations: {},
        orgInvites: {},
        quoteRequests: {},
        ...JSON.parse(readFileSync(file, 'utf8')),
      };
  }
  onSessionRevoked(listener: (sessionId: string) => void | Promise<void>): void {
    this.sessionRevokedListeners.push(listener);
  }
  private async notifySessionRevoked(sessionIds: readonly string[]): Promise<void> {
    if (sessionIds.length === 0 || this.sessionRevokedListeners.length === 0) return;
    for (const sid of sessionIds) {
      for (const listener of this.sessionRevokedListeners) {
        await Promise.resolve(listener(sid)).catch(() => {});
      }
    }
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.d));
  }
  async getUser(id: string) {
    return this.d.users[id] ?? null;
  }
  async findUserByHandle(handle: string): Promise<User | null> {
    const norm = normalizeHandle(handle);
    if (!norm) return null;
    for (const user of Object.values(this.d.users)) {
      const candidate = user.handleLower ?? (user.handle ? normalizeHandle(user.handle) : '');
      if (candidate && candidate === norm) return user;
    }
    return null;
  }
  async putUser(u: User) {
    const deletion = this.d.accountDeletions?.[docPath.accountDeletion(u.id)];
    if (deletion && deletion !== 'failed') throw new AccountDeletionUnavailableError();
    const o = this.d.users[u.id];
    const merged: User = {
      ...o,
      ...u,
      createdAt: o?.createdAt ?? u.createdAt ?? Date.now(),
    };
    if (merged.handle !== undefined) {
      const norm = normalizeHandle(merged.handle);
      merged.handleLower = norm || undefined;
      if (!norm) merged.handle = undefined;
    }
    if (u.showOnLeaderboard !== undefined) {
      merged.leaderboardOptIn = u.showOnLeaderboard;
    } else if (merged.showOnLeaderboard !== undefined && merged.leaderboardOptIn === undefined) {
      merged.leaderboardOptIn = merged.showOnLeaderboard;
    }
    this.d.users[u.id] = merged;
    this.save();
  }
  async listUsers() {
    return Object.values(this.d.users);
  }
  async getProgress(u: string, l: string) {
    const raw = this.d.progress[progressDocId(u, l)];
    return raw ? stripProgressMeta(raw) : emptyProgress();
  }
  async putProgress(u: string, l: string, p: Progress) {
    this.d.progress[progressDocId(u, l)] = {
      ...p,
      uid: u,
      labId: l,
      updatedAt: Date.now(),
    };
    this.save();
  }
  async listUserProgress(uid: string): Promise<ProgressEntry[]> {
    const prefix = `${uid}_`;
    const out: ProgressEntry[] = [];
    for (const [k, raw] of Object.entries(this.d.progress)) {
      if (raw.uid === uid && raw.labId) {
        out.push({ uid, labId: raw.labId, progress: stripProgressMeta(raw) });
      } else if (!raw.uid && k.startsWith(prefix)) {
        out.push({ uid, labId: k.slice(prefix.length), progress: stripProgressMeta(raw) });
      }
    }
    return out;
  }
  async listAllProgress(): Promise<ProgressEntry[]> {
    const out: ProgressEntry[] = [];
    for (const [k, raw] of Object.entries(this.d.progress)) {
      if (raw.uid && raw.labId) {
        out.push({ uid: raw.uid, labId: raw.labId, progress: stripProgressMeta(raw) });
        continue;
      }
      const sep = k.indexOf('_');
      if (sep <= 0) continue;
      // Handle user IDs containing underscores (e.g. u_demo1_ch01-orders-idor) by matching known user IDs first
      let uid = '';
      let labId = '';
      for (const candidate of Object.keys(this.d.users)) {
        if (k.startsWith(`${candidate}_`)) {
          uid = candidate;
          labId = k.slice(candidate.length + 1);
          break;
        }
      }
      if (!uid) {
        const chIdx = k.lastIndexOf('_ch');
        if (chIdx > 0) {
          uid = k.slice(0, chIdx);
          labId = k.slice(chIdx + 1);
        } else {
          uid = k.slice(0, sep);
          labId = k.slice(sep + 1);
        }
      }
      if (uid && labId) out.push({ uid, labId, progress: stripProgressMeta(raw) });
    }
    return out;
  }
  async listBookmarks(uid: string): Promise<Bookmark[]> {
    return Object.values(this.d.bookmarks ?? {})
      .filter((b) => b.uid === uid)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  async addBookmark(uid: string, labId: string): Promise<Bookmark> {
    const key = bookmarkDocId(uid, labId);
    const existing = this.d.bookmarks?.[key];
    if (existing) return existing;
    const item: Bookmark = { uid, labId, createdAt: Date.now() };
    (this.d.bookmarks ??= {})[key] = item;
    this.save();
    return item;
  }
  async removeBookmark(uid: string, labId: string): Promise<void> {
    const key = bookmarkDocId(uid, labId);
    if (this.d.bookmarks?.[key]) {
      delete this.d.bookmarks[key];
      this.save();
    }
  }
  async listCertificates(uid: string): Promise<Certificate[]> {
    return Object.values(this.d.certificates ?? {})
      .filter((c) => c.uid === uid)
      .sort((a, b) => b.issuedAt - a.issuedAt);
  }
  async findCertificateById(certId: string): Promise<Certificate | null> {
    for (const cert of Object.values(this.d.certificates ?? {})) {
      if (cert.id === certId) return cert;
    }
    return null;
  }
  async listAllCertificates(): Promise<Certificate[]> {
    return Object.values(this.d.certificates ?? {}).sort((a, b) => b.issuedAt - a.issuedAt);
  }
  async putCertificate(cert: Certificate): Promise<void> {
    (this.d.certificates ??= {})[certificateDocId(cert.uid, cert.pathId)] = cert;
    this.save();
  }
  async createApiToken(token: ApiTokenRecord): Promise<void> {
    (this.d.apiTokens ??= {})[token.id] = { ...token };
    this.save();
  }
  async listApiTokens(uid: string): Promise<ApiTokenRecord[]> {
    return Object.values(this.d.apiTokens ?? {})
      .filter((t) => t.uid === uid)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
  async findApiTokenByHash(hash: string): Promise<ApiTokenRecord | null> {
    for (const token of Object.values(this.d.apiTokens ?? {})) {
      if (token.tokenHash === hash) return token;
    }
    return null;
  }
  async touchApiToken(tokenId: string, lastUsedAt: number): Promise<void> {
    const token = this.d.apiTokens?.[tokenId];
    if (!token) return;
    token.lastUsedAt = lastUsedAt;
    this.save();
  }
  async revokeApiToken(uid: string, tokenId: string): Promise<boolean> {
    const token = this.d.apiTokens?.[tokenId];
    if (!token || token.uid !== uid) return false;
    token.revoked = true;
    token.revokedAt = Date.now();
    this.save();
    return true;
  }
  async recordSession(session: UserSession): Promise<void> {
    const deletion = this.d.accountDeletions?.[docPath.accountDeletion(session.uid)];
    if (deletion && deletion !== 'failed') throw new AccountDeletionUnavailableError();
    const existing = this.d.sessions?.[session.id];
    (this.d.sessions ??= {})[session.id] = {
      ...existing,
      ...session,
      createdAt: existing?.createdAt ?? session.createdAt,
    };
    this.save();
  }
  async getSession(sessionId: string): Promise<SessionRecord | null> {
    return this.d.sessions?.[sessionId] ?? null;
  }
  async listSessions(uid: string): Promise<UserSession[]> {
    return Object.values(this.d.sessions ?? {})
      .filter((s) => s.uid === uid)
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }
  async revokeSession(uid: string, sessionId: string): Promise<boolean> {
    const session = this.d.sessions?.[sessionId];
    if (!session || session.uid !== uid) return false;
    session.revoked = true;
    session.revokedAt = Date.now();
    this.save();
    await this.notifySessionRevoked([sessionId]);
    return true;
  }
  async revokeAllSessions(uid: string, exceptSessionId?: string): Promise<number> {
    const revokedIds: string[] = [];
    const now = Date.now();
    for (const session of Object.values(this.d.sessions ?? {})) {
      if (session.uid === uid && !session.revoked && session.id !== exceptSessionId) {
        session.revoked = true;
        session.revokedAt = now;
        revokedIds.push(session.id);
      }
    }
    if (revokedIds.length > 0) {
      this.save();
      await this.notifySessionRevoked(revokedIds);
    }
    return revokedIds.length;
  }
  async addAuditLog(entry: AuditLogEntry): Promise<void> {
    (this.d.auditLogs ??= []).push(entry);
    this.save();
  }
  async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    return [...(this.d.auditLogs ?? [])].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  }
  async addSubmission(s: Submission) {
    this.d.submissions.push(s);
    this.save();
  }
  async addNote(u: string, l: string, t: string) {
    await this.addNoteEntry(u, l, t);
  }
  private noteEntriesForWrite(key: string): NoteEntry[] {
    const entries = (this.d.noteEntries ??= {})[key];
    const legacy = this.d.notes[key] ?? [];
    const asLegacy = (text: string, index: number): NoteEntry => ({
      id: `note_legacy_${index + 1}`,
      text,
      createdAt: 0,
      updatedAt: 0,
      revisions: [{ text, ts: 0 }],
    });
    if (!entries || entries.length === 0) return legacy.map(asLegacy);
    const missing = legacy.length - entries.length;
    if (missing > 0 && entries.every((entry, index) => entry.text === legacy[missing + index])) {
      return [...legacy.slice(0, missing).map(asLegacy), ...entries];
    }
    return entries;
  }
  private assertNotesWritable(uid: string): void {
    const deletion = this.d.accountDeletions?.[docPath.accountDeletion(uid)];
    if (deletion && deletion !== 'failed') throw new AccountDeletionUnavailableError();
  }
  async addNoteEntry(u: string, l: string, t: string, now = Date.now()): Promise<NoteEntry> {
    this.assertNotesWritable(u);
    const key = `${u}_${l}`;
    const list = this.noteEntriesForWrite(key);
    const entry: NoteEntry = {
      id: `note_${now}_${list.length + 1}`,
      text: t,
      createdAt: now,
      updatedAt: now,
      revisions: [{ text: t, ts: now }],
    };
    list.push(entry);
    (this.d.noteEntries ??= {})[key] = list;
    (this.d.notes[key] ??= []).push(t);
    this.save();
    return entry;
  }
  async addNoteOnce(
    u: string,
    l: string,
    t: string,
    requestId: string,
    now = Date.now(),
  ): Promise<NoteOnceResult> {
    if (!/^[a-f0-9]{32}$/.test(requestId)) throw new Error('Invalid note request ID');
    this.assertNotesWritable(u);
    const key = `${u}_${l}`;
    const list = this.noteEntriesForWrite(key);
    const id = `note_req_${requestId}`;
    const existing = list.find((entry) => entry.id === id);
    if (existing) {
      if (existing.revisions[0]?.text !== t) return { status: 'conflict' };
      (this.d.noteEntries ??= {})[key] = list;
      this.save();
      return { status: 'existing', entry: { ...existing, revisions: [...existing.revisions] } };
    }
    const entry: NoteEntry = {
      id,
      text: t,
      createdAt: now,
      updatedAt: now,
      revisions: [{ text: t, ts: now }],
    };
    list.push(entry);
    (this.d.noteEntries ??= {})[key] = list;
    (this.d.notes[key] ??= []).push(t);
    this.save();
    return { status: 'created', entry };
  }
  async listNoteEntries(u: string, l: string): Promise<NoteEntry[]> {
    const key = `${u}_${l}`;
    return this.noteEntriesForWrite(key).map((entry) => ({
      ...entry,
      revisions: [...entry.revisions],
    }));
  }
  async updateNoteEntry(
    u: string,
    l: string,
    noteId: string,
    t: string,
    now = Date.now(),
  ): Promise<NoteEntry | null> {
    const key = `${u}_${l}`;
    const entries = this.noteEntriesForWrite(key);
    if (entries.length === 0) return null;
    (this.d.noteEntries ??= {})[key] = entries;
    const idx = entries.findIndex((e) => e.id === noteId);
    if (idx < 0) return null;
    const prev = entries[idx];
    const updated: NoteEntry = {
      ...prev,
      text: t,
      updatedAt: now,
      revisions: [...prev.revisions, { text: t, ts: now }],
    };
    entries[idx] = updated;
    if (this.d.notes[key] && idx < this.d.notes[key].length) {
      this.d.notes[key][idx] = t;
    } else {
      this.d.notes[key] = entries.map((e) => e.text);
    }
    this.save();
    return { ...updated, revisions: [...updated.revisions] };
  }
  async listNotes(u: string, l: string) {
    return this.d.notes[`${u}_${l}`] ?? [];
  }
  async addReview(r: Review) {
    const id = r.id ?? `rev_${r.ts}_${this.d.reviews.length + 1}`;
    this.d.reviews.push({
      ...r,
      id,
      status: r.status ?? 'pending',
    });
    this.save();
  }
  async upsertReview(r: Review): Promise<Review> {
    const id = r.id ?? `rev_${r.ts}_${this.d.reviews.length + 1}`;
    const signal: ReviewSignal = {
      type: r.signalType ?? 'cross_user_flag',
      summary: r.summary ?? 'Flag match across accounts — needs verification',
      ts: r.ts,
      ...(r.ownerUid ? { metadata: { ownerUid: r.ownerUid } } : {}),
    };
    // CHT-020: Consolidate multiple signals for the same (uid, labId) while still pending.
    const existingIdx = this.d.reviews.findIndex(
      (item) =>
        item.uid === r.uid &&
        item.labId === r.labId &&
        (item.status === undefined || item.status === 'pending'),
    );
    if (existingIdx >= 0) {
      const cur = this.d.reviews[existingIdx];
      const existingSignals = cur.signals ? [...cur.signals] : [];
      const incomingSignals = r.signals && r.signals.length > 0 ? r.signals : [signal];
      const merged: Review = {
        ...cur,
        id: cur.id ?? id,
        value: r.value || cur.value,
        ownerUid: r.ownerUid && r.ownerUid !== r.uid ? r.ownerUid : cur.ownerUid,
        signalType: cur.signalType ?? r.signalType ?? 'cross_user_flag',
        summary: cur.summary ?? r.summary ?? signal.summary,
        signals: [...existingSignals, ...incomingSignals],
        status: cur.status ?? 'pending',
        updatedAt: r.ts,
      };
      this.d.reviews[existingIdx] = merged;
      this.save();
      return merged;
    }
    const created: Review = {
      ...r,
      id,
      signalType: r.signalType ?? 'cross_user_flag',
      summary: r.summary ?? signal.summary,
      signals: r.signals && r.signals.length > 0 ? [...r.signals] : [signal],
      status: r.status ?? 'pending',
      updatedAt: r.ts,
    };
    this.d.reviews.push(created);
    this.save();
    return created;
  }
  async resolveReview(
    id: string,
    update: {
      status: Exclude<ReviewStatus, 'pending'>;
      resolutionNote?: string;
      resolvedBy: string;
      resolvedAt: number;
    },
  ): Promise<Review | null> {
    const idx = this.d.reviews.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    const updated: Review = {
      ...this.d.reviews[idx],
      status: update.status,
      ...(update.resolutionNote !== undefined ? { resolutionNote: update.resolutionNote } : {}),
      resolvedBy: update.resolvedBy,
      resolvedAt: update.resolvedAt,
      updatedAt: update.resolvedAt,
    };
    this.d.reviews[idx] = updated;
    this.save();
    return updated;
  }
  async listReviews() {
    return [...this.d.reviews].reverse();
  }
  async saveCommunityWriteup(w: CommunityWriteup): Promise<CommunityWriteup> {
    const list = (this.d.communityWriteups ??= []);
    const normalized: CommunityWriteup = {
      ...w,
      upvoterUids: w.upvoterUids ? [...new Set(w.upvoterUids)] : [w.uid],
    };
    const idx = list.findIndex((item) => item.id === normalized.id);
    if (idx >= 0) {
      list[idx] = normalized;
    } else {
      list.push(normalized);
    }
    this.save();
    return { ...normalized, upvoterUids: [...(normalized.upvoterUids ?? [])] };
  }
  async addCommunityWriteup(w: CommunityWriteup): Promise<CommunityWriteup> {
    return this.saveCommunityWriteup(w);
  }
  async listAllCommunityWriteups(filter?: {
    labId?: string;
    status?: CommunityWriteup['status'];
  }): Promise<CommunityWriteup[]> {
    return [...(this.d.communityWriteups ?? [])]
      .filter(
        (w) =>
          (!filter?.labId || w.labId === filter.labId) &&
          (!filter?.status || w.status === filter.status),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((w) => ({
        ...w,
        upvoterUids: w.upvoterUids ? [...w.upvoterUids] : [w.uid],
      }));
  }
  async listCommunityWriteups(filter?: {
    labId?: string;
    status?: CommunityWriteup['status'];
  }): Promise<CommunityWriteup[]> {
    return this.listAllCommunityWriteups(filter);
  }
  async toggleWriteupUpvote(
    id: string,
    uid: string,
  ): Promise<{ id: string; upvoted: boolean; upvoteCount: number } | null> {
    const list = this.d.communityWriteups ?? [];
    const idx = list.findIndex((w) => w.id === id);
    if (idx < 0) return null;
    const item = list[idx];
    const voters = new Set<string>(item.upvoterUids ?? [item.uid]);
    let upvoted: boolean;
    if (voters.has(uid)) {
      voters.delete(uid);
      upvoted = false;
    } else {
      voters.add(uid);
      upvoted = true;
    }
    item.upvoterUids = [...voters];
    this.save();
    return { id: item.id, upvoted, upvoteCount: voters.size };
  }
  async moderateCommunityWriteup(
    id: string,
    update: {
      status: 'approved' | 'rejected';
      reviewedBy: string;
      reviewedAt: number;
      reviewNote?: string;
    },
  ): Promise<CommunityWriteup | null> {
    const list = this.d.communityWriteups ?? [];
    const idx = list.findIndex((w) => w.id === id);
    if (idx < 0) return null;
    const updated: CommunityWriteup = {
      ...list[idx],
      status: update.status,
      reviewedBy: update.reviewedBy,
      reviewedAt: update.reviewedAt,
      ...(update.reviewNote !== undefined ? { reviewNote: update.reviewNote } : {}),
      updatedAt: update.reviewedAt,
    };
    list[idx] = updated;
    this.save();
    return {
      ...updated,
      upvoterUids: updated.upvoterUids ? [...updated.upvoterUids] : [updated.uid],
    };
  }
  async saveExamAttempt(attempt: ExamAttemptRecord): Promise<void> {
    const copy: ExamAttemptRecord = {
      ...attempt,
      stages: attempt.stages.map((s) => ({ ...s })),
    };
    (this.d.examAttempts ??= {})[attempt.id] = copy;
    this.save();
  }
  async startExamAttemptAtomic(
    attempt: ExamAttemptRecord,
    enforceVoucher: boolean,
    retakeCooldownMs = 0,
  ) {
    attempt = ExamAttemptSchema.parse(attempt);
    const attempts = (this.d.examAttempts ??= {});
    const prior = attempts[attempt.id];
    if (prior && prior.uid === attempt.uid)
      return { status: 'replayed' as const, attempt: structuredClone(prior) };
    const active = Object.values(attempts).find(
      (item) =>
        item.uid === attempt.uid &&
        item.status === 'in_progress' &&
        item.expiresAt > attempt.startedAt,
    );
    if (active) return { status: 'active' as const, attempt: structuredClone(active) };
    if (
      enforceVoucher &&
      Object.values(attempts).some(
        (item) =>
          item.uid === attempt.uid &&
          item.tierId === attempt.tierId &&
          (item.status === 'failed' || item.status === 'expired') &&
          item.finishedAt !== null &&
          item.finishedAt + retakeCooldownMs > attempt.startedAt,
      )
    )
      return { status: 'retake_cooldown' as const };
    const previous = this.d.entitlements?.[attempt.uid];
    if (
      enforceVoucher &&
      previous?.retakeCooldownUntil &&
      previous.retakeCooldownUntil > attempt.startedAt
    )
      return { status: 'retake_cooldown' as const };
    if (enforceVoucher && (!previous || (previous.vouchers[attempt.tierId] ?? 0) < 1))
      return { status: 'voucher_required' as const };
    if (enforceVoucher && previous) {
      (this.d.entitlements ??= {})[attempt.uid] = {
        ...previous,
        vouchers: { ...previous.vouchers, [attempt.tierId]: previous.vouchers[attempt.tierId] - 1 },
        updatedAt: attempt.startedAt,
      };
    }
    attempts[attempt.id] = structuredClone(attempt);
    try {
      this.save();
    } catch (error) {
      delete attempts[attempt.id];
      if (previous) this.d.entitlements![attempt.uid] = previous;
      throw error;
    }
    return { status: 'created' as const, attempt: structuredClone(attempt) };
  }
  async getExamAttempt(id: string): Promise<ExamAttemptRecord | null> {
    const found = this.d.examAttempts?.[id];
    if (!found) return null;
    return { ...found, stages: found.stages.map((s) => ({ ...s })) };
  }
  async listExamAttempts(uid?: string): Promise<ExamAttemptRecord[]> {
    return Object.values(this.d.examAttempts ?? {})
      .filter((a) => !uid || a.uid === uid)
      .sort((a, b) => b.startedAt - a.startedAt)
      .map((a) => ({ ...a, stages: a.stages.map((s) => ({ ...s })) }));
  }
  async claimMission(
    claim: MissionClaimRecord,
  ): Promise<{ created: boolean; record: MissionClaimRecord }> {
    const id = missionClaimDocId(claim.uid, claim.periodKey, claim.missionId);
    const claims = (this.d.missionClaims ??= {});
    if (claims[id]) {
      return { created: false, record: { ...claims[id] } };
    }
    const record: MissionClaimRecord = { ...claim, id };
    claims[id] = record;
    this.save();
    return { created: true, record: { ...record } };
  }
  async listMissionClaims(uid: string): Promise<MissionClaimRecord[]> {
    return Object.values(this.d.missionClaims ?? {})
      .filter((c) => c.uid === uid)
      .sort((a, b) => b.claimedAt - a.claimedAt)
      .map((c) => ({ ...c }));
  }
  async getMissionBonusXp(uid: string): Promise<number> {
    let total = 0;
    for (const c of Object.values(this.d.missionClaims ?? {})) {
      if (c.uid === uid) total += c.rewardXp;
    }
    return total;
  }
  async listAllMissionClaims(): Promise<MissionClaimRecord[]> {
    return Object.values(this.d.missionClaims ?? {})
      .sort((a, b) => b.claimedAt - a.claimedAt)
      .map((c) => ({ ...c }));
  }
  async getTopicProgress(uid: string): Promise<TopicProgressData> {
    const rec = this.d.topicProgress?.[uid];
    if (!rec) return {};
    return JSON.parse(JSON.stringify(rec.topics)) as TopicProgressData;
  }
  async saveTopicProgress(uid: string, data: TopicProgressData): Promise<TopicProgressData> {
    const copy = JSON.parse(JSON.stringify(data)) as TopicProgressData;
    (this.d.topicProgress ??= {})[uid] = {
      uid,
      topics: copy,
      updatedAt: Date.now(),
    };
    this.save();
    return JSON.parse(JSON.stringify(copy)) as TopicProgressData;
  }
  async updateTopicProgressEntry(
    uid: string,
    slug: string,
    update: (entry: TopicProgressEntry) => TopicProgressEntry,
  ): Promise<TopicProgressEntry> {
    const topics = this.d.topicProgress?.[uid]?.topics ?? {};
    const current = Object.hasOwn(topics, slug) ? topics[slug]! : { read: false };
    const entry = { ...update(current), revision: (current.revision ?? 0) + 1 };
    const saved = await this.saveTopicProgress(uid, { ...topics, [slug]: entry });
    return saved[slug]!;
  }
  getPlatformStateSync<T = unknown>(key: string): T | null {
    const rec = this.d.platformState?.[key];
    if (!rec) return null;
    return JSON.parse(JSON.stringify(rec.value)) as T;
  }
  async getPlatformState<T = unknown>(key: string): Promise<T | null> {
    return this.getPlatformStateSync<T>(key);
  }
  async setPlatformState<T = unknown>(key: string, value: T): Promise<void> {
    (this.d.platformState ??= {})[key] = {
      key,
      value: JSON.parse(JSON.stringify(value)),
      updatedAt: Date.now(),
    };
    this.save();
  }
  async updatePlatformState<T = unknown>(
    key: string,
    update: (current: T | null) => T,
  ): Promise<T> {
    const next = update(this.getPlatformStateSync<T>(key));
    await this.setPlatformState(key, next);
    return next;
  }
  async listSeasons(): Promise<SeasonRecord[]> {
    return Object.values(this.d.seasons ?? {})
      .sort((a, b) => b.startsAt - a.startsAt)
      .map((s) => ({ ...s }));
  }
  async saveSeason(season: SeasonRecord): Promise<void> {
    const validated = SeasonSchema.parse(season);
    (this.d.seasons ??= {})[validated.id] = { ...validated };
    this.save();
  }
  async putFlagHash(hash: string, uid: string, labId: string): Promise<void> {
    const validated = FlagIndexSchema.parse({ hash, uid, labId, createdAt: Date.now() });
    const existing = this.d.flagIndex?.[validated.hash];
    if (existing && existing.uid === uid && existing.labId === labId) return;
    (this.d.flagIndex ??= {})[validated.hash] = validated;
    this.save();
  }
  async lookupFlagHash(hash: string): Promise<{ uid: string; labId: string } | null> {
    const found = this.d.flagIndex?.[hash];
    if (!found) return null;
    return { uid: found.uid, labId: found.labId };
  }
  async getEntitlement(uid: string): Promise<EntitlementRecord | null> {
    const found = this.d.entitlements?.[uid];
    if (!found) return null;
    return JSON.parse(JSON.stringify(found)) as EntitlementRecord;
  }
  async saveEntitlement(record: EntitlementRecord): Promise<void> {
    const validated = EntitlementSchema.parse(record);
    (this.d.entitlements ??= {})[validated.uid] = JSON.parse(
      JSON.stringify(validated),
    ) as EntitlementRecord;
    this.save();
  }
  async updateEntitlement(
    uid: string,
    update: (current: EntitlementRecord | null) => EntitlementRecord,
  ): Promise<EntitlementRecord> {
    const next = update(await this.getEntitlement(uid));
    await this.saveEntitlement(next);
    return next;
  }
  async listEntitlements(): Promise<EntitlementRecord[]> {
    return JSON.parse(JSON.stringify(Object.values(this.d.entitlements ?? {})));
  }
  async consumeExamVoucher(
    uid: string,
    tierId: ExamTierId,
    now = Date.now(),
  ): Promise<
    | { ok: true; remaining: number; entitlement: EntitlementRecord }
    | { ok: false; reason: 'voucher_required' | 'retake_cooldown'; entitlement: EntitlementRecord }
  > {
    const existing = this.d.entitlements?.[uid];
    const current: EntitlementRecord = existing
      ? (JSON.parse(JSON.stringify(existing)) as EntitlementRecord)
      : {
          uid,
          plan: 'free',
          status: 'active',
          vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
          receipts: [],
          updatedAt: now,
        };
    if (current.retakeCooldownUntil && current.retakeCooldownUntil > now) {
      return { ok: false, reason: 'retake_cooldown', entitlement: current };
    }
    const available = current.vouchers[tierId] ?? 0;
    if (available < 1) {
      return { ok: false, reason: 'voucher_required', entitlement: current };
    }
    const next: EntitlementRecord = {
      ...current,
      vouchers: {
        ...current.vouchers,
        [tierId]: available - 1,
      },
      updatedAt: now,
    };
    const validated = EntitlementSchema.parse(next);
    (this.d.entitlements ??= {})[uid] = JSON.parse(JSON.stringify(validated)) as EntitlementRecord;
    this.save();
    return {
      ok: true,
      remaining: validated.vouchers[tierId],
      entitlement: JSON.parse(JSON.stringify(validated)) as EntitlementRecord,
    };
  }
  async createQuoteRequest(quote: QuoteRequestRecord): Promise<void> {
    const validated = QuoteRequestSchema.parse({
      ...quote,
      contactEmail: quote.contactEmail.trim().toLowerCase(),
    });
    (this.d.quoteRequests ??= {})[validated.id] = JSON.parse(
      JSON.stringify(validated),
    ) as QuoteRequestRecord;
    this.save();
  }
  async listQuoteRequests(uid?: string): Promise<QuoteRequestRecord[]> {
    return Object.values(this.d.quoteRequests ?? {})
      .filter((q) => !uid || q.uid === uid)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((q) => JSON.parse(JSON.stringify(q)) as QuoteRequestRecord);
  }
  async hasProcessedWebhook(eventId: string): Promise<boolean> {
    return Boolean(this.d.processedWebhooks?.[eventId]);
  }
  async fulfillBillingEvent(
    uid: string,
    eventId: string,
    provider: string,
    ts: number,
    update: (current: EntitlementRecord | null) => EntitlementRecord,
  ) {
    const previous = this.d.entitlements?.[uid];
    if (this.d.processedWebhooks?.[eventId]) {
      return { duplicate: true, entitlement: previous ? structuredClone(previous) : null };
    }
    const next = EntitlementSchema.parse(update(previous ? structuredClone(previous) : null));
    const ledger = ProcessedWebhookSchema.parse({ eventId, provider, processedAt: ts });
    const entitlements = (this.d.entitlements ??= {});
    const processed = (this.d.processedWebhooks ??= {});
    entitlements[uid] = next;
    processed[eventId] = ledger;
    try {
      this.save();
    } catch (error) {
      if (previous) entitlements[uid] = previous;
      else delete entitlements[uid];
      delete processed[eventId];
      throw error;
    }
    return { duplicate: false, entitlement: structuredClone(next) };
  }
  async markWebhookProcessed(eventId: string, provider: string, ts = Date.now()): Promise<boolean> {
    const ledger = (this.d.processedWebhooks ??= {});
    if (ledger[eventId]) return false;
    ledger[eventId] = ProcessedWebhookSchema.parse({
      eventId,
      provider,
      processedAt: ts,
    });
    this.save();
    return true;
  }
  async saveOrganization(org: OrganizationRecord): Promise<void> {
    const current = this.d.organizations?.[org.id];
    if (current && current.ownerUid !== org.ownerUid) {
      throw new Error('Organization ownership changed; reload before updating.');
    }
    if (!current && this.d.accountDeletions?.[docPath.accountDeletion(org.ownerUid)]) {
      throw new OrganizationOwnerUnavailableError();
    }
    const normalized: OrganizationRecord = {
      ...org,
      memberUids: [...new Set(org.members.map((m) => m.uid))],
    };
    const validated = OrganizationSchema.parse(normalized);
    (this.d.organizations ??= {})[validated.id] = JSON.parse(
      JSON.stringify(validated),
    ) as OrganizationRecord;
    this.save();
  }
  async updateOrganization<T>(
    id: string,
    update: (current: OrganizationRecord | null) => {
      organization?: OrganizationRecord;
      result: T;
    },
  ): Promise<T> {
    const current = this.d.organizations?.[id];
    const { organization, result } = update(current ? structuredClone(current) : null);
    if (organization) {
      if (
        (!current || current.ownerUid !== organization.ownerUid) &&
        this.d.accountDeletions?.[docPath.accountDeletion(organization.ownerUid)]
      ) {
        throw new OrganizationOwnerUnavailableError();
      }
      const normalized = OrganizationSchema.parse({
        ...organization,
        memberUids: [...new Set(organization.members.map((member) => member.uid))],
      });
      (this.d.organizations ??= {})[normalized.id] = structuredClone(normalized);
      this.save();
    }
    return result;
  }
  async getOrganization(orgId: string): Promise<OrganizationRecord | null> {
    const found = this.d.organizations?.[orgId];
    if (!found) return null;
    return JSON.parse(JSON.stringify(found)) as OrganizationRecord;
  }
  async getOrganizationBySlug(slug: string): Promise<OrganizationRecord | null> {
    const norm = slug.trim().toLowerCase();
    if (!norm) return null;
    for (const org of Object.values(this.d.organizations ?? {})) {
      if (org.slug.trim().toLowerCase() === norm) {
        return JSON.parse(JSON.stringify(org)) as OrganizationRecord;
      }
    }
    return null;
  }
  async listOrganizationsForUser(uid: string): Promise<OrganizationRecord[]> {
    return Object.values(this.d.organizations ?? {})
      .filter((org) => org.ownerUid === uid || org.members.some((m) => m.uid === uid))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((org) => JSON.parse(JSON.stringify(org)) as OrganizationRecord);
  }
  async createOrgInvite(invite: OrgInviteRecord): Promise<void> {
    const validated = OrgInviteSchema.parse({
      ...invite,
      email: invite.email.trim().toLowerCase(),
    });
    (this.d.orgInvites ??= {})[validated.id] = JSON.parse(
      JSON.stringify(validated),
    ) as OrgInviteRecord;
    this.save();
  }
  async getOrgInvite(inviteId: string): Promise<OrgInviteRecord | null> {
    const found = this.d.orgInvites?.[inviteId];
    if (!found) return null;
    return JSON.parse(JSON.stringify(found)) as OrgInviteRecord;
  }
  async listOrgInvitesForOrg(orgId: string): Promise<OrgInviteRecord[]> {
    return Object.values(this.d.orgInvites ?? {})
      .filter((inv) => inv.orgId === orgId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((inv) => JSON.parse(JSON.stringify(inv)) as OrgInviteRecord);
  }
  async listOrgInvitesForEmail(email: string): Promise<OrgInviteRecord[]> {
    const norm = email.trim().toLowerCase();
    if (!norm) return [];
    return Object.values(this.d.orgInvites ?? {})
      .filter((inv) => inv.email.trim().toLowerCase() === norm)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((inv) => JSON.parse(JSON.stringify(inv)) as OrgInviteRecord);
  }
  async updateOrgInvite(
    inviteId: string,
    patch: Partial<Pick<OrgInviteRecord, 'status' | 'respondedAt'>>,
  ): Promise<OrgInviteRecord | null> {
    const existing = this.d.orgInvites?.[inviteId];
    if (!existing) return null;
    const updated = OrgInviteSchema.parse({
      ...existing,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.respondedAt !== undefined ? { respondedAt: patch.respondedAt } : {}),
    });
    this.d.orgInvites![inviteId] = JSON.parse(JSON.stringify(updated)) as OrgInviteRecord;
    this.save();
    return JSON.parse(JSON.stringify(updated)) as OrgInviteRecord;
  }
  async anonymizeUserAuditLogs(uid: string, replacementUid: string): Promise<number> {
    const logs = this.d.auditLogs ?? [];
    let count = 0;
    for (const entry of logs) {
      let touched = false;
      if (entry.uid === uid) {
        entry.uid = replacementUid;
        touched = true;
      }
      if (entry.targetId === uid) {
        entry.targetId = replacementUid;
        touched = true;
      }
      if (touched) {
        if (entry.metadata) {
          const cleanMeta: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(entry.metadata)) {
            if (/email|name|ip|handle|phone/i.test(k)) {
              cleanMeta[k] = '[REDACTED_GDPR]';
            } else {
              cleanMeta[k] = v;
            }
          }
          entry.metadata = cleanMeta;
        }
        count += 1;
      }
    }
    if (count > 0) this.save();
    return count;
  }
  async listSubmissions(f: { uid?: string; labId?: string; limit?: number }) {
    return this.d.submissions
      .filter((x) => (!f.uid || x.uid === f.uid) && (!f.labId || x.labId === f.labId))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, f.limit ?? 100);
  }
  async addEvent(e: ActivityEvent) {
    this.d.events.push(e);
    this.save();
  }
  async listEvents(limit = 100, uid?: string) {
    return this.d.events
      .filter((e) => !uid || e.uid === uid)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, limit);
  }
  async getIdentity(k: string) {
    return this.d.identities[k] ?? null;
  }
  async linkIdentity(k: string, u: string) {
    const deletion = this.d.accountDeletions?.[docPath.accountDeletion(u)];
    if (deletion && deletion !== 'failed') throw new AccountDeletionUnavailableError();
    this.d.identities[k] = u;
    this.save();
  }
  async listUserIdentities(uid: string): Promise<string[]> {
    return Object.entries(this.d.identities)
      .filter(([, u]) => u === uid)
      .map(([k]) => k);
  }
  async listIdentities() {
    return Object.entries(this.d.identities).map(([key, uid]) => ({ uid, key }));
  }
  async claimInvite(h: string, k: string) {
    const cur = this.d.claims[h];
    if (cur && cur !== k) return false;
    this.d.claims[h] = k;
    this.save();
    return true;
  }
  async rateHitInfo(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const r = this.d.rate[key];
    if (!r || now - r.start >= windowMs) {
      this.d.rate[key] = { start: now, n: 1 };
      this.save();
      const resetAt = now + windowMs;
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - 1),
        resetAt,
        retryAfterSeconds: 0,
      };
    }
    const resetAt = r.start + windowMs;
    if (r.n >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
      };
    }
    r.n++;
    this.save();
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - r.n),
      resetAt,
      retryAfterSeconds: 0,
    };
  }
  async rateHit(key: string, limit: number, windowMs: number) {
    return (await this.rateHitInfo(key, limit, windowMs)).allowed;
  }
  async ratePeek(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const r = this.d.rate[key];
    if (!r || now - r.start >= windowMs) {
      return {
        allowed: true,
        limit,
        remaining: limit,
        resetAt: now + windowMs,
        retryAfterSeconds: 0,
      };
    }
    const resetAt = r.start + windowMs;
    if (r.n >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
      };
    }
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - r.n),
      resetAt,
      retryAfterSeconds: 0,
    };
  }
  async exportUserData(uid: string): Promise<UserExport> {
    const prefix = `${uid}_`;
    const progress: Record<string, Progress> = {};
    for (const entry of await this.listUserProgress(uid)) {
      progress[entry.labId] = entry.progress;
    }
    const notes: Record<string, string[]> = {};
    const noteEntries: Record<string, NoteEntry[]> = {};
    for (const [k, v] of Object.entries(this.d.notes)) {
      if (!k.startsWith(prefix)) continue;
      const labId = k.slice(prefix.length);
      notes[labId] = [...v];
      noteEntries[labId] = await this.listNoteEntries(uid, labId);
    }
    const apiTokens = (await this.listApiTokens(uid)).map(({ tokenHash: _hash, ...rest }) => rest);
    const sessions = await this.listSessions(uid);
    return {
      exportedAt: new Date().toISOString(),
      user: exportUserProfile(this.d.users[uid]),
      progress,
      submissions: this.d.submissions.filter((s) => s.uid === uid),
      notes,
      noteEntries,
      reviews: this.d.reviews.filter((r) => r.uid === uid),
      communityWriteups: (this.d.communityWriteups ?? []).filter((w) => w.uid === uid),
      examAttempts: await this.listExamAttempts(uid),
      missionClaims: await this.listMissionClaims(uid),
      topicProgress: await this.getTopicProgress(uid),
      entitlement: await this.getEntitlement(uid),
      events: this.d.events.filter((e) => e.uid === uid),
      identities: Object.entries(this.d.identities)
        .filter(([, u]) => u === uid)
        .map(([k]) => k),
      bookmarks: await this.listBookmarks(uid),
      certificates: await this.listCertificates(uid),
      apiTokens,
      sessions,
    };
  }
  async beginAccountDeletion(
    uid: string,
    options?: { requireMissingUser?: boolean },
  ): Promise<AccountDeletionStart> {
    const key = docPath.accountDeletion(uid);
    if (options?.requireMissingUser && this.d.users[uid]) return { status: 'profile_exists' };
    if (this.d.accountDeletions?.[key] && this.d.accountDeletions[key] !== 'failed')
      return { status: 'in_progress' };
    const owned = Object.values(this.d.organizations ?? {})
      .filter((org) => org.ownerUid === uid)
      .map(({ id, name }) => ({ id, name }));
    if (owned.length) return { status: 'owns_organizations', organizations: owned };
    (this.d.accountDeletions ??= {})[key] = 'deleting';
    this.save();
    return { status: 'started' };
  }
  async claimAccountDeletionRecovery(uid: string): Promise<AccountDeletionRecoveryStart> {
    const key = docPath.accountDeletion(uid);
    const state = this.d.accountDeletions?.[key];
    if (!state || state === 'deleted') return { status: 'not_found' };
    if (state === 'failed' && this.d.users[uid]) return { status: 'profile_exists' };
    const owned = Object.values(this.d.organizations ?? {})
      .filter((org) => org.ownerUid === uid)
      .map(({ id, name }) => ({ id, name }));
    if (owned.length) return { status: 'owns_organizations', organizations: owned };
    (this.d.accountDeletions ??= {})[key] = 'recovering';
    this.save();
    return { status: 'started' };
  }
  async finishAccountDeletion(
    uid: string,
    completed: boolean,
    options?: { recovery?: boolean },
  ): Promise<void> {
    const key = docPath.accountDeletion(uid);
    const records = this.d.accountDeletions;
    const state = records?.[key];
    if (!state || state === 'deleted') return;
    if (state === 'recovering') {
      if (options?.recovery && completed) records![key] = 'deleted';
      this.save();
      return;
    }
    if (options?.recovery) return;
    if (completed) records![key] = 'deleted';
    else if (!this.d.users[uid]) records![key] = 'failed';
    else delete records![key];
    this.save();
  }
  async canResumeAccountDeletion(uid: string): Promise<boolean> {
    return this.d.accountDeletions?.[docPath.accountDeletion(uid)] === 'failed';
  }
  async isAccountDeletionBlocking(uid: string): Promise<boolean> {
    const state = this.d.accountDeletions?.[docPath.accountDeletion(uid)];
    return Boolean(state && state !== 'failed');
  }
  async deleteUserIdentities(uid: string): Promise<void> {
    for (const [key, owner] of Object.entries(this.d.identities)) {
      if (owner === uid) delete this.d.identities[key];
    }
    this.save();
  }
  async deleteUserData(uid: string, options?: { preserveIdentities?: boolean }): Promise<void> {
    if (Object.values(this.d.organizations ?? {}).some((org) => org.ownerUid === uid)) {
      throw new Error('Transfer organization ownership before deleting this user.');
    }
    const prefix = `${uid}_`;
    const revokedSessionIds: string[] = [];
    delete this.d.users[uid];
    for (const [k, v] of Object.entries(this.d.progress)) {
      if (v.uid === uid || k.startsWith(prefix)) delete this.d.progress[k];
    }
    for (const k of Object.keys(this.d.notes)) if (k.startsWith(prefix)) delete this.d.notes[k];
    for (const k of Object.keys(this.d.noteEntries ?? {}))
      if (k.startsWith(prefix)) delete this.d.noteEntries![k];
    if (this.d.communityWriteups) {
      this.d.communityWriteups = this.d.communityWriteups.filter((w) => w.uid !== uid);
    }
    for (const [k, v] of Object.entries(this.d.examAttempts ?? {})) {
      if (v.uid === uid) delete this.d.examAttempts![k];
    }
    for (const [k, v] of Object.entries(this.d.missionClaims ?? {})) {
      if (v.uid === uid) delete this.d.missionClaims![k];
    }
    if (this.d.topicProgress?.[uid]) {
      delete this.d.topicProgress[uid];
    }
    if (this.d.entitlements?.[uid]) {
      delete this.d.entitlements[uid];
    }
    for (const org of Object.values(this.d.organizations ?? {})) {
      const before = org.members.length;
      org.members = org.members.filter((m) => m.uid !== uid);
      if (org.members.length !== before) {
        org.memberUids = [...new Set(org.members.map((m) => m.uid))];
        org.updatedAt = Date.now();
      }
    }
    for (const [k, v] of Object.entries(this.d.flagIndex ?? {})) {
      if (v.uid === uid) delete this.d.flagIndex![k];
    }
    for (const k of Object.keys(this.d.bookmarks ?? {}))
      if (k.startsWith(prefix)) delete this.d.bookmarks![k];
    for (const k of Object.keys(this.d.certificates ?? {}))
      if (k.startsWith(prefix)) delete this.d.certificates![k];
    for (const [k, v] of Object.entries(this.d.apiTokens ?? {}))
      if (v.uid === uid) delete this.d.apiTokens![k];
    for (const [k, v] of Object.entries(this.d.sessions ?? {})) {
      if (v.uid === uid) {
        revokedSessionIds.push(v.id);
        delete this.d.sessions![k];
      }
    }
    this.d.submissions = this.d.submissions.filter((s) => s.uid !== uid);
    this.d.reviews = this.d.reviews.filter((r) => r.uid !== uid);
    this.d.events = this.d.events.filter((e) => e.uid !== uid);
    if (!options?.preserveIdentities) {
      for (const [k, u] of Object.entries(this.d.identities))
        if (u === uid) delete this.d.identities[k];
    }
    this.save();
    await this.notifySessionRevoked(revokedSessionIds);
  }
  async createInvite(inv: InviteRecord): Promise<void> {
    (this.d.invites ??= {})[inv.code] = inv;
    this.save();
  }
  async getInvite(code: string): Promise<InviteRecord | null> {
    return this.d.invites?.[code] ?? null;
  }
  async listInvites(): Promise<InviteRecord[]> {
    return Object.values(this.d.invites ?? {}).sort((a, b) => b.createdAt - a.createdAt);
  }
  async revokeInvite(code: string): Promise<boolean> {
    const inv = this.d.invites?.[code];
    if (!inv) return false;
    inv.revoked = true;
    this.save();
    return true;
  }
  async pruneOldSubmissions(maxAgeMs: number, opts?: { dryRun?: boolean }): Promise<number> {
    const cutoff = Date.now() - maxAgeMs;
    const oldCount = this.d.submissions.filter((s) => s.ts < cutoff).length;
    if (opts?.dryRun) return oldCount;
    if (oldCount > 0) {
      this.d.submissions = this.d.submissions.filter((s) => s.ts >= cutoff);
      this.save();
    }
    return oldCount;
  }
}

/**
 * Firestore. firebase-admin nạp động để dev không cần cài.
 * Không có collection flag. Security rules: deny all, client không nói chuyện trực tiếp.
 */
export async function firestoreStore(): Promise<PortalStore> {
  const app = await adminApp();
  const { FieldPath, getFirestore } = await import('firebase-admin/firestore');
  // Tên database: mặc định "(default)"; console mới có thể tạo tên "default" (không ngoặc).
  const dbId = process.env.FIRESTORE_DATABASE_ID;
  const db = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore();
  const pid = progressDocId;
  // Old versions could write notes without creating their progress parent. Query
  // document names only, then verify parent ownership before reading note data.
  const legacyNoteGroups = async (uid: string, knownParents: Set<string>) => {
    const prefix = `${uid}_`;
    const lower = db.doc(`${C.progress}/${prefix}/notes/0`);
    const upper = db.doc(`${C.progress}/${prefix}\uf8ff/notes/0`);
    const snap = await db
      .collectionGroup('notes')
      .orderBy(FieldPath.documentId())
      .startAt(lower)
      .endBefore(upper)
      .select()
      .get();
    const groups = new Map<
      string,
      { labId: string; parent: ReturnType<typeof db.doc>; refs: Array<ReturnType<typeof db.doc>> }
    >();
    for (const note of snap.docs) {
      const parent = note.ref.parent.parent;
      if (
        !parent ||
        parent.parent.path !== C.progress ||
        knownParents.has(parent.id) ||
        !parent.id.startsWith(prefix)
      )
        continue;
      const labId = parent.id.slice(prefix.length);
      // Lab IDs cannot contain underscores, so a longer UID cannot match.
      if (!LAB_ID_LEGACY_PATTERN.test(labId)) continue;
      const group = groups.get(parent.id) ?? { labId, parent, refs: [] };
      group.refs.push(note.ref);
      groups.set(parent.id, group);
    }
    const candidates = [...groups.values()];
    for (let i = 0; i < candidates.length; i += 100) {
      const batch = candidates.slice(i, i + 100);
      const parents = await db.getAll(...batch.map((group) => group.parent));
      for (let j = 0; j < batch.length; j++) {
        const raw = parents[j].data();
        if (
          raw &&
          ((raw.uid != null && raw.uid !== uid) ||
            (raw.labId != null && raw.labId !== batch[j].labId))
        ) {
          throw new Error('Conflicting legacy note ownership');
        }
      }
    }
    return candidates;
  };
  const sessionRevokedListeners: Array<(sessionId: string) => void | Promise<void>> = [];
  const notifySessionRevoked = async (sessionIds: readonly string[]) => {
    if (sessionIds.length === 0 || sessionRevokedListeners.length === 0) return;
    for (const sid of sessionIds) {
      for (const listener of sessionRevokedListeners) {
        await Promise.resolve(listener(sid)).catch(() => {});
      }
    }
  };
  const runFirestoreRateHit = async (
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<RateLimitResult> => {
    const ref = db.doc(docPath.rate(key));
    try {
      return await db.runTransaction(
        async (tx) => {
          const s = await tx.get(ref);
          const now = Date.now();
          const r = s.exists ? (s.data() as { start: number; n: number } | undefined) : null;
          if (!r || now - r.start >= windowMs) {
            tx.set(ref, { start: now, n: 1, expireAt: new Date(now + windowMs + 3600_000) });
            return {
              allowed: true,
              limit,
              remaining: Math.max(0, limit - 1),
              resetAt: now + windowMs,
              retryAfterSeconds: 0,
            };
          }
          const resetAt = r.start + windowMs;
          if (r.n >= limit) {
            return {
              allowed: false,
              limit,
              remaining: 0,
              resetAt,
              retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
            };
          }
          const nextN = r.n + 1;
          tx.update(ref, { n: nextN });
          return {
            allowed: true,
            limit,
            remaining: Math.max(0, limit - nextN),
            resetAt,
            retryAfterSeconds: 0,
          };
        },
        { maxAttempts: 10 },
      );
    } catch (e: unknown) {
      const code = (e as { code?: unknown } | null)?.code;
      if (code === 10 || code === 'aborted') {
        const resetAt = Date.now() + windowMs;
        return {
          allowed: false,
          limit,
          remaining: 0,
          resetAt,
          retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
        };
      }
      throw e;
    } // tranh chấp quá nặng (nộp song song dồn dập): coi như vượt hạn mức
  };
  return {
    async getUser(id) {
      const s = await db.doc(docPath.user(id)).get();
      return s.exists ? parseDoc(UserSchema, s.data(), docPath.user(id)) : null;
    },
    async findUserByHandle(handle) {
      const norm = normalizeHandle(handle);
      if (!norm) return null;
      const byLower = await db.collection(C.users).where('handleLower', '==', norm).limit(1).get();
      if (!byLower.empty) {
        const doc = byLower.docs[0];
        return parseDoc(UserSchema, doc.data(), docPath.user(doc.id));
      }
      const trimmed = handle.trim().replace(/^@+/, '');
      const byExact = await db.collection(C.users).where('handle', '==', trimmed).limit(1).get();
      if (!byExact.empty) {
        const doc = byExact.docs[0];
        return parseDoc(UserSchema, doc.data(), docPath.user(doc.id));
      }
      return null;
    },
    async putUser(u) {
      const ref = db.doc(docPath.user(u.id));
      await db.runTransaction(async (tx) => {
        const [x, deletion] = await Promise.all([
          tx.get(ref),
          tx.get(db.doc(docPath.accountDeletion(u.id))),
        ]);
        if (deletion.exists && deletion.get('status') !== 'failed') {
          throw new AccountDeletionUnavailableError();
        }
        // createdAt chỉ đặt lần đầu; các lần sau giữ nguyên, merge để không mất trường khác.
        const existingData = x.exists
          ? (x.data() as { createdAt?: unknown } | undefined)
          : undefined;
        const existingCreatedAt =
          typeof existingData?.createdAt === 'number' ? existingData.createdAt : undefined;
        const normalized: User = {
          ...u,
          createdAt: existingCreatedAt ?? u.createdAt ?? Date.now(),
        };
        if (normalized.handle !== undefined) {
          const norm = normalizeHandle(normalized.handle);
          normalized.handleLower = norm || undefined;
          if (!norm) normalized.handle = undefined;
        }
        if (u.showOnLeaderboard !== undefined) {
          normalized.leaderboardOptIn = u.showOnLeaderboard;
        } else if (
          normalized.showOnLeaderboard !== undefined &&
          normalized.leaderboardOptIn === undefined
        ) {
          normalized.leaderboardOptIn = normalized.showOnLeaderboard;
        }
        tx.set(ref, serializeDoc(UserSchema, normalized), { merge: true });
      });
    },
    async listUsers() {
      return parseDocList(
        UserSchema,
        (await db.collection(C.users).get()).docs.map((d) => d.data()),
        C.users,
      );
    },
    async getProgress(u, l) {
      const s = await db.doc(docPath.progress(u, l)).get();
      return s.exists
        ? (parseDoc(ProgressSchema, s.data(), docPath.progress(u, l)) ?? emptyProgress())
        : emptyProgress();
    },
    async putProgress(u, l, p) {
      await db.doc(docPath.progress(u, l)).set({
        ...serializeDoc(ProgressSchema, p),
        uid: u,
        labId: l,
        updatedAt: Date.now(),
      });
    },
    async listUserProgress(uid) {
      const snap = await db.collection(C.progress).where('uid', '==', uid).get();
      const out: ProgressEntry[] = [];
      for (const doc of snap.docs) {
        const raw = doc.data();
        const parsed = parseDoc(ProgressSchema, raw, `${C.progress}/${doc.id}`);
        if (!parsed) continue;
        const labId =
          typeof raw?.labId === 'string' && raw.labId
            ? raw.labId
            : doc.id.startsWith(`${uid}_`)
              ? doc.id.slice(uid.length + 1)
              : '';
        if (labId) out.push({ uid, labId, progress: parsed });
      }
      return out;
    },
    async listAllProgress() {
      const progSnap = await db.collection(C.progress).get();
      // Only legacy documents without uid/labId need the user list to split their id.
      const hasLegacyDoc = progSnap.docs.some((d) => {
        const raw = d.data();
        return !raw?.uid || !raw?.labId;
      });
      const userIds = hasLegacyDoc
        ? (await db.collection(C.users).get()).docs.map((d) => d.id)
        : [];
      const out: ProgressEntry[] = [];
      for (const doc of progSnap.docs) {
        const raw = doc.data();
        const parsed = parseDoc(ProgressSchema, raw, `${C.progress}/${doc.id}`);
        if (!parsed) continue;
        let uid = typeof raw?.uid === 'string' ? raw.uid : '';
        let labId = typeof raw?.labId === 'string' ? raw.labId : '';
        if (!uid || !labId) {
          for (const candidate of userIds) {
            if (doc.id.startsWith(`${candidate}_`)) {
              uid = candidate;
              labId = doc.id.slice(candidate.length + 1);
              break;
            }
          }
        }
        if (uid && labId) out.push({ uid, labId, progress: parsed });
      }
      return out;
    },
    async listBookmarks(uid) {
      const snap = await db.collection(C.bookmarks).where('uid', '==', uid).get();
      return parseDocList(
        BookmarkSchema,
        snap.docs.map((d) => d.data()),
        C.bookmarks,
      ).sort((a, b) => b.createdAt - a.createdAt);
    },
    async addBookmark(uid, labId) {
      const ref = db.doc(docPath.bookmark(uid, labId));
      const existing = await ref.get();
      if (existing.exists) {
        const parsed = parseDoc(BookmarkSchema, existing.data(), docPath.bookmark(uid, labId));
        if (parsed) return parsed;
      }
      const item: Bookmark = { uid, labId, createdAt: Date.now() };
      await ref.set(serializeDoc(BookmarkSchema, item));
      return item;
    },
    async removeBookmark(uid, labId) {
      await db.doc(docPath.bookmark(uid, labId)).delete();
    },
    async listCertificates(uid) {
      const snap = await db.collection(C.certificates).where('uid', '==', uid).get();
      return parseDocList(
        CertificateSchema,
        snap.docs.map((d) => d.data()),
        C.certificates,
      ).sort((a, b) => b.issuedAt - a.issuedAt);
    },
    async findCertificateById(certId) {
      const snap = await db.collection(C.certificates).where('id', '==', certId).limit(1).get();
      if (snap.empty) return null;
      const doc = snap.docs[0];
      return parseDoc(CertificateSchema, doc.data(), `${C.certificates}/${doc.id}`);
    },
    async listAllCertificates() {
      const snap = await db.collection(C.certificates).get();
      return parseDocList(
        CertificateSchema,
        snap.docs.map((d) => d.data()),
        C.certificates,
      ).sort((a, b) => b.issuedAt - a.issuedAt);
    },
    async putCertificate(cert) {
      await db
        .doc(docPath.certificate(cert.uid, cert.pathId))
        .set(serializeDoc(CertificateSchema, cert));
    },
    async createApiToken(token) {
      await db.doc(docPath.apiToken(token.id)).set(serializeDoc(ApiTokenSchema, token));
    },
    async listApiTokens(uid) {
      const snap = await db.collection(C.apiTokens).where('uid', '==', uid).get();
      return parseDocList(
        ApiTokenSchema,
        snap.docs.map((d) => d.data()),
        C.apiTokens,
      ).sort((a, b) => b.createdAt - a.createdAt);
    },
    async findApiTokenByHash(hash) {
      const snap = await db.collection(C.apiTokens).where('tokenHash', '==', hash).limit(1).get();
      if (snap.empty) return null;
      const doc = snap.docs[0];
      return parseDoc(ApiTokenSchema, doc.data(), docPath.apiToken(doc.id));
    },
    async touchApiToken(tokenId, lastUsedAt) {
      await db.doc(docPath.apiToken(tokenId)).set({ lastUsedAt }, { merge: true });
    },
    async revokeApiToken(uid, tokenId) {
      const ref = db.doc(docPath.apiToken(tokenId));
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.uid !== uid) return false;
      await ref.update({ revoked: true, revokedAt: Date.now() });
      return true;
    },
    async recordSession(session) {
      const ref = db.doc(docPath.session(session.id));
      await db.runTransaction(async (tx) => {
        const deletion = await tx.get(db.doc(docPath.accountDeletion(session.uid)));
        if (deletion.exists && deletion.get('status') !== 'failed')
          throw new AccountDeletionUnavailableError();
        tx.set(ref, serializeDoc(UserSessionSchema, session), { merge: true });
      });
    },
    async getSession(sessionId) {
      const snap = await db.doc(docPath.session(sessionId)).get();
      return snap.exists
        ? parseDoc(UserSessionSchema, snap.data(), docPath.session(sessionId))
        : null;
    },
    async listSessions(uid) {
      const snap = await db.collection(C.sessions).where('uid', '==', uid).get();
      return parseDocList(
        UserSessionSchema,
        snap.docs.map((d) => d.data()),
        C.sessions,
      ).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
    },
    onSessionRevoked(listener) {
      sessionRevokedListeners.push(listener);
    },
    async revokeSession(uid, sessionId) {
      const ref = db.doc(docPath.session(sessionId));
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.uid !== uid) return false;
      await ref.update({ revoked: true, revokedAt: Date.now() });
      await notifySessionRevoked([sessionId]);
      return true;
    },
    async revokeAllSessions(uid, exceptSessionId) {
      const snap = await db.collection(C.sessions).where('uid', '==', uid).get();
      const now = Date.now();
      const updates: Promise<unknown>[] = [];
      const revokedIds: string[] = [];
      for (const doc of snap.docs) {
        const data = doc.data();
        if (!data?.revoked && doc.id !== exceptSessionId) {
          updates.push(doc.ref.update({ revoked: true, revokedAt: now }));
          revokedIds.push(doc.id);
        }
      }
      await Promise.all(updates);
      await notifySessionRevoked(revokedIds);
      return updates.length;
    },
    async addAuditLog(entry) {
      await db.collection(C.auditLogs).add(serializeDoc(AuditLogSchema, entry));
    },
    async listAuditLogs(limit = 100) {
      return parseDocList(
        AuditLogSchema,
        (await db.collection(C.auditLogs).orderBy('createdAt', 'desc').limit(limit).get()).docs.map(
          (d) => d.data(),
        ),
        C.auditLogs,
      );
    },
    async addSubmission(s) {
      await db.collection(C.submissions).add({
        ...serializeDoc(SubmissionSchema, s),
        createdAt: s.ts,
      });
    },
    async addNote(u, l, t) {
      const now = Date.now();
      const progressRef = db.doc(docPath.progress(u, l));
      const noteRef = db.collection(C.notes(pid(u, l))).doc();
      await db.runTransaction(async (tx) => {
        const [deletion, progress] = await Promise.all([
          tx.get(db.doc(docPath.accountDeletion(u))),
          tx.get(progressRef),
        ]);
        if (deletion.exists && deletion.get('status') !== 'failed')
          throw new AccountDeletionUnavailableError();
        if (!progress.exists) {
          tx.set(progressRef, {
            ...serializeDoc(ProgressSchema, emptyProgress()),
            uid: u,
            labId: l,
            updatedAt: now,
          });
        } else {
          const data = progress.data();
          if ((data?.uid && data.uid !== u) || (data?.labId && data.labId !== l))
            throw new Error('Progress belongs to another learner or lab');
          if (!data?.uid || !data?.labId)
            tx.set(progressRef, { uid: u, labId: l }, { merge: true });
        }
        tx.set(noteRef, serializeDoc(NoteRecordSchema, { text: t, ts: now }));
      });
    },
    async addNoteOnce(u, l, t, requestId, now = Date.now()): Promise<NoteOnceResult> {
      if (!/^[a-f0-9]{32}$/.test(requestId)) throw new Error('Invalid note request ID');
      const ref = db.collection(C.notes(pid(u, l))).doc(`note_req_${requestId}`);
      const progressRef = db.doc(docPath.progress(u, l));
      return db.runTransaction(async (tx) => {
        const [deletion, progress, snapshot] = await Promise.all([
          tx.get(db.doc(docPath.accountDeletion(u))),
          tx.get(progressRef),
          tx.get(ref),
        ]);
        if (deletion.exists && deletion.get('status') !== 'failed')
          throw new AccountDeletionUnavailableError();
        const data = progress.data();
        if (
          progress.exists &&
          ((data?.uid && data.uid !== u) || (data?.labId && data.labId !== l))
        ) {
          throw new Error('Progress belongs to another learner or lab');
        }
        if (snapshot.exists) {
          const existing = parseDoc(NoteRecordSchema, snapshot.data(), ref.path);
          if (!existing) throw new Error('Could not read existing note request');
          if (existing.text !== t) return { status: 'conflict' };
          if (!progress.exists)
            tx.set(progressRef, {
              ...serializeDoc(ProgressSchema, emptyProgress()),
              uid: u,
              labId: l,
              updatedAt: now,
            });
          else if (!data?.uid || !data?.labId)
            tx.set(progressRef, { uid: u, labId: l }, { merge: true });
          return {
            status: 'existing',
            entry: {
              id: ref.id,
              text: existing.text,
              createdAt: existing.ts,
              updatedAt: existing.ts,
              revisions: [{ text: existing.text, ts: existing.ts }],
            },
          };
        }
        if (!progress.exists)
          tx.set(progressRef, {
            ...serializeDoc(ProgressSchema, emptyProgress()),
            uid: u,
            labId: l,
            updatedAt: now,
          });
        else if (!data?.uid || !data?.labId)
          tx.set(progressRef, { uid: u, labId: l }, { merge: true });
        tx.set(ref, serializeDoc(NoteRecordSchema, { text: t, ts: now }));
        return {
          status: 'created',
          entry: {
            id: ref.id,
            text: t,
            createdAt: now,
            updatedAt: now,
            revisions: [{ text: t, ts: now }],
          },
        };
      });
    },
    async listNotes(u, l) {
      return parseDocList(
        NoteRecordSchema,
        (await db.collection(C.notes(pid(u, l))).get()).docs.map((d) => d.data()),
        docPath.notes(u, l),
      ).map((n) => n.text);
    },
    async addReview(r) {
      const id = r.id ?? `rev_${r.ts}_${Math.random().toString(36).slice(2, 8)}`;
      const doc: Review = {
        ...r,
        id,
        status: r.status ?? 'pending',
        signalType: r.signalType ?? 'cross_user_flag',
      };
      await db.doc(docPath.review(id)).set(serializeDoc(ReviewSchema, doc));
    },
    async upsertReview(r) {
      const snap = await db.collection(C.reviewQueue).where('uid', '==', r.uid).get();
      const existingDoc = snap.docs.find((d) => {
        const data = d.data();
        return data.labId === r.labId && (!data.status || data.status === 'pending');
      });
      const incomingSignal: ReviewSignal = {
        type: r.signalType ?? 'cross_user_flag',
        summary: r.summary ?? 'Flag match across accounts — needs verification',
        ts: r.ts,
      };
      if (existingDoc) {
        const cur = parseDoc(ReviewSchema, existingDoc.data(), docPath.review(existingDoc.id));
        const merged: Review = {
          ...(cur ?? r),
          id: existingDoc.id,
          value: r.value || cur?.value || '',
          ownerUid: r.ownerUid && r.ownerUid !== r.uid ? r.ownerUid : (cur?.ownerUid ?? r.ownerUid),
          signals: [...(cur?.signals ?? []), ...(r.signals ?? [incomingSignal])],
          status: cur?.status ?? 'pending',
          updatedAt: r.ts,
        };
        await existingDoc.ref.set(serializeDoc(ReviewSchema, merged), { merge: true });
        return merged;
      }
      const id = r.id ?? `rev_${r.ts}_${Math.random().toString(36).slice(2, 8)}`;
      const created: Review = {
        ...r,
        id,
        signalType: r.signalType ?? 'cross_user_flag',
        summary: r.summary ?? incomingSignal.summary,
        signals: r.signals && r.signals.length > 0 ? r.signals : [incomingSignal],
        status: r.status ?? 'pending',
        updatedAt: r.ts,
      };
      await db.doc(docPath.review(id)).set(serializeDoc(ReviewSchema, created));
      return created;
    },
    async resolveReview(id, update) {
      const ref = db.doc(docPath.review(id));
      const snap = await ref.get();
      if (!snap.exists) return null;
      const cur = parseDoc(ReviewSchema, snap.data(), docPath.review(id));
      if (!cur) return null;
      const updated: Review = {
        ...cur,
        id,
        status: update.status,
        ...(update.resolutionNote !== undefined ? { resolutionNote: update.resolutionNote } : {}),
        resolvedBy: update.resolvedBy,
        resolvedAt: update.resolvedAt,
        updatedAt: update.resolvedAt,
      };
      await ref.set(serializeDoc(ReviewSchema, updated), { merge: true });
      return updated;
    },
    async getIdentity(k) {
      const x = await db.doc(docPath.identity(k)).get();
      return x.exists ? (x.data()!.userId as string) : null;
    },
    async linkIdentity(k, u) {
      await db.runTransaction(async (tx) => {
        const deletion = await tx.get(db.doc(docPath.accountDeletion(u)));
        if (deletion.exists && deletion.get('status') !== 'failed')
          throw new AccountDeletionUnavailableError();
        tx.set(db.doc(docPath.identity(k)), { userId: u, ts: Date.now() });
      });
    },
    async listUserIdentities(uid) {
      return (await db.collection(C.identities).where('userId', '==', uid).get()).docs.map(
        (d) => d.id,
      );
    },
    async listIdentities() {
      return (await db.collection(C.identities).get()).docs.map((d) => ({
        uid: d.data().userId as string,
        key: d.id,
      }));
    },
    async claimInvite(h, k) {
      const ref = db.doc(docPath.inviteClaim(h));
      return db.runTransaction(async (tx) => {
        const x = await tx.get(ref);
        if (x.exists && (x.data() as { identity?: unknown } | undefined)?.identity !== k)
          return false;
        if (!x.exists) tx.set(ref, { identity: k, ts: Date.now() });
        return true;
      });
    },
    async listSubmissions(f) {
      // Lọc một trường + sắp xếp trong bộ nhớ: tránh phải tạo composite index.
      const col = db.collection(C.submissions);
      const q = f.uid
        ? col.where('uid', '==', f.uid)
        : f.labId
          ? col.where('labId', '==', f.labId)
          : col.orderBy('ts', 'desc');
      const rows = parseDocList(
        SubmissionSchema,
        (await q.limit(500).get()).docs.map((d) => d.data()),
        C.submissions,
      );
      return rows
        .filter((x: Submission) => !f.labId || x.labId === f.labId)
        .sort((a: Submission, b: Submission) => b.ts - a.ts)
        .slice(0, f.limit ?? 100);
    },
    async addEvent(e) {
      await db.collection(C.events).add(serializeDoc(ActivityEventSchema, e));
    },
    async listEvents(limit = 100, uid) {
      const col = db.collection(C.events);
      const newest = uid ? col.where('uid', '==', uid) : col;
      const snap = await newest
        .orderBy('ts', 'desc')
        .limit(limit)
        .get()
        .catch((e: unknown) => {
          // FAILED_PRECONDITION: the (uid, ts) index is not deployed yet, so sort in memory instead.
          if (uid && (e as { code?: unknown } | null)?.code === 9) return newest.get();
          throw e;
        });
      return parseDocList(
        ActivityEventSchema,
        snap.docs.map((d) => d.data()),
        C.events,
      )
        .sort((a, b) => b.ts - a.ts)
        .slice(0, limit);
    },
    async listReviews() {
      return parseDocList(
        ReviewSchema,
        (await db.collection(C.reviewQueue).orderBy('ts', 'desc').limit(200).get()).docs.map((d) =>
          d.data(),
        ),
        C.reviewQueue,
      );
    },
    async rateHitInfo(key, limit, windowMs) {
      return runFirestoreRateHit(key, limit, windowMs);
    },
    async rateHit(key, limit, windowMs) {
      return (await runFirestoreRateHit(key, limit, windowMs)).allowed;
    },
    async ratePeek(key, limit, windowMs) {
      const ref = db.doc(docPath.rate(key));
      const s = await ref.get();
      const now = Date.now();
      const r = s.exists ? (s.data() as { start: number; n: number } | undefined) : null;
      if (!r || now - r.start >= windowMs) {
        return {
          allowed: true,
          limit,
          remaining: limit,
          resetAt: now + windowMs,
          retryAfterSeconds: 0,
        };
      }
      const resetAt = r.start + windowMs;
      if (r.n >= limit) {
        return {
          allowed: false,
          limit,
          remaining: 0,
          resetAt,
          retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
        };
      }
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - r.n),
        resetAt,
        retryAfterSeconds: 0,
      };
    },
    async exportUserData(uid) {
      const prefix = `${uid}_`;
      const userSnap = await db.doc(docPath.user(uid)).get();
      const user = userSnap.exists
        ? parseDoc(UserSchema, userSnap.data(), docPath.user(uid))
        : null;
      const progress: Record<string, Progress> = {};
      const notes: Record<string, string[]> = {};
      const noteEntries: Record<string, NoteEntry[]> = {};
      // Indexed query by uid — eliminates full-collection scan on progress.
      const progSnap = await db.collection(C.progress).where('uid', '==', uid).get();
      for (const doc of progSnap.docs) {
        const raw = doc.data();
        const labId =
          typeof raw?.labId === 'string' && raw.labId
            ? raw.labId
            : doc.id.startsWith(prefix)
              ? doc.id.slice(prefix.length)
              : doc.id;
        const parsed = parseDoc(ProgressSchema, raw, `${C.progress}/${doc.id}`);
        if (parsed) progress[labId] = parsed;
        const noteDocs = (await db.collection(C.notes(doc.id)).get()).docs;
        if (noteDocs.length) {
          notes[labId] = noteDocs.map((n) => String(n.data().text ?? ''));
          noteEntries[labId] = noteDocs.flatMap((noteDoc) => {
            const note = parseDoc(NoteRecordSchema, noteDoc.data(), noteDoc.ref.path);
            return note
              ? [
                  {
                    id: noteDoc.id,
                    text: note.text,
                    createdAt: note.ts,
                    updatedAt: note.ts,
                    revisions: [{ text: note.text, ts: note.ts }],
                  },
                ]
              : [];
          });
        }
      }
      for (const group of await legacyNoteGroups(
        uid,
        new Set(progSnap.docs.map((doc) => doc.id)),
      )) {
        const docs: Awaited<ReturnType<typeof db.getAll>> = [];
        for (let i = 0; i < group.refs.length; i += 100)
          docs.push(...(await db.getAll(...group.refs.slice(i, i + 100))));
        const existing = docs.filter((doc) => doc.exists);
        notes[group.labId] = existing.map((doc) => String(doc.data()?.text ?? ''));
        noteEntries[group.labId] = existing.flatMap((doc) => {
          const note = parseDoc(NoteRecordSchema, doc.data(), doc.ref.path);
          return note
            ? [
                {
                  id: doc.id,
                  text: note.text,
                  createdAt: note.ts,
                  updatedAt: note.ts,
                  revisions: [{ text: note.text, ts: note.ts }],
                },
              ]
            : [];
        });
      }
      const submissions = parseDocList(
        SubmissionSchema,
        (await db.collection(C.submissions).where('uid', '==', uid).get()).docs.map((d) =>
          d.data(),
        ),
        C.submissions,
      );
      const reviews = parseDocList(
        ReviewSchema,
        (await db.collection(C.reviewQueue).where('uid', '==', uid).get()).docs.map((d) =>
          d.data(),
        ),
        C.reviewQueue,
      );
      const events = parseDocList(
        ActivityEventSchema,
        (await db.collection(C.events).where('uid', '==', uid).get()).docs.map((d) => d.data()),
        C.events,
      );
      const identities = (
        await db.collection(C.identities).where('userId', '==', uid).get()
      ).docs.map((d) => d.id);
      const bookmarks = parseDocList(
        BookmarkSchema,
        (await db.collection(C.bookmarks).where('uid', '==', uid).get()).docs.map((d) => d.data()),
        C.bookmarks,
      );
      const certificates = parseDocList(
        CertificateSchema,
        (await db.collection(C.certificates).where('uid', '==', uid).get()).docs.map((d) =>
          d.data(),
        ),
        C.certificates,
      );
      const apiTokens = parseDocList(
        ApiTokenSchema,
        (await db.collection(C.apiTokens).where('uid', '==', uid).get()).docs.map((d) => d.data()),
        C.apiTokens,
      ).map(({ tokenHash: _hash, ...rest }) => rest);
      const sessions = parseDocList(
        UserSessionSchema,
        (await db.collection(C.sessions).where('uid', '==', uid).get()).docs.map((d) => d.data()),
        C.sessions,
      );
      const communityWriteups = parseDocList(
        CommunityWriteupSchema,
        (await db.collection(C.communityWriteups).where('uid', '==', uid).get()).docs.map((d) =>
          d.data(),
        ),
        C.communityWriteups,
      );
      const examAttempts = parseDocList(
        ExamAttemptSchema,
        (await db.collection(C.examAttempts).where('uid', '==', uid).get()).docs.map((d) =>
          d.data(),
        ),
        C.examAttempts,
      );
      const missionClaims = parseDocList(
        MissionClaimSchema,
        (await db.collection(C.missionClaims).where('uid', '==', uid).get()).docs.map((d) =>
          d.data(),
        ),
        C.missionClaims,
      );
      const topicSnap = await db.doc(docPath.topicProgress(uid)).get();
      const topicProgress = topicSnap.exists
        ? (parseDoc(TopicProgressRecordSchema, topicSnap.data(), docPath.topicProgress(uid))
            ?.topics ?? {})
        : {};
      const entSnap = await db.doc(docPath.entitlement(uid)).get();
      const entitlement = entSnap.exists
        ? parseDoc(EntitlementSchema, entSnap.data(), docPath.entitlement(uid))
        : null;
      return {
        exportedAt: new Date().toISOString(),
        user: exportUserProfile(user),
        progress,
        submissions,
        notes,
        noteEntries,
        reviews,
        communityWriteups,
        examAttempts,
        missionClaims,
        topicProgress,
        entitlement,
        events,
        identities,
        bookmarks,
        certificates,
        apiTokens,
        sessions,
      };
    },
    async beginAccountDeletion(uid, options) {
      const guard = db.doc(docPath.accountDeletion(uid));
      const ownedQuery = db.collection(C.organizations).where('ownerUid', '==', uid);
      return db.runTransaction(async (tx): Promise<AccountDeletionStart> => {
        const [guardSnapshot, owned, userSnapshot] = await Promise.all([
          tx.get(guard),
          tx.get(ownedQuery),
          options?.requireMissingUser ? tx.get(db.doc(docPath.user(uid))) : Promise.resolve(null),
        ]);
        if (userSnapshot?.exists) return { status: 'profile_exists' };
        if (guardSnapshot.exists && guardSnapshot.get('status') !== 'failed')
          return { status: 'in_progress' };
        if (!owned.empty) {
          return {
            status: 'owns_organizations',
            organizations: owned.docs.map((doc) => ({
              id: doc.id,
              name: String(doc.get('name') ?? ''),
            })),
          };
        }
        tx.set(guard, { status: 'deleting', startedAt: Date.now() });
        return { status: 'started' };
      });
    },
    async claimAccountDeletionRecovery(uid) {
      const guard = db.doc(docPath.accountDeletion(uid));
      const user = db.doc(docPath.user(uid));
      const ownedQuery = db.collection(C.organizations).where('ownerUid', '==', uid);
      return db.runTransaction(async (tx): Promise<AccountDeletionRecoveryStart> => {
        const [snapshot, userSnapshot, owned] = await Promise.all([
          tx.get(guard),
          tx.get(user),
          tx.get(ownedQuery),
        ]);
        const state = snapshot.exists ? snapshot.get('status') : undefined;
        if (!state || state === 'deleted') return { status: 'not_found' };
        if (state === 'failed' && userSnapshot.exists) return { status: 'profile_exists' };
        if (!['deleting', 'recovering', 'failed'].includes(state)) return { status: 'in_progress' };
        if (!owned.empty)
          return {
            status: 'owns_organizations',
            organizations: owned.docs.map((doc) => ({
              id: doc.id,
              name: String(doc.get('name') ?? ''),
            })),
          };
        tx.set(guard, { status: 'recovering', startedAt: Date.now() });
        return { status: 'started' };
      });
    },
    async finishAccountDeletion(uid, completed, options) {
      const guard = db.doc(docPath.accountDeletion(uid));
      const user = db.doc(docPath.user(uid));
      await db.runTransaction(async (tx) => {
        const [guardSnapshot, userSnapshot] = await Promise.all([tx.get(guard), tx.get(user)]);
        if (!guardSnapshot.exists || guardSnapshot.get('status') === 'deleted') return;
        if (guardSnapshot.get('status') === 'recovering') {
          if (options?.recovery && completed) tx.set(guard, { status: 'deleted' });
          return;
        }
        if (options?.recovery) return;
        if (completed) tx.set(guard, { status: 'deleted' });
        else if (!userSnapshot.exists) tx.set(guard, { status: 'failed' });
        else tx.delete(guard);
      });
    },
    async canResumeAccountDeletion(uid) {
      const snapshot = await db.doc(docPath.accountDeletion(uid)).get();
      return snapshot.exists && snapshot.get('status') === 'failed';
    },
    async isAccountDeletionBlocking(uid) {
      const snapshot = await db.doc(docPath.accountDeletion(uid)).get();
      return snapshot.exists && snapshot.get('status') !== 'failed';
    },
    async deleteUserIdentities(uid) {
      const snapshot = await db.collection(C.identities).where('userId', '==', uid).get();
      const results = await Promise.allSettled(snapshot.docs.map((doc) => doc.ref.delete()));
      const failure = results.find((result) => result.status === 'rejected');
      if (failure?.status === 'rejected') throw failure.reason;
    },
    async deleteUserData(uid, options) {
      const refs: Array<ReturnType<typeof db.doc>> = [
        db.doc(docPath.topicProgress(uid)),
        db.doc(docPath.entitlement(uid)),
      ];
      const sessionRefs: Array<ReturnType<typeof db.doc>> = [];
      const revokedSessionIds: string[] = [];
      // Indexed query by uid — eliminates full-collection scan on progress.
      const progSnap = await db.collection(C.progress).where('uid', '==', uid).get();
      for (const doc of progSnap.docs) {
        for (const nd of (await db.collection(C.notes(doc.id)).get()).docs) refs.push(nd.ref);
        refs.push(doc.ref);
      }
      for (const group of await legacyNoteGroups(
        uid,
        new Set(progSnap.docs.map((doc) => doc.id)),
      )) {
        refs.push(...group.refs, group.parent);
      }
      for (const col of [
        C.submissions,
        C.reviewQueue,
        C.events,
        C.bookmarks,
        C.certificates,
        C.apiTokens,
        C.sessions,
        C.communityWriteups,
        C.examAttempts,
        C.missionClaims,
        C.flagIndex,
      ]) {
        for (const doc of (await db.collection(col).where('uid', '==', uid).get()).docs) {
          if (col === C.sessions) {
            revokedSessionIds.push(doc.id);
            sessionRefs.push(doc.ref);
          } else refs.push(doc.ref);
        }
      }
      if (!options?.preserveIdentities) {
        for (const doc of (await db.collection(C.identities).where('userId', '==', uid).get()).docs)
          refs.push(doc.ref);
      }
      const orgsSnap = await db
        .collection(C.organizations)
        .where('memberUids', 'array-contains', uid)
        .get();
      for (const doc of orgsSnap.docs) {
        await db.runTransaction(async (tx) => {
          const fresh = await tx.get(doc.ref);
          const parsed = fresh.exists
            ? parseDoc(OrganizationSchema, fresh.data(), docPath.organization(doc.id))
            : null;
          if (!parsed) return;
          if (parsed.ownerUid === uid) {
            throw new Error('Transfer organization ownership before deleting this user.');
          }
          const nextMembers = parsed.members.filter((m) => m.uid !== uid);
          tx.set(
            doc.ref,
            serializeDoc(OrganizationSchema, {
              ...parsed,
              members: nextMembers,
              memberUids: [...new Set(nextMembers.map((m) => m.uid))],
              updatedAt: Date.now(),
            }),
            { merge: true },
          );
        });
      }
      const dataResults = await Promise.allSettled(refs.map((ref) => ref.delete()));
      const failedData = dataResults.find((result) => result.status === 'rejected');
      if (failedData?.status === 'rejected') throw failedData.reason;
      const sessionResults = await Promise.allSettled(sessionRefs.map((ref) => ref.delete()));
      await notifySessionRevoked(revokedSessionIds);
      const failedSession = sessionResults.find((result) => result.status === 'rejected');
      if (failedSession?.status === 'rejected') throw failedSession.reason;
      await db.doc(docPath.user(uid)).delete();
    },
    async createInvite(inv) {
      await db.doc(docPath.invite(inv.code)).set(serializeDoc(InviteRecordSchema, inv));
    },
    async getInvite(code) {
      const s = await db.doc(docPath.invite(code)).get();
      return s.exists ? parseDoc(InviteRecordSchema, s.data(), docPath.invite(code)) : null;
    },
    async listInvites() {
      const snap = await db.collection(C.invites).orderBy('createdAt', 'desc').get();
      return parseDocList(
        InviteRecordSchema,
        snap.docs.map((d) => d.data()),
        C.invites,
      );
    },
    async revokeInvite(code) {
      const ref = db.doc(docPath.invite(code));
      const s = await ref.get();
      if (!s.exists) return false;
      await ref.update({ revoked: true });
      return true;
    },
    async saveCommunityWriteup(w) {
      const normalized: CommunityWriteup = {
        ...w,
        upvoterUids: w.upvoterUids ? [...new Set(w.upvoterUids)] : [w.uid],
      };
      await db
        .doc(docPath.communityWriteup(normalized.id))
        .set(serializeDoc(CommunityWriteupSchema, normalized), { merge: true });
      return normalized;
    },
    async addCommunityWriteup(w) {
      const normalized: CommunityWriteup = {
        ...w,
        upvoterUids: w.upvoterUids ? [...new Set(w.upvoterUids)] : [w.uid],
      };
      await db
        .doc(docPath.communityWriteup(normalized.id))
        .set(serializeDoc(CommunityWriteupSchema, normalized), { merge: true });
      return normalized;
    },
    async listAllCommunityWriteups(filter) {
      const col = db.collection(C.communityWriteups);
      const q =
        filter?.labId && filter?.status
          ? col.where('labId', '==', filter.labId).where('status', '==', filter.status)
          : filter?.labId
            ? col.where('labId', '==', filter.labId)
            : filter?.status
              ? col.where('status', '==', filter.status)
              : col;
      const snap = await q.get();
      return parseDocList(
        CommunityWriteupSchema,
        snap.docs.map((d) => d.data()),
        C.communityWriteups,
      )
        .map((w) => ({ ...w, upvoterUids: w.upvoterUids ? [...w.upvoterUids] : [w.uid] }))
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    async listCommunityWriteups(filter) {
      const col = db.collection(C.communityWriteups);
      const q =
        filter?.labId && filter?.status
          ? col.where('labId', '==', filter.labId).where('status', '==', filter.status)
          : filter?.labId
            ? col.where('labId', '==', filter.labId)
            : filter?.status
              ? col.where('status', '==', filter.status)
              : col;
      const snap = await q.get();
      return parseDocList(
        CommunityWriteupSchema,
        snap.docs.map((d) => d.data()),
        C.communityWriteups,
      )
        .map((w) => ({ ...w, upvoterUids: w.upvoterUids ? [...w.upvoterUids] : [w.uid] }))
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    async toggleWriteupUpvote(id, uid) {
      const ref = db.doc(docPath.communityWriteup(id));
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return null;
        const parsed = parseDoc(CommunityWriteupSchema, snap.data(), docPath.communityWriteup(id));
        if (!parsed) return null;
        const voters = new Set<string>(parsed.upvoterUids ?? [parsed.uid]);
        let upvoted: boolean;
        if (voters.has(uid)) {
          voters.delete(uid);
          upvoted = false;
        } else {
          voters.add(uid);
          upvoted = true;
        }
        const nextVoters = [...voters];
        tx.update(ref, { upvoterUids: nextVoters });
        return { id: parsed.id, upvoted, upvoteCount: nextVoters.length };
      });
    },
    async moderateCommunityWriteup(id, update) {
      const ref = db.doc(docPath.communityWriteup(id));
      const snap = await ref.get();
      if (!snap.exists) return null;
      const cur = parseDoc(CommunityWriteupSchema, snap.data(), docPath.communityWriteup(id));
      if (!cur) return null;
      const updated: CommunityWriteup = {
        ...cur,
        status: update.status,
        reviewedBy: update.reviewedBy,
        reviewedAt: update.reviewedAt,
        ...(update.reviewNote !== undefined ? { reviewNote: update.reviewNote } : {}),
        updatedAt: update.reviewedAt,
      };
      await ref.set(serializeDoc(CommunityWriteupSchema, updated), { merge: true });
      return updated;
    },
    async saveExamAttempt(attempt) {
      await db
        .doc(docPath.examAttempt(attempt.id))
        .set(serializeDoc(ExamAttemptSchema, attempt), { merge: true });
    },
    async startExamAttemptAtomic(attempt, enforceVoucher, retakeCooldownMs = 0) {
      const attemptRef = db.doc(docPath.examAttempt(attempt.id));
      const entitlementRef = db.doc(docPath.entitlement(attempt.uid));
      const query = db.collection(C.examAttempts).where('uid', '==', attempt.uid);
      return db.runTransaction(async (tx) => {
        const [existing, entitlementSnap, attempts] = await Promise.all([
          tx.get(attemptRef),
          tx.get(entitlementRef),
          tx.get(query),
        ]);
        const prior = existing.exists
          ? parseDoc(ExamAttemptSchema, existing.data(), attemptRef.path)
          : null;
        if (prior && prior.uid === attempt.uid)
          return { status: 'replayed' as const, attempt: prior };
        const previousAttempts = parseDocList(
          ExamAttemptSchema,
          attempts.docs.map((doc) => doc.data()),
          C.examAttempts,
        );
        const active = previousAttempts.find(
          (item) => item.status === 'in_progress' && item.expiresAt > attempt.startedAt,
        );
        if (active) return { status: 'active' as const, attempt: active };
        if (
          enforceVoucher &&
          previousAttempts.some(
            (item) =>
              item.tierId === attempt.tierId &&
              (item.status === 'failed' || item.status === 'expired') &&
              item.finishedAt !== null &&
              item.finishedAt + retakeCooldownMs > attempt.startedAt,
          )
        )
          return { status: 'retake_cooldown' as const };
        const entitlement = entitlementSnap.exists
          ? parseDoc(EntitlementSchema, entitlementSnap.data(), entitlementRef.path)
          : null;
        if (
          enforceVoucher &&
          entitlement?.retakeCooldownUntil &&
          entitlement.retakeCooldownUntil > attempt.startedAt
        )
          return { status: 'retake_cooldown' as const };
        if (enforceVoucher && (!entitlement || (entitlement.vouchers[attempt.tierId] ?? 0) < 1))
          return { status: 'voucher_required' as const };
        if (enforceVoucher && entitlement) {
          tx.set(
            entitlementRef,
            serializeDoc(EntitlementSchema, {
              ...entitlement,
              vouchers: {
                ...entitlement.vouchers,
                [attempt.tierId]: entitlement.vouchers[attempt.tierId] - 1,
              },
              updatedAt: attempt.startedAt,
            }),
          );
        }
        tx.set(attemptRef, serializeDoc(ExamAttemptSchema, attempt));
        return { status: 'created' as const, attempt };
      });
    },
    async getExamAttempt(id) {
      const snap = await db.doc(docPath.examAttempt(id)).get();
      return snap.exists ? parseDoc(ExamAttemptSchema, snap.data(), docPath.examAttempt(id)) : null;
    },
    async listExamAttempts(uid) {
      const q = uid
        ? db.collection(C.examAttempts).where('uid', '==', uid)
        : db.collection(C.examAttempts);
      const snap = await q.get();
      return parseDocList(
        ExamAttemptSchema,
        snap.docs.map((d) => d.data()),
        C.examAttempts,
      ).sort((a, b) => b.startedAt - a.startedAt);
    },
    async claimMission(claim) {
      const id = missionClaimDocId(claim.uid, claim.periodKey, claim.missionId);
      const ref = db.doc(docPath.missionClaim(claim.uid, claim.periodKey, claim.missionId));
      const record: MissionClaimRecord = { ...claim, id };
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          const existing = parseDoc(MissionClaimSchema, snap.data(), `${C.missionClaims}/${id}`);
          return { created: false, record: existing ?? record };
        }
        tx.set(ref, serializeDoc(MissionClaimSchema, record));
        return { created: true, record };
      });
    },
    async listMissionClaims(uid) {
      const snap = await db.collection(C.missionClaims).where('uid', '==', uid).get();
      return parseDocList(
        MissionClaimSchema,
        snap.docs.map((d) => d.data()),
        C.missionClaims,
      ).sort((a, b) => b.claimedAt - a.claimedAt);
    },
    async getMissionBonusXp(uid) {
      const snap = await db.collection(C.missionClaims).where('uid', '==', uid).get();
      const claims = parseDocList(
        MissionClaimSchema,
        snap.docs.map((d) => d.data()),
        C.missionClaims,
      );
      return claims.reduce((sum, c) => sum + c.rewardXp, 0);
    },
    async listAllMissionClaims() {
      const snap = await db.collection(C.missionClaims).get();
      return parseDocList(
        MissionClaimSchema,
        snap.docs.map((d) => d.data()),
        C.missionClaims,
      ).sort((a, b) => b.claimedAt - a.claimedAt);
    },
    async getTopicProgress(uid) {
      const snap = await db.doc(docPath.topicProgress(uid)).get();
      if (!snap.exists) return {};
      const parsed = parseDoc(TopicProgressRecordSchema, snap.data(), docPath.topicProgress(uid));
      return parsed ? parsed.topics : {};
    },
    async saveTopicProgress(uid, data) {
      const record: TopicProgressRecord = {
        uid,
        topics: data,
        updatedAt: Date.now(),
      };
      await db.doc(docPath.topicProgress(uid)).set(serializeDoc(TopicProgressRecordSchema, record));
      return record.topics;
    },
    async updateTopicProgressEntry(uid, slug, update) {
      const ref = db.doc(docPath.topicProgress(uid));
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const saved = snap.exists
          ? parseDoc(TopicProgressRecordSchema, snap.data(), ref.path)
          : null;
        const topics = saved?.topics ?? {};
        const current = Object.hasOwn(topics, slug) ? topics[slug]! : { read: false };
        const entry = { ...update(current), revision: (current.revision ?? 0) + 1 };
        const record = { uid, topics: { ...topics, [slug]: entry }, updatedAt: Date.now() };
        tx.set(ref, serializeDoc(TopicProgressRecordSchema, record));
        return entry;
      });
    },
    async getPlatformState<T = unknown>(key: string): Promise<T | null> {
      const snap = await db.doc(docPath.platformState(key)).get();
      if (!snap.exists) return null;
      const parsed = parseDoc(PlatformStateSchema, snap.data(), docPath.platformState(key));
      return parsed ? (parsed.value as T) : null;
    },
    async setPlatformState<T = unknown>(key: string, value: T): Promise<void> {
      const record: PlatformStateRecord = {
        key,
        value,
        updatedAt: Date.now(),
      };
      await db.doc(docPath.platformState(key)).set(serializeDoc(PlatformStateSchema, record));
    },
    async updatePlatformState<T = unknown>(
      key: string,
      update: (current: T | null) => T,
    ): Promise<T> {
      const ref = db.doc(docPath.platformState(key));
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const parsed = snap.exists
          ? parseDoc(PlatformStateSchema, snap.data(), docPath.platformState(key))
          : null;
        const value = update(parsed ? (parsed.value as T) : null);
        tx.set(ref, serializeDoc(PlatformStateSchema, { key, value, updatedAt: Date.now() }));
        return value;
      });
    },
    async listSeasons() {
      const snap = await db.collection(C.seasons).orderBy('startsAt', 'desc').get();
      return parseDocList(
        SeasonSchema,
        snap.docs.map((d) => d.data()),
        C.seasons,
      );
    },
    async saveSeason(season) {
      await db
        .doc(docPath.season(season.id))
        .set(serializeDoc(SeasonSchema, season), { merge: true });
    },
    async putFlagHash(hash, uid, labId) {
      const entry = FlagIndexSchema.parse({ hash, uid, labId, createdAt: Date.now() });
      await db.doc(docPath.flagIndex(entry.hash)).set(serializeDoc(FlagIndexSchema, entry));
    },
    async lookupFlagHash(hash) {
      const snap = await db.doc(docPath.flagIndex(hash)).get();
      if (!snap.exists) return null;
      const parsed = parseDoc(FlagIndexSchema, snap.data(), docPath.flagIndex(hash));
      return parsed ? { uid: parsed.uid, labId: parsed.labId } : null;
    },
    async getEntitlement(uid) {
      const snap = await db.doc(docPath.entitlement(uid)).get();
      if (!snap.exists) return null;
      return parseDoc(EntitlementSchema, snap.data(), docPath.entitlement(uid));
    },
    async saveEntitlement(record) {
      await db
        .doc(docPath.entitlement(record.uid))
        .set(serializeDoc(EntitlementSchema, record), { merge: true });
    },
    async updateEntitlement(uid, update) {
      const ref = db.doc(docPath.entitlement(uid));
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const next = update(
          snap.exists ? parseDoc(EntitlementSchema, snap.data(), docPath.entitlement(uid)) : null,
        );
        tx.set(ref, serializeDoc(EntitlementSchema, next));
        return next;
      });
    },
    async listEntitlements() {
      const snap = await db.collection(C.entitlements).get();
      return parseDocList(
        EntitlementSchema,
        snap.docs.map((d) => d.data()),
        C.entitlements,
      );
    },
    async consumeExamVoucher(uid, tierId, now = Date.now()) {
      const ref = db.doc(docPath.entitlement(uid));
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const parsed = snap.exists
          ? parseDoc(EntitlementSchema, snap.data(), docPath.entitlement(uid))
          : null;
        const current: EntitlementRecord = parsed ?? {
          uid,
          plan: 'free',
          status: 'active',
          vouchers: { tcwa: 0, tcwp: 0, tcae: 0 },
          receipts: [],
          updatedAt: now,
        };
        if (current.retakeCooldownUntil && current.retakeCooldownUntil > now) {
          return { ok: false as const, reason: 'retake_cooldown' as const, entitlement: current };
        }
        const available = current.vouchers[tierId] ?? 0;
        if (available < 1) {
          return { ok: false as const, reason: 'voucher_required' as const, entitlement: current };
        }
        const next: EntitlementRecord = {
          ...current,
          vouchers: {
            ...current.vouchers,
            [tierId]: available - 1,
          },
          updatedAt: now,
        };
        tx.set(ref, serializeDoc(EntitlementSchema, next), { merge: true });
        return { ok: true as const, remaining: next.vouchers[tierId], entitlement: next };
      });
    },
    async createQuoteRequest(quote) {
      const normalized: QuoteRequestRecord = {
        ...quote,
        contactEmail: quote.contactEmail.trim().toLowerCase(),
      };
      await db
        .doc(docPath.quoteRequest(normalized.id))
        .set(serializeDoc(QuoteRequestSchema, normalized), { merge: true });
    },
    async listQuoteRequests(uid) {
      const q = uid
        ? db.collection(C.quoteRequests).where('uid', '==', uid)
        : db.collection(C.quoteRequests);
      const snap = await q.get();
      return parseDocList(
        QuoteRequestSchema,
        snap.docs.map((d) => d.data()),
        C.quoteRequests,
      ).sort((a, b) => b.createdAt - a.createdAt);
    },
    async hasProcessedWebhook(eventId) {
      const snap = await db.doc(docPath.processedWebhook(eventId)).get();
      return snap.exists;
    },
    async fulfillBillingEvent(uid, eventId, provider, ts, update) {
      const ledgerRef = db.doc(docPath.processedWebhook(eventId));
      const entitlementRef = db.doc(docPath.entitlement(uid));
      return db.runTransaction(async (tx) => {
        const [ledger, entitlement] = await Promise.all([
          tx.get(ledgerRef),
          tx.get(entitlementRef),
        ]);
        const current = entitlement.exists
          ? parseDoc(EntitlementSchema, entitlement.data(), entitlementRef.path)
          : null;
        if (ledger.exists) return { duplicate: true, entitlement: current };
        const next = update(current);
        tx.set(entitlementRef, serializeDoc(EntitlementSchema, next));
        tx.set(
          ledgerRef,
          serializeDoc(ProcessedWebhookSchema, { eventId, provider, processedAt: ts }),
        );
        return { duplicate: false, entitlement: next };
      });
    },
    async markWebhookProcessed(eventId, provider, ts = Date.now()) {
      const ref = db.doc(docPath.processedWebhook(eventId));
      const payload = serializeDoc(ProcessedWebhookSchema, {
        eventId,
        provider,
        processedAt: ts,
      });
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) return false;
        tx.set(ref, payload);
        return true;
      });
    },
    async saveOrganization(org) {
      const normalized: OrganizationRecord = {
        ...org,
        memberUids: [...new Set(org.members.map((m) => m.uid))],
      };
      const ref = db.doc(docPath.organization(normalized.id));
      await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(ref);
        if (snapshot.exists && snapshot.get('ownerUid') !== normalized.ownerUid) {
          throw new Error('Organization ownership changed; reload before updating.');
        }
        if (
          !snapshot.exists &&
          (await tx.get(db.doc(docPath.accountDeletion(normalized.ownerUid)))).exists
        ) {
          throw new OrganizationOwnerUnavailableError();
        }
        tx.set(ref, serializeDoc(OrganizationSchema, normalized), { merge: true });
      });
    },
    async updateOrganization(id, update) {
      const ref = db.doc(docPath.organization(id));
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const current = snap.exists ? parseDoc(OrganizationSchema, snap.data(), ref.path) : null;
        const { organization, result } = update(current);
        if (organization) {
          if (
            (!current || current.ownerUid !== organization.ownerUid) &&
            (await tx.get(db.doc(docPath.accountDeletion(organization.ownerUid)))).exists
          ) {
            throw new OrganizationOwnerUnavailableError();
          }
          tx.set(
            ref,
            serializeDoc(OrganizationSchema, {
              ...organization,
              memberUids: [...new Set(organization.members.map((member) => member.uid))],
            }),
            { merge: true },
          );
        }
        return result;
      });
    },
    async getOrganization(orgId) {
      const snap = await db.doc(docPath.organization(orgId)).get();
      if (!snap.exists) return null;
      return parseDoc(OrganizationSchema, snap.data(), docPath.organization(orgId));
    },
    async getOrganizationBySlug(slug) {
      const norm = slug.trim().toLowerCase();
      if (!norm) return null;
      const snap = await db.collection(C.organizations).where('slug', '==', norm).limit(1).get();
      if (snap.empty) return null;
      const doc = snap.docs[0];
      return parseDoc(OrganizationSchema, doc.data(), docPath.organization(doc.id));
    },
    async listOrganizationsForUser(uid) {
      const [snap, owned] = await Promise.all([
        db.collection(C.organizations).where('memberUids', 'array-contains', uid).get(),
        db.collection(C.organizations).where('ownerUid', '==', uid).get(),
      ]);
      const docs = new Map([...snap.docs, ...owned.docs].map((doc) => [doc.id, doc]));
      return parseDocList(
        OrganizationSchema,
        [...docs.values()].map((d) => d.data()),
        C.organizations,
      ).sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async createOrgInvite(invite) {
      const normalized: OrgInviteRecord = {
        ...invite,
        email: invite.email.trim().toLowerCase(),
      };
      await db
        .doc(docPath.orgInvite(normalized.id))
        .set(serializeDoc(OrgInviteSchema, normalized), { merge: true });
    },
    async getOrgInvite(inviteId) {
      const snap = await db.doc(docPath.orgInvite(inviteId)).get();
      if (!snap.exists) return null;
      return parseDoc(OrgInviteSchema, snap.data(), docPath.orgInvite(inviteId));
    },
    async listOrgInvitesForOrg(orgId) {
      const snap = await db.collection(C.orgInvites).where('orgId', '==', orgId).get();
      return parseDocList(
        OrgInviteSchema,
        snap.docs.map((d) => d.data()),
        C.orgInvites,
      ).sort((a, b) => b.createdAt - a.createdAt);
    },
    async listOrgInvitesForEmail(email) {
      const norm = email.trim().toLowerCase();
      if (!norm) return [];
      const snap = await db.collection(C.orgInvites).where('email', '==', norm).get();
      return parseDocList(
        OrgInviteSchema,
        snap.docs.map((d) => d.data()),
        C.orgInvites,
      ).sort((a, b) => b.createdAt - a.createdAt);
    },
    async updateOrgInvite(inviteId, patch) {
      const ref = db.doc(docPath.orgInvite(inviteId));
      const snap = await ref.get();
      if (!snap.exists) return null;
      const existing = parseDoc(OrgInviteSchema, snap.data(), docPath.orgInvite(inviteId));
      if (!existing) return null;
      const updated = OrgInviteSchema.parse({
        ...existing,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.respondedAt !== undefined ? { respondedAt: patch.respondedAt } : {}),
      });
      await ref.set(serializeDoc(OrgInviteSchema, updated), { merge: true });
      return updated;
    },
    async anonymizeUserAuditLogs(uid, replacementUid) {
      const [byUid, byTarget] = await Promise.all([
        db.collection(C.auditLogs).where('uid', '==', uid).get(),
        db.collection(C.auditLogs).where('targetId', '==', uid).get(),
      ]);
      const seen = new Set<string>();
      const updates: Promise<unknown>[] = [];
      for (const doc of [...byUid.docs, ...byTarget.docs]) {
        if (seen.has(doc.id)) continue;
        seen.add(doc.id);
        const raw = doc.data() as AuditLogEntry;
        const patch: Partial<AuditLogEntry> = {};
        if (raw.uid === uid) patch.uid = replacementUid;
        if (raw.targetId === uid) patch.targetId = replacementUid;
        if (raw.metadata && typeof raw.metadata === 'object') {
          const cleanMeta: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(raw.metadata)) {
            cleanMeta[k] = /email|name|ip|handle|phone/i.test(k) ? '[REDACTED_GDPR]' : v;
          }
          patch.metadata = cleanMeta;
        }
        updates.push(doc.ref.update(patch));
      }
      await Promise.all(updates);
      return updates.length;
    },
    async pruneOldSubmissions(maxAgeMs, opts) {
      const cutoff = Date.now() - maxAgeMs;
      const snap = await db.collection(C.submissions).where('ts', '<', cutoff).get();
      if (opts?.dryRun) return snap.size;
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
      return snap.size;
    },
  };
}

export async function openStore(): Promise<PortalStore> {
  if (process.env.STORE !== 'firestore') {
    return new MemoryStore(process.env.STORE_FILE ?? 'data/portal.json');
  }
  const requireFirestore = process.env.REQUIRE_FIRESTORE === '1';
  if (!hasFirebaseConfig() && !requireFirestore) {
    console.warn(
      '[store] STORE=firestore requested without Firebase credentials or emulator; falling back to MemoryStore. Set REQUIRE_FIRESTORE=1 to fail fast.',
    );
    return new MemoryStore(process.env.STORE_FILE ?? 'data/portal.json');
  }
  try {
    return await firestoreStore();
  } catch (err) {
    if (requireFirestore) throw err;
    console.warn(
      '[store] Failed to initialize Firestore; falling back to MemoryStore:',
      err instanceof Error ? err.message : err,
    );
    return new MemoryStore(process.env.STORE_FILE ?? 'data/portal.json');
  }
}
